import path from 'node:path';
import { sqliteDriver } from '@nocobase/db-sqlite';
import { sqliteTestDirectory } from '@nocobase/db-sqlite/testing';
import { afterAll } from 'vitest';

// Only disposable files provisioned by @nocobase/db-testing can forgo
// crash durability. Keep SQLite's journal, locks, commits and rollbacks real,
// including when a test closes the app and reopens the same file.
const configurePool = sqliteDriver.configurePool!;
const directory = path.resolve(sqliteTestDirectory(process.env));
sqliteDriver.configurePool = (config, pool) =>
  configurePool(config, {
    ...pool,
    afterCreate(
      connection: { name: string; pragma(sql: string): unknown },
      done: (error: Error | null, connection: unknown) => void,
    ) {
      const file = path.resolve(connection.name);
      if (
        path.dirname(file) === directory &&
        /^nbt_\w+\.sqlite$/u.test(path.basename(file))
      ) {
        connection.pragma('synchronous = OFF');
      }
      if (pool.afterCreate) pool.afterCreate(connection, done);
      else done(null, connection);
    },
  });
afterAll(() => {
  sqliteDriver.configurePool = configurePool;
});
