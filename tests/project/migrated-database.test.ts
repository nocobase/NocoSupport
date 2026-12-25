import { spawnSync } from 'node:child_process';
import { mkdtemp, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { provisionTestDatabases } from '@nocobase/app-testing/server';
import { createDatabaseManager, createMigrator } from '@nocobase/db';
import { sqliteTestDirectory } from '@nocobase/db-sqlite/testing';
import { expect, onTestFinished, test } from 'vitest';

// What tests/setup/migrated-database.ts promises about the copies test applications start on. Each run of the migration
// below writes a random value, so two databases with the same one are copies of the same template.

const sqlite = ['', 'sqlite'].includes(
  process.env.NOCOBASE_TEST_DB_DIALECT?.trim() ?? '',
);

async function migrationSource() {
  const directory = await mkdtemp(path.join(tmpdir(), 'template-migrations-'));
  onTestFinished(() => rm(directory, { recursive: true, force: true }));
  // Node.js loads the file below itself, and finds its import here.
  await symlink(
    path.resolve(import.meta.dirname, '../../node_modules'),
    path.join(directory, 'node_modules'),
  );
  const write = (label = "'first'") =>
    writeFile(
      path.join(directory, '202601010001_template_probe.mjs'),
      `import { randomUUID } from 'node:crypto';
import { defineMigration } from '@nocobase/db';
export default defineMigration({
  name: '202601010001_template_probe',
  async up({ builder, query, config }) {
    await builder.createCollection('templateProbes', (c) => {
      c.string('id', { length: 36, nullable: false }).primary();
      c.string('label', { length: 64, nullable: true });
    });
    await query.insertInto('templateProbes').values({ id: randomUUID(), label: ${label} }).execute();
  },
  async down({ builder }) {
    await builder.dropCollection('templateProbes');
  },
});
`,
    );
  await write();
  return { directory, write };
}

/** Migrates a new test database as an application's start does, or after something has already opened it. */
async function migrated(
  directory: string,
  options: { opened?: boolean; config?: Record<string, string> } = {},
) {
  const provisioned = await provisionTestDatabases();
  const database = createDatabaseManager({
    default: 'main',
    connections: { main: provisioned.connectionConfig() },
  });
  try {
    if (options.opened) await database.connect();
    const result = await createMigrator({
      database,
      config: { get: (key: string) => options.config?.[key] } as never,
      sources: [{ packageName: 'template-probe', directory }],
    }).latest();
    const rows = await database
      .query()
      .selectFrom('templateProbes')
      .selectAll()
      .execute();
    return { result, row: rows[0] as { id: string; label: string } };
  } finally {
    await database.destroy();
    await provisioned.drop();
  }
}

async function templateEntries(): Promise<string[]> {
  const root = path.join(
    sqliteTestDirectory(process.env),
    '.application-templates',
  );
  const entries = await readdir(root, { recursive: true });
  return entries.map((entry) => path.join(root, entry));
}

test.runIf(sqlite)(
  'an application starts on a copy, and is told what migrating would have told it',
  async () => {
    const { directory } = await migrationSource();
    const first = await migrated(directory);
    const second = await migrated(directory);
    expect(second.row).toEqual(first.row);
    expect(second.result).toEqual(first.result);
    expect(second.result).toMatchObject({
      batch: 1,
      executed: ['202601010001_template_probe'],
      skipped: [],
    });
  },
);

test('a database something has opened is migrated, as the tests of migrations need', async () => {
  const { directory } = await migrationSource();
  const copy = await migrated(directory);
  const own = await migrated(directory, { opened: true });
  expect(own.row.id).not.toBe(copy.row.id);
  expect(own.result).toEqual(copy.result);
});

test('a changed migration is migrated again', async () => {
  const { directory, write } = await migrationSource();
  expect((await migrated(directory)).row.label).toBe('first');
  await write("'second'");
  expect((await migrated(directory)).row.label).toBe('second');
});

test('a migration that reads the configuration runs for every application', async () => {
  const { directory, write } = await migrationSource();
  await write("config.get('label')");
  for (const label of ['one', 'two']) {
    expect((await migrated(directory, { config: { label } })).row.label).toBe(
      label,
    );
  }
});

test.runIf(sqlite)(
  'a template whose builder was killed is built by the next application',
  async () => {
    const { directory } = await migrationSource();
    const before = new Set(await templateEntries().catch(() => []));
    const first = await migrated(directory);
    const template = (await templateEntries()).find(
      (entry) => !before.has(entry) && /[\\/][0-9a-f]{64}$/u.test(entry),
    )!;
    // What a killed builder leaves: its lock and unfinished files, and no template.
    const { pid } = spawnSync(process.execPath, ['--version']);
    await rm(template, { recursive: true });
    await writeFile(`${template}.lock`, String(pid));
    const next = await migrated(directory);
    expect(next.row.id).not.toBe(first.row.id);
    expect((await migrated(directory)).row).toEqual(next.row);
  },
);
