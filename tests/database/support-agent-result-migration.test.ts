import path from 'node:path';
import {
  createDatabaseTest,
  describeMigration,
} from '@nocobase/app-testing/server';
import type { Knex } from 'knex';
import { expect } from 'vitest';

const migration = '202612190001_parse_support_agent_result';
const directory = path.resolve(
  import.meta.dirname,
  '../../database/main/migrations',
);

const test = createDatabaseTest({ migrations: [] });

test('reinstalls the result parser after a PostgreSQL managed schema reset', async ({
  connection,
  database,
}) => {
  if (connection.dialect !== 'postgres') return;
  const migrate = () =>
    database
      .createMigrator({
        directory,
        taskFilter: ({ name }) => name === migration,
      })
      .latest();
  expect((await migrate()).executed).toEqual([migration]);
  await connection.resetManagedSchema();
  expect((await migrate()).executed).toEqual([migration]);

  const client = await connection.client<Knex>();
  const { rows } = await client.raw(
    "select support_parse_agent_result(?) ->> 'mode' as mode",
    [JSON.stringify('{"mode":"auto"}')],
  );
  expect(rows).toEqual([{ mode: 'auto' }]);
});

describeMigration(migration, {
  sources: [
    {
      packageName: 'support-agent-result-test',
      directory,
    },
    // Earlier application migrations transfer records into these plugins.
    ...[
      'app-plugin-messaging',
      'app-plugin-connections',
      'app-plugin-teams',
      'app-plugin-issue-tracking',
    ].map((name) => ({
      packageName: `@nocobase/${name}`,
      directory: path.resolve(
        import.meta.dirname,
        `../../packages/${name}/database/migrations`,
      ),
    })),
  ],
  up: async ({ connection }) => {
    if (connection.dialect !== 'postgres') return;
    const client = await connection.client<Knex>();
    const { rows } = await client.raw(
      `select support_parse_agent_result(?) as valid,
              support_parse_agent_result(?) as broken,
              support_parse_agent_result(?) as unsupported`,
      ['{"sent":true}', JSON.stringify('{"sent":'), '{"text":"\\u0000"}'],
    );
    expect(rows).toEqual([
      { valid: { sent: true }, broken: null, unsupported: null },
    ]);
  },
  down: async ({ connection }) => {
    if (connection.dialect !== 'postgres') return;
    const client = await connection.client<Knex>();
    const { rows } = await client.raw(
      "select to_regprocedure('support_parse_agent_result(json)') as parser",
    );
    expect(rows).toEqual([{ parser: null }]);
  },
});
