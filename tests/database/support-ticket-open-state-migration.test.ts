import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

import migration from '../../database/main/migrations/202611050003_rename_ticket_pending_to_open.js';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-ticket-open-state-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

describeMigration('202611050003_rename_ticket_pending_to_open', {
  sources,
  up: async ({ connection }) => {
    const { query } = connection;
    const now = new Date();
    await query
      .insertInto('ticketSubstatuses')
      .values({
        id: 'substatus-pending',
        key: 'pending',
        status: 'pending',
        name: null,
        builtIn: true,
        isDefault: true,
        sort: 10,
        enabled: true,
        createdAt: now,
        updatedAt: now,
      })
      .execute();
    const entry = (lifecycle: string, version: number) => ({
      lifecycle,
      recordId: 'r-1',
      transition: 'changePendingSubstatus',
      from: 'pending',
      to: 'pending',
      actorId: 'a-1',
      input: JSON.stringify({ substatusId: 'substatus-pending' }),
      at: now,
      version,
      requestKey: `k-${version}`,
    });
    await query
      .insertInto('lifecycleTransitions')
      .values([entry('tickets', 1), entry('approvals', 2)])
      .execute();

    const run = migration.up as unknown as (context: {
      query: typeof query;
    }) => Promise<void>;
    await run({ query });
    const row = await query
      .selectFrom('ticketSubstatuses')
      .select(['id', 'key', 'status'])
      .where('id', 'in', ['substatus-pending', 'substatus-open'])
      .execute();
    expect(row).toEqual([
      { id: 'substatus-open', key: 'open', status: 'open' },
    ]);
    const log = await query
      .selectFrom('lifecycleTransitions')
      .select(['lifecycle', 'transition', 'from', 'to'])
      .orderBy('version', 'asc')
      .execute();
    expect(log).toEqual([
      {
        lifecycle: 'tickets',
        transition: 'changeOpenSubstatus',
        from: 'open',
        to: 'open',
      },
      // Another lifecycle's `pending` is its own.
      {
        lifecycle: 'approvals',
        transition: 'changePendingSubstatus',
        from: 'pending',
        to: 'pending',
      },
    ]);

    const back = migration.down as unknown as typeof run;
    await back({ query });
    expect(
      await query
        .selectFrom('ticketSubstatuses')
        .select(['id', 'key', 'status'])
        .where('id', 'in', ['substatus-pending', 'substatus-open'])
        .execute(),
    ).toEqual([{ id: 'substatus-pending', key: 'pending', status: 'pending' }]);
    expect(
      await query
        .selectFrom('lifecycleTransitions')
        .select('to')
        .where('lifecycle', '=', 'tickets')
        .execute(),
    ).toEqual([{ to: 'pending' }]);
    await query
      .deleteFrom('lifecycleTransitions')
      .where('recordId', '=', 'r-1')
      .execute();
    await query
      .deleteFrom('ticketSubstatuses')
      .where('id', '=', 'substatus-pending')
      .execute();
  },
  down: async () => undefined,
});
