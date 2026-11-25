import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// A deleted internal note: its author's own, or an agent's. Its words and files are gone for good, and its row stays
// where it stood on the timeline to say who deleted it and when. Null for every entry never deleted.
const migration: MigrationDefinition = defineMigration({
  name: '202611250200_add_ticket_entry_deleted',
  // Dropping a column rebuilds the table on SQLite, which other tables refer to; foreign key checks can only be turned
  // off outside a transaction.
  transaction: false,
  async up({ builder }) {
    await builder.alterCollection('ticketEntries', (collection) => {
      collection.datetimeTz('deletedAt', { nullable: true });
      collection.string('deletedById', { length: 36, nullable: true });
    });
  },
  async down({ builder }) {
    await builder.alterCollection('ticketEntries', (collection) => {
      collection.dropField('deletedById');
      collection.dropField('deletedAt');
    });
  },
});

export default migration;
