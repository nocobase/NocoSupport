import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// When a ticket last changed for its customer: its creation or its latest customer-visible timeline entry. The
// customer portal shows and sorts by it instead of `updatedAt`, which internal work moves too. Existing tickets
// start from their creation time.
const migration: MigrationDefinition = defineMigration({
  name: '202610300007_add_ticket_customer_activity',
  async up({ builder, query }) {
    await builder.alterCollection('tickets', (collection) => {
      collection.datetimeTz('customerActivityAt', { nullable: true });
    });
    // The index on its own: SQLite adds the column by rebuilding the table.
    await builder.alterCollection('tickets', (collection) => {
      collection.index('customerActivityAt', {
        name: 'ix_tickets_customer_activity',
      });
    });
    const rows = await query.selectFrom('tickets').select(['id', 'createdAt']).execute();
    for (const row of rows)
      await query
        .updateTable('tickets')
        .set({ customerActivityAt: row.createdAt })
        .where('id', '=', row.id)
        .execute();
  },
  async down({ builder }) {
    await builder.alterCollection('tickets', (collection) => {
      collection.dropIndex('ix_tickets_customer_activity');
    });
    await builder.alterCollection('tickets', (collection) => {
      collection.dropField('customerActivityAt');
    });
  },
});

export default migration;
