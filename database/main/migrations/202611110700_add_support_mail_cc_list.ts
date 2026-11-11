import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// Whom a person chose to copy a ticket's mail replies to, on each of its threads: addresses, any of them, contact or
// not, each with the name to show for it. Read only while that choice is newer than the customer's latest mail
// (`ccEditedAt`); empty until someone chooses, as for every thread before this.
const migration: MigrationDefinition = defineMigration({
  name: '202611110700_add_support_mail_cc_list',
  async up({ builder }) {
    await builder.alterCollection('supportMailThreads', (c) => {
      c.json('cc', { nullable: true });
    });
  },
  async down({ builder }) {
    await builder.alterCollection('supportMailThreads', (c) => {
      c.dropField('cc');
    });
  },
});

export default migration;
