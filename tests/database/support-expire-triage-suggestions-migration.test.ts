import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import { expect } from 'vitest';

const now = new Date(Date.UTC(2026, 10, 18, 9));

const statuses = async (connection: {
  query: any;
}): Promise<Record<string, string>> =>
  Object.fromEntries(
    (
      await connection.query
        .selectFrom('supportAgentSuggestions')
        .select(['id', 'status'])
        .execute()
    ).map((row: { id: string; status: string }) => [row.id, row.status]),
  );

describeMigration('202611180200_expire_pending_triage_suggestions', {
  sources: [
    {
      packageName: 'support-expire-triage-suggestions-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  before: async ({ connection }) => {
    await connection.query
      .insertInto('supportAgentRuns')
      .values({
        id: 'run-1',
        capability: 'triage',
        ticketId: 'ticket-1',
        status: 'succeeded',
        settingVersion: 1,
        nextAttemptAt: now,
        createdAt: now,
      })
      .execute();
    await connection.query
      .insertInto('supportAgentSuggestions')
      .values(
        (
          [
            ['tag-waiting', 'addTag', 'pending'],
            ['priority-waiting', 'setPriority', 'pending'],
            ['tag-accepted', 'addTag', 'accepted'],
            // Not triage's: a next step still waits for a person.
            ['step-waiting', 'nextStep', 'pending'],
          ] as const
        ).map(([id, action, status]) => ({
          id,
          runId: 'run-1',
          ticketId: 'ticket-1',
          action,
          value: 'value',
          reason: 'Why.',
          status,
          createdAt: now,
        })),
      )
      .execute();
  },
  up: async ({ connection }) => {
    expect(await statuses(connection)).toEqual({
      'tag-waiting': 'expired',
      'priority-waiting': 'expired',
      'tag-accepted': 'accepted',
      'step-waiting': 'pending',
    });
  },
  down: async ({ connection }) => {
    // Nothing to restore: what was overtaken stays so.
    expect((await statuses(connection))['tag-waiting']).toBe('expired');
  },
});
