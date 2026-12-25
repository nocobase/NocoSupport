import { DEFAULT_ADMIN_CREDENTIALS } from '@nocobase/app-plugin-authentication/testing';
import { createAppTest } from '@nocobase/app-testing/server';
import {
  databaseManagerToken,
  type RepositoryMutationEvent,
} from '@nocobase/db';
import { describe, expect, it } from 'vitest';

import { changes } from '../../server/providers/support-live.js';
import { createStandaloneServer } from '../../server/standalone.js';

const event = (
  collection: string,
  rows: { collection: string; key: object; values?: object }[] | number,
): RepositoryMutationEvent =>
  ({
    operationId: 'op',
    connection: 'main',
    collection,
    operation: typeof rows === 'number' ? 'updateMany' : 'createOne',
    scope: 'transaction',
    meta: {},
    ...(typeof rows === 'number'
      ? { granularity: 'count', count: rows }
      : {
          granularity: 'rows',
          changes: rows.map((row) => ({ kind: 'created', ...row })),
        }),
  }) as RepositoryMutationEvent;

describe('what a transaction announces', () => {
  it('names the tickets written and those a ticket row belongs to', () => {
    const found = changes([
      event('tickets', [{ collection: 'tickets', key: { id: 't-1' } }]),
      event('ticketEntries', [
        {
          collection: 'ticketEntries',
          key: { id: 'e-1' },
          values: { ticketId: 't-2', content: 'never passed on' },
        },
      ]),
      event('ticketTags', [
        { collection: 'ticketTags', key: { ticketId: 't-3', tagId: 'x' } },
      ]),
    ]);
    expect([...found.tickets!].sort()).toEqual(['t-1', 't-2', 't-3']);
    expect(found.intake.size).toBe(0);
  });

  it('says some tickets changed when a write does not say which', () => {
    expect([
      ...changes([
        event('tickets', [{ collection: 'tickets', key: { id: 't-1' } }]),
        event('tickets', 4),
      ]).tickets!,
    ]).toEqual([]);
  });

  it('names the tasks written and those a note belongs to, or says some when a write does not say which', () => {
    const found = changes([
      event('tasks', [{ collection: 'tasks', key: { id: 'k-1' } }]),
      event('taskEntries', [
        {
          collection: 'taskEntries',
          key: { id: 'e-1' },
          values: { taskId: 'k-2', content: 'never passed on' },
        },
      ]),
    ]);
    expect([...found.tasks!].sort()).toEqual(['k-1', 'k-2']);
    expect(found.tickets).toBeNull();
    expect([...changes([event('tasks', 3)]).tasks!]).toEqual([]);
  });

  it('names the approval documents written, and says some when only an event of one was, which names its run', () => {
    const found = changes([
      event('approvalFlowDocuments', [
        { collection: 'approvalFlowDocuments', key: { id: '7' } },
      ]),
    ]);
    expect([...found.approvals!]).toEqual(['7']);
    // Numbered ids come as the driver reads them; one a number cannot hold exactly says only that some changed.
    for (const [id, expected] of [
      [7, ['7']],
      [7n, ['7']],
      [2 ** 60, []],
    ] as const) {
      const { approvals } = changes([
        event('approvalFlowDocuments', [
          { collection: 'approvalFlowDocuments', key: { id } },
        ]),
      ]);
      expect([...approvals!]).toEqual(expected);
    }
    expect(found.tickets).toBeNull();
    expect(found.tasks).toBeNull();
    // A comment writes an event only.
    expect([
      ...changes([
        event('approvalFlowEvents', [
          {
            collection: 'approvalFlowEvents',
            key: { id: '9' },
            values: { runId: '3', action: 'comment' },
          },
        ]),
      ]).approvals!,
    ]).toEqual([]);
  });

  it('says mail or form requests changed, and nothing of tickets it did not touch', () => {
    const found = changes([
      event('supportMailMessages', [
        { collection: 'supportMailMessages', key: { id: 'm-1' } },
      ]),
      event('supportFormRequests', 2),
    ]);
    expect(found.tickets).toBeNull();
    expect(found.tasks).toBeNull();
    expect(found.approvals).toBeNull();
    expect([...found.intake].sort()).toEqual(['forms', 'mail']);
  });
});

const test = createAppTest({
  createServer: createStandaloneServer,
  config: {
    app: { publicOrigin: 'http://localhost' },
    auth: { secret: 'test-auth-secret-at-least-32-characters' },
    users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
  },
});

test('every write to tickets, their rows, approvals, what happened to them, mail and form requests is observed, bulk ones staying one statement', async ({
  testApp,
}) => {
  const connection = testApp.application.container
    .resolve(databaseManagerToken)
    .connection();
  for (const collection of [
    'tickets',
    'ticketEntries',
    'ticketTags',
    'ticketParticipants',
    'supportMailMessages',
    'supportFormRequests',
    'approvalFlowDocuments',
    'approvalFlowEvents',
  ]) {
    const created = await connection.explainRepositoryEvents({
      collection,
      operation: 'createOne',
    });
    expect({
      collection,
      ids: created.subscriptions.map((s) => s.id),
    }).toEqual({ collection, ids: expect.arrayContaining(['support-live']) });
  }
  // It asks for no keys of a bulk write, so it does not turn one statement into a write per row.
  const bulk = await connection.explainRepositoryEvents({
    collection: 'tickets',
    operation: 'updateMany',
  });
  expect(bulk.subscriptions.find((s) => s.id === 'support-live')?.keys).toBe(
    false,
  );
  expect(bulk.strategy).toBe('single-statement');
});
