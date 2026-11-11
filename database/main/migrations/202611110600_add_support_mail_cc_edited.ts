import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// A ticket's mail replies are copied by default to whom the customer's latest mail was copied to, as replying to all
// does; once a person changes the Cc, their choice holds until the customer writes again. When they last changed it,
// on each of the ticket's threads. Empty until someone does, as for every thread before this.
const migration: MigrationDefinition = defineMigration({
  name: '202611110600_add_support_mail_cc_edited',
  async up({ builder }) {
    await builder.alterCollection('supportMailThreads', (c) => {
      c.datetimeTz('ccEditedAt', { nullable: true });
    });
  },
  async down({ builder }) {
    await builder.alterCollection('supportMailThreads', (c) => {
      c.dropField('ccEditedAt');
    });
  },
});

export default migration;
