import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// A reply joining a ticket keeps only what the customer newly wrote, leaving out the earlier mail their program quoted
// beneath it, which the ticket already holds: whether that was left out, so the ticket can say so and open the whole
// mail. False for all mail processed before this, which went in with its quote.
const migration: MigrationDefinition = defineMigration({
  name: '202611110500_add_support_mail_quote_hidden',
  async up({ builder }) {
    await builder.alterCollection('supportMailMessages', (c) => {
      c.boolean('quoteHidden', { nullable: false, defaultValue: false });
    });
  },
  async down({ builder }) {
    await builder.alterCollection('supportMailMessages', (c) => {
      c.dropField('quoteHidden');
    });
  },
});

export default migration;
