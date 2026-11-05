import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// A task is now done or not, with no cancelled state to read back: a cancelled task is finished with, so it reads as
// done from when it was cancelled. Its timeline keeps saying what happened. `down` cannot tell these from the tasks
// really done, and leaves them done.
const migration: MigrationDefinition = defineMigration({
  name: '202611050004_complete_cancelled_tasks',
  async up({ query }) {
    const rows = await query
      .selectFrom('tasks')
      .select(['id', 'statusChangedAt'])
      .where('status', '=', 'cancelled')
      .execute();
    for (const row of rows)
      await query
        .updateTable('tasks')
        .set({ status: 'done', completedAt: row.statusChangedAt })
        .where('id', '=', row.id)
        .execute();
  },
  async down() {
    // Nothing to undo: see above.
  },
});

export default migration;
