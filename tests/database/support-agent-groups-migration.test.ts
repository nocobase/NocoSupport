import { randomUUID } from 'node:crypto';
import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-agent-groups-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

const run = (ticketId: string | null) => ({
  id: randomUUID(),
  capability: 'grouping',
  ticketId,
  status: 'queued',
  settingVersion: 1,
  attempts: 0,
  nextAttemptAt: new Date(),
  createdAt: new Date(),
});

describeMigration('202611070080_create_support_agent_groups', {
  sources,
  up: async ({ connection }) => {
    const { query } = connection;
    // A run over many tickets belongs to none.
    await query
      .insertInto('supportAgentRuns')
      .values({ ...run(null), id: 'run-many' })
      .execute();
    await query
      .insertInto('supportAgentRuns')
      .values(run('ticket-1'))
      .execute();
    await query
      .insertInto('supportAgentGroups')
      .values({
        id: 'group-1',
        runId: 'run-many',
        theme: '导出超时',
        reason: '三家客户都在报导出超时。',
        taskId: null,
        createdAt: new Date(),
      })
      .execute();
  },
  down: async ({ connection }) => {
    const { query } = connection;
    await expect(
      query.selectFrom('supportAgentGroups').select('id').execute(),
    ).rejects.toThrow();
    // What belonged to no ticket went with the change; the rest stayed.
    const left = await query
      .selectFrom('supportAgentRuns')
      .select('ticketId')
      .execute();
    expect(left.length).toBeGreaterThan(0);
    expect(left.every((row) => row.ticketId === 'ticket-1')).toBe(true);
    await expect(
      query.insertInto('supportAgentRuns').values(run(null)).execute(),
    ).rejects.toThrow();
  },
});

describeMigration('202611200300_add_support_grouping_confidence', {
  sources,
  before: async ({ connection }) => {
    await connection.query
      .insertInto('supportAgentGroups')
      .values({
        id: 'legacy-group',
        runId: 'legacy-run',
        theme: 'Export fails',
        reason: '',
        createdAt: new Date(),
      })
      .execute();
  },
  up: async ({ connection, expectCollection }) => {
    await expectCollection('supportAgentGroups').toHaveField('confidence', {
      type: 'string',
      nullable: true,
    });
    const legacy = await connection.query
      .selectFrom('supportAgentGroups')
      .select('confidence')
      .where('id', '=', 'legacy-group')
      .executeTakeFirstOrThrow();
    expect(legacy.confidence).toBeNull();
    await connection.query
      .updateTable('supportAgentGroups')
      .set({ confidence: 'certain' })
      .where('id', '=', 'legacy-group')
      .execute();
  },
  down: async ({ connection }) => {
    const legacy = await connection.query
      .selectFrom('supportAgentGroups')
      .selectAll()
      .where('id', '=', 'legacy-group')
      .executeTakeFirstOrThrow();
    expect(legacy.theme).toBe('Export fails');
    expect(legacy).not.toHaveProperty('confidence');
  },
});
