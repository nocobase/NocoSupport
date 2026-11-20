import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import { expect } from 'vitest';

const now = new Date(Date.UTC(2026, 10, 20, 9));

const valuesOf = async (
  connection: { query: any },
  key: string,
): Promise<Record<string, unknown>> => {
  const row = await connection.query
    .selectFrom('supportSettings')
    .select('values')
    .where('key', '=', key)
    .executeTakeFirst();
  return typeof row.values === 'string' ? JSON.parse(row.values) : row.values;
};

describeMigration('202611200100_merge_agent_summary_into_next_step', {
  sources: [
    {
      packageName: 'support-merge-agent-summary-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  before: async ({ connection }) => {
    await connection.query
      .insertInto('supportSettings')
      .values([
        {
          key: 'agent',
          // Summaries were on and next steps off: the one switch that stays must not take the summary away.
          values: JSON.stringify({
            enabled: true,
            triage: 'auto',
            summary: 'on',
            nextStep: 'off',
          }),
          createdAt: now,
          updatedAt: now,
          version: 3,
        },
        {
          key: 'reminders',
          values: JSON.stringify({ summary: 'kept' }),
          createdAt: now,
          updatedAt: now,
          version: 1,
        },
      ])
      .execute();
  },
  up: async ({ connection }) => {
    expect(await valuesOf(connection, 'agent')).toEqual({
      enabled: true,
      triage: 'auto',
      nextStep: 'on',
    });
    // Another record's key of the same name is not the agents' switch.
    expect(await valuesOf(connection, 'reminders')).toEqual({
      summary: 'kept',
    });
  },
  down: async ({ connection }) => {
    // The summary has its switch back, set as the one that stayed.
    expect(await valuesOf(connection, 'agent')).toEqual({
      enabled: true,
      triage: 'auto',
      summary: 'on',
      nextStep: 'on',
    });
  },
});
