import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// When an internal note was last corrected by its author: a note is the only entry that can change, and the timeline
// says it did. Null for every entry never edited.
const migration: MigrationDefinition = defineMigration({
  name: '202611040005_add_ticket_entry_edited_at',
  async up({ builder }) {
    await builder.alterCollection('ticketEntries', (collection) => {
      collection.datetimeTz('editedAt', { nullable: true });
    });
  },
  async down({ builder }) {
    await builder.alterCollection('ticketEntries', (collection) => {
      collection.dropField('editedAt');
    });
  },
});

export default migration;
