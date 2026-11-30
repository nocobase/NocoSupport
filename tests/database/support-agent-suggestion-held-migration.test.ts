import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import { expect } from 'vitest';

const now = new Date(Date.UTC(2026, 10, 30, 9));

const held = async (connection: { query: any }) =>
  (
    await connection.query
      .selectFrom('supportAgentSuggestions')
      .select(['id', 'held'])
      .orderBy('id')
      .execute()
  ).map((row: { id: string; held: string | null }) => [row.id, row.held]);

describeMigration('202611300100_add_support_agent_suggestion_held', {
  sources: [
    {
      packageName: 'support-agent-suggestion-held-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  before: async ({ connection }) => {
    const { query } = connection;
    // A grounded answer, one that cites nothing, a courtesy, one it sent itself, and a draft a person asked for.
    const runs = [
      ['run-1', 'reply', { answerable: true, citations: [{ docId: 'd' }] }],
      ['run-2', 'reply', { answerable: false, citations: [] }],
      ['run-3', 'reply', { answerable: false, citations: [], courtesy: true }],
      ['run-4', 'reply', { answerable: false, citations: [], sent: true }],
      ['run-5', 'draft', { answerable: false, citations: [] }],
    ] as const;
    await query
      .insertInto('supportAgentRuns')
      .values(
        runs.map(([id, capability, result]) => ({
          id,
          capability,
          ticketId: 'ticket-1',
          status: 'succeeded',
          settingVersion: 1,
          nextAttemptAt: now,
          createdAt: now,
          result: JSON.stringify(result),
        })),
      )
      .execute();
    await query
      .insertInto('supportAgentSuggestions')
      .values(
        (
          [
            ['s-1', 'run-1', 'customerReply', 'accepted'],
            ['s-2', 'run-2', 'customerReply', 'rejected'],
            ['s-3', 'run-3', 'customerReply', 'accepted'],
            ['s-4', 'run-4', 'customerReply', 'sent'],
            ['s-5', 'run-5', 'draftReply', 'accepted'],
          ] as const
        ).map(([id, runId, action, status]) => ({
          id,
          runId,
          ticketId: 'ticket-1',
          action,
          value: runId,
          reason: '',
          status,
          createdAt: now,
        })),
      )
      .execute();
  },
  // Only the customer agent's draft that rested on no source and was no courtesy is held; one it sent was not a draft.
  up: async ({ connection }) => {
    expect(await held(connection)).toEqual([
      ['s-1', null],
      ['s-2', 'notGrounded'],
      ['s-3', null],
      ['s-4', null],
      ['s-5', null],
    ]);
  },
  down: async ({ connection }) => {
    const columns = await connection.query
      .selectFrom('supportAgentSuggestions')
      .selectAll()
      .where('id', '=', 's-2')
      .executeTakeFirst();
    expect(columns).not.toHaveProperty('held');
  },
});
