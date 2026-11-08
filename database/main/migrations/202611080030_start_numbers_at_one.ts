import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// Ticket, task and approval numbers start at 1 instead of 1001. A counter whose table holds no record yet starts over
// from 1: a fresh install, whose task counter the task number migration set at 1000. One whose table has records keeps
// counting where it is, as those numbers are already out in mail subjects and messages. The ticket and approval
// counters of a fresh install are inserted by their seeds after this, already at 0.
const COUNTERS: readonly { readonly key: string; readonly table: string }[] = [
  { key: 'ticketNumber', table: 'tickets' },
  { key: 'taskNumber', table: 'tasks' },
  { key: 'approvalNumber', table: 'approvals' },
];
const OLD_START = 1000;

const migration: MigrationDefinition = defineMigration({
  name: '202611080030_start_numbers_at_one',
  async up({ query }) {
    for (const { key, table } of COUNTERS) {
      const any = await query
        .selectFrom(table)
        .select('id')
        .limit(1)
        .executeTakeFirst();
      if (any) continue;
      await query
        .updateTable('supportCounters')
        .set({ value: 0 })
        .where('key', '=', key)
        .execute();
    }
  },
  // The reverse: a counter still at 0 over an empty table goes back to the old start.
  async down({ query }) {
    for (const { key, table } of COUNTERS) {
      const any = await query
        .selectFrom(table)
        .select('id')
        .limit(1)
        .executeTakeFirst();
      if (any) continue;
      await query
        .updateTable('supportCounters')
        .set({ value: OLD_START })
        .where('key', '=', key)
        .where('value', '=', 0)
        .execute();
    }
  },
});

export default migration;
