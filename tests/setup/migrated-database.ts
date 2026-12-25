import { createHash } from 'node:crypto';
import { existsSync, constants } from 'node:fs';
import {
  copyFile,
  mkdir,
  readFile,
  readdir,
  realpath,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises';
import { hostname } from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { setTimeout as delay } from 'node:timers/promises';
import { isMainThread } from 'node:worker_threads';

import {
  createDatabaseManager,
  createMigrator,
  type CreateMigratorOptions,
  type MigrationRunResult,
  type MigrationSource,
} from '@nocobase/db';
import { sqliteTestDirectory } from '@nocobase/db-sqlite/testing';
import { afterAll } from 'vitest';

// Every test application starts on an empty database, so each one ran the application's and its plugins' whole
// migration history again: more than half of the time of a file with one test. On SQLite the first application of a run
// migrates a template database, and every later one starts from a copy of that file. See .agents/rules/databases.md.
//
// - Only an application's own start is served: `latest()` on a disposable SQLite file nothing has opened yet, so the
//   file does not exist. Tests of migrations open their database first, and apply theirs with `upTo()`: they migrate.
// - The real migrator still runs on the copy: it loads every source, checks each recorded checksum and applies whatever
//   is missing. Seeds are not part of the template, since they read the configuration each test sets.
// - The key covers the migration files' contents, their options, the installed packages, the connection's options and
//   Node.js. A template belongs to one Vitest run, and the next run removes it.
// - A migration that reads the application's configuration or a service depends on more than the key says. The
//   template then says it cannot be shared, and every application of the run migrates for itself.

type Migrator = {
  latest(): Promise<MigrationRunResult>;
  readonly options: CreateMigratorOptions;
};
type Connection = Record<string, unknown> & {
  dialect?: string;
  filename?: string;
};
type ManagerConfig = {
  default?: string;
  connections: Record<string, Connection>;
  metadataStore?: unknown;
};
type Template = { file: string; result: MigrationRunResult };

const root = path.resolve(import.meta.dirname, '../..');
const directory = path.resolve(sqliteTestDirectory(process.env));
const host = createHash('sha256').update(hostname()).digest('hex').slice(0, 8);
// A fork's parent is the Vitest process, which every worker of the run shares; a thread already runs in it.
const owner = isMainThread && process.send ? process.ppid : process.pid;
const templates = path.join(directory, '.application-templates');
const runTemplates = path.join(templates, `${host}-${owner}`);

const prototype = Object.getPrototypeOf(
  createMigrator({} as CreateMigratorOptions),
) as Migrator;
const migrate = prototype.latest;

prototype.latest = async function latest(this: Migrator) {
  const target = freshTestDatabase(this.options);
  const template = target && (await migratedTemplate(this.options, target));
  if (!template) return migrate.call(this);
  await copyFile(template.file, target.filename, constants.COPYFILE_EXCL);
  const applied = await migrate.call(this);
  // What the application is told is what migrating its empty database would have told it.
  const executed = [...template.result.executed, ...applied.executed];
  return {
    ...applied,
    executed,
    skipped: applied.skipped.filter((name) => !executed.includes(name)),
  };
};
afterAll(() => {
  prototype.latest = migrate;
});

/** The connection to migrate, when it is a disposable SQLite file that does not exist yet. */
function freshTestDatabase(options: CreateMigratorOptions) {
  const manager = options.database as unknown as { config?: ManagerConfig };
  const config = manager.config;
  const name = options.connection ?? config?.default;
  const connection = name ? config?.connections[name] : undefined;
  if (!config || !name || !connection?.filename) return undefined;
  const filename = path.resolve(connection.filename);
  if (
    connection.dialect !== 'sqlite' ||
    path.dirname(filename) !== directory ||
    !/^nbt_\w+\.sqlite$/u.test(path.basename(filename)) ||
    existsSync(filename) ||
    // Documents kept outside the database would not come with a copy of it.
    config.metadataStore ||
    connection.metadataStore ||
    options.taskFilter ||
    !options.sources
  ) {
    return undefined;
  }
  return { name, connection, filename, sources: options.sources };
}

type Target = NonNullable<ReturnType<typeof freshTestDatabase>>;

async function migratedTemplate(
  options: CreateMigratorOptions,
  target: Target,
): Promise<Template | undefined> {
  const key = await templateKey(options, target);
  if (!key) return undefined;
  const ready = path.join(runTemplates, key);
  const lock = `${ready}.lock`;
  // The holder started on the same work earlier, so waiting for it is never longer than doing it.
  const deadline = performance.now() + 60_000;
  while (performance.now() < deadline) {
    const published = await readTemplate(ready);
    if (published) return published === 'unshareable' ? undefined : published;
    await mkdir(runTemplates, { recursive: true, mode: 0o700 });
    try {
      await writeFile(lock, String(process.pid), { flag: 'wx' });
    } catch (error) {
      if (!hasCode(error, 'EEXIST')) throw error;
      const holder = Number(await readOrUndefined(lock));
      if (holder && !isRunning(holder)) await rm(lock, { force: true });
      else await delay(25);
      continue;
    }
    try {
      if (!(await readTemplate(ready))) {
        await removeStaleTemplates();
        await buildTemplate(options, target, ready);
      }
    } finally {
      await rm(lock, { force: true });
    }
  }
  return undefined;
}

async function readTemplate(
  ready: string,
): Promise<Template | 'unshareable' | undefined> {
  const text = await readOrUndefined(path.join(ready, 'result.json'));
  if (text === undefined) return undefined;
  const result = JSON.parse(text) as MigrationRunResult | null;
  return result
    ? { file: path.join(ready, 'database.sqlite'), result }
    : 'unshareable';
}

/** Migrates a database of its own and publishes the closed file, with the run's result, in one rename. */
async function buildTemplate(
  options: CreateMigratorOptions,
  target: Target,
  ready: string,
): Promise<void> {
  let shareable = true;
  const config: CreateMigratorOptions['config'] = {
    get: (key: string) => {
      shareable = false;
      return options.config?.get(key);
    },
  } as CreateMigratorOptions['config'];
  const container =
    options.container &&
    new Proxy(options.container, {
      get(services, property) {
        shareable = false;
        return Reflect.get(services, property) as unknown;
      },
    });
  const pending = `${ready}.${process.pid}.tmp`;
  // Loaded here, since most test files start no application.
  const { provisionTestDatabases } =
    await import('@nocobase/app-testing/server');
  const provisioned = await provisionTestDatabases();
  try {
    const filename = (provisioned.connectionConfig() as Connection).filename!;
    const database = createDatabaseManager({
      ...(options.database as unknown as { config: ManagerConfig }).config,
      default: target.name,
      connections: { [target.name]: { ...target.connection, filename } },
    } as unknown as Parameters<typeof createDatabaseManager>[0]);
    let result: MigrationRunResult;
    try {
      result = await migrate.call(
        createMigrator({
          ...options,
          database,
          config,
          container,
        }) as unknown as Migrator,
      );
    } finally {
      // A closed SQLite database is one file; one that kept a log beside it is not.
      await database.destroy();
    }
    if (existsSync(`${filename}-wal`)) shareable = false;
    await mkdir(pending, { recursive: true, mode: 0o700 });
    if (shareable)
      await copyFile(filename, path.join(pending, 'database.sqlite'));
    await writeFile(
      path.join(pending, 'result.json'),
      JSON.stringify(shareable ? result : null),
    );
    await rename(pending, ready);
  } finally {
    await rm(pending, { recursive: true, force: true });
    await provisioned.drop();
  }
}

/** Everything the migrated database depends on; undefined when that cannot be told. */
async function templateKey(
  options: CreateMigratorOptions,
  target: Target,
): Promise<string | undefined> {
  const hash = createHash('sha256');
  const { filename: _, databaseDriver: __, ...connection } = target.connection;
  hash.update(
    JSON.stringify([
      process.version,
      target.name,
      connection,
      options.tableName,
      options.lockTableName,
      options.extensions,
      options.onChecksumMismatch,
      options.onMissingSource,
    ]),
  );
  // The database layer's version, every plugin's, and the patches applied to them.
  hash.update(await readFile(path.join(root, 'pnpm-lock.yaml')));
  for (const source of target.sources) {
    if (!(await hashSource(hash, source))) return undefined;
  }
  return hash.digest('hex');
}

async function hashSource(
  hash: ReturnType<typeof createHash>,
  source: MigrationSource,
): Promise<boolean> {
  hash.update(JSON.stringify(source));
  if (!existsSync(source.directory)) return true;
  // An installed package's real path names its version, and its files do not change during a run.
  const real = await realpath(source.directory);
  const installed = real.split(path.sep).includes('node_modules');
  hash.update(real);
  const files = (await readdir(real, { withFileTypes: true }))
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name)
    .sort();
  const contents = await Promise.all(
    files.map((file) => readFile(path.join(real, file), 'utf8')),
  );
  for (const [index, content] of contents.entries()) {
    // A module a local migration shares with others could change without changing the key.
    if (!installed && /\b(?:from|import)\s*\(?\s*['"][.#]/u.test(content))
      return false;
    hash.update(JSON.stringify([files[index], content]));
  }
  return true;
}

/** Runs that have ended leave their templates behind; they are removed by the next one. */
async function removeStaleTemplates(): Promise<void> {
  for (const entry of await readdir(templates)) {
    const [entryHost, pid] = entry.split('-');
    if (entryHost === host && Number(pid) > 0 && !isRunning(Number(pid)))
      await rm(path.join(templates, entry), { recursive: true, force: true });
  }
}

async function readOrUndefined(file: string): Promise<string | undefined> {
  try {
    return await readFile(file, 'utf8');
  } catch (error) {
    if (hasCode(error, 'ENOENT')) return undefined;
    throw error;
  }
}

function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // EPERM: the process exists and belongs to someone else.
    return hasCode(error, 'EPERM');
  }
}

function hasCode(error: unknown, code: string): boolean {
  return (error as NodeJS.ErrnoException).code === code;
}
