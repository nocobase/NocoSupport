import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import { expect } from 'vitest';

const now = new Date(Date.UTC(2026, 10, 25, 9));

const rows = async (connection: { query: any }) => ({
  runs: (
    await connection.query
      .selectFrom('supportAgentRuns')
      .select(['id', 'capability'])
      .orderBy('id')
      .execute()
  ).map((row: { id: string; capability: string }) => [row.id, row.capability]),
  suggestions: (
    await connection.query
      .selectFrom('supportAgentSuggestions')
      .select(['id', 'action'])
      .orderBy('id')
      .execute()
  ).map((row: { id: string; action: string }) => [row.id, row.action]),
});

describeMigration('202611250400_fold_follow_up_into_draft', {
  sources: [
    {
      packageName: 'support-fold-follow-up-into-draft-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  before: async ({ connection }) => {
    const { query } = connection;
    await query
      .insertInto('companies')
      .values({
        id: 'company-1',
        name: 'Acme',
        ownerId: 'user-1',
        createdAt: now,
        updatedAt: now,
      })
      .execute();
    await query
      .insertInto('contacts')
      .values({
        id: 'contact-1',
        name: 'Ann',
        companyId: 'company-1',
        ownerId: 'user-1',
        createdAt: now,
        updatedAt: now,
      })
      .execute();
    await query
      .insertInto('services')
      .values({
        id: 'service-1',
        name: 'Standard',
        targets: JSON.stringify({}),
        createdAt: now,
        updatedAt: now,
      })
      .execute();
    const substatus = await query
      .selectFrom('ticketSubstatuses')
      .select('id')
      .executeTakeFirst();
    if (!substatus)
      await query
        .insertInto('ticketSubstatuses')
        .values({
          id: 'substatus-1',
          status: 'open',
          key: 'open',
          createdAt: now,
          updatedAt: now,
        })
        .execute();
    await query
      .insertInto('tickets')
      .values({
        id: 'ticket-1',
        number: 1,
        title: 'Export fails',
        companyId: 'company-1',
        contactId: 'contact-1',
        serviceId: 'service-1',
        status: 'open',
        statusChangedAt: now,
        substatusId: substatus?.id ?? 'substatus-1',
        createdAt: now,
        updatedAt: now,
      })
      .execute();
    // A follow-up on a done task, a draft a person asked for, and a triage, each with what a person made of it.
    await query
      .insertInto('supportAgentRuns')
      .values(
        (
          [
            ['run-1', 'followUp', 'taskCompleted'],
            ['run-2', 'draft', 'person'],
            ['run-3', 'triage', 'ticketCreated'],
          ] as const
        ).map(([id, capability, trigger]) => ({
          id,
          capability,
          trigger,
          ticketId: 'ticket-1',
          status: 'succeeded',
          settingVersion: 1,
          nextAttemptAt: now,
          createdAt: now,
        })),
      )
      .execute();
    await query
      .insertInto('supportAgentSuggestions')
      .values(
        (
          [
            ['s-1', 'run-1', 'followUpReply'],
            ['s-2', 'run-2', 'draftReply'],
            ['s-3', 'run-3', 'setPriority'],
          ] as const
        ).map(([id, runId, action]) => ({
          id,
          runId,
          ticketId: 'ticket-1',
          action,
          value: runId,
          reason: '',
          status: 'accepted',
          createdAt: now,
        })),
      )
      .execute();
  },
  up: async ({ connection }) => {
    expect(await rows(connection)).toEqual({
      runs: [
        ['run-1', 'draft'],
        ['run-2', 'draft'],
        ['run-3', 'triage'],
      ],
      suggestions: [
        ['s-1', 'draftReply'],
        ['s-2', 'draftReply'],
        ['s-3', 'setPriority'],
      ],
    });
  },
  // Only the draft written on a done task goes back: a person's own draft was never a follow-up.
  down: async ({ connection }) => {
    expect(await rows(connection)).toEqual({
      runs: [
        ['run-1', 'followUp'],
        ['run-2', 'draft'],
        ['run-3', 'triage'],
      ],
      suggestions: [
        ['s-1', 'followUpReply'],
        ['s-2', 'draftReply'],
        ['s-3', 'setPriority'],
      ],
    });
  },
});
