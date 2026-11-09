import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// A mail whose text is too long to show in full goes into its ticket cut short; the whole text stays in the mail's
// record, and this is its length, so the ticket can say it was cut and offer the whole. Empty when it went in whole,
// as all mail processed before this did.
const migration: MigrationDefinition = defineMigration({
  name: '202611090100_add_support_mail_body_length',
  async up({ builder }) {
    await builder.alterCollection('supportMailMessages', (c) => {
      c.integer('fullBodyLength', { nullable: true });
    });
  },
  async down({ builder }) {
    await builder.alterCollection('supportMailMessages', (c) => {
      c.dropField('fullBodyLength');
    });
  },
});

export default migration;
