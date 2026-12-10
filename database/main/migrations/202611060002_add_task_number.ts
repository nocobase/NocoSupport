import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// A task's number, shown as `T-1001`, as a ticket and an approval have theirs. The tasks there already are take theirs
// in the order they were created, from 1001, and the counter carries on after them.
const TASK_NUMBER_COUNTER = 'taskNumber';
const FIRST_NUMBER = 1001;

const migration: MigrationDefinition = defineMigration({
  name: '202611060002_add_task_number',
  async up({ builder, query }) {
    await builder.alterCollection('tasks', (collection) => {
      collection.integer('number', { nullable: false, defaultValue: 0 });
    });
    const rows = await query
      .selectFrom('tasks')
      .select('id')
      .orderBy('createdAt')
      .orderBy('id')
      .execute();
    let next = FIRST_NUMBER;
    for (const row of rows) {
      await query
        .updateTable('tasks')
        .set({ number: next })
        .where('id', '=', row.id)
        .execute();
      next += 1;
    }
    await builder.alterCollection('tasks', (collection) => {
      collection.unique('number', { name: 'uq_tasks_number' });
    });
    await query
      .insertInto('supportCounters')
      .values({ key: TASK_NUMBER_COUNTER, value: next - 1 })
      .execute();
  },
  async down({ builder, query }) {
    await query
      .deleteFrom('supportCounters')
      .where('key', '=', TASK_NUMBER_COUNTER)
      .execute();
    await builder.alterCollection('tasks', (collection) => {
      // unique() made a constraint, which PostgreSQL will not drop as an index; where the constraint is an
      // index (SQLite, MySQL) this drops the index.
      collection.dropConstraint('uq_tasks_number');
    });
    await builder.alterCollection('tasks', (collection) => {
      collection.dropField('number');
    });
  },
});

export default migration;
