import { defineMigration } from '@nocobase/db';

// Each ticket, task and approval names the lifecycle definition that created it, so a later version of a process can
// run on the same table without either version reading or moving the other's records. Every record of these tables
// was created by the only definition its table has ever had, through the runtime, so that definition's name is the
// reliable binding; a value already there is kept.
const BINDINGS: readonly (readonly [collection: string, definition: string])[] =
  [
    ['tickets', 'tickets'],
    ['tasks', 'tasks'],
    ['approvals', 'approvals'],
  ];

// A ticket also keeps when its state's trigger is next due (`lifecycleDueAt`): the runtime writes it as the ticket
// enters a state, from the parameters the ticket was created with, and the sweep reads it. The next migration fills
// it for the tickets already waiting.
export default defineMigration({
  name: '202611230100_bind_lifecycle_definitions',
  // Not in a transaction: `down` drops a column, which SQLite does by rebuilding the table, and it can set its foreign
  // key checks aside for that only outside one; other tables refer to all three. `up` can be run again after a
  // failure part-way only once the column it added is dropped, which `down` does.
  transaction: false,
  async up({ builder, query }) {
    for (const [collection, definition] of BINDINGS) {
      await builder.alterCollection(collection, (c) => {
        c.string('lifecycleDefinition', { length: 128, nullable: true });
      });
      await query
        .updateTable(collection)
        .set({ lifecycleDefinition: definition })
        .where('lifecycleDefinition', 'is', null)
        .execute();
    }
    await builder.alterCollection('tickets', (c) => {
      c.datetimeTz('lifecycleDueAt', { nullable: true });
      c.index(['status', 'lifecycleDueAt'], { name: 'ix_tickets_status_due' });
    });
  },
  async down({ builder }) {
    // Apart: in one change PostgreSQL drops the column first, and the index with it, before the index is dropped.
    await builder.alterCollection('tickets', (c) => {
      c.dropIndex('ix_tickets_status_due');
    });
    await builder.alterCollection('tickets', (c) => {
      c.dropField('lifecycleDueAt');
    });
    for (const [collection] of [...BINDINGS].reverse())
      await builder.alterCollection(collection, (c) => {
        c.dropField('lifecycleDefinition');
      });
  },
});
