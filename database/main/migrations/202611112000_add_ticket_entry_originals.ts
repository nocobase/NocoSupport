import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// A reply translated into the customer's language before it was sent keeps what the colleague wrote, in the team's
// language, beside what the customer was sent: the team reads it on the timeline, and the customer never sees it.
// Empty on every entry before this, and on replies sent as written.
const migration: MigrationDefinition = defineMigration({
  name: '202611112000_add_ticket_entry_originals',
  async up({ builder }) {
    await builder.alterCollection('ticketEntries', (c) => {
      c.text('originalContent', { nullable: true });
      c.string('originalLanguage', { length: 16, nullable: true });
    });
  },
  async down({ builder }) {
    await builder.alterCollection('ticketEntries', (c) => {
      c.dropField('originalLanguage');
      c.dropField('originalContent');
    });
  },
});

export default migration;
