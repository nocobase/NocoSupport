import path from 'node:path';
import { describeMigration } from '@nocobase/app-testing/server';
import type { Knex } from 'knex';
import { expect } from 'vitest';

describeMigration('202612190001_parse_support_agent_result', {
  sources: [
    {
      packageName: 'support-agent-result-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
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
