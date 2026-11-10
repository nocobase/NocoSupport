import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// The senders a support mailbox sets aside: whole addresses, or `@domain` for every address at that domain, kept
// lower case. Their mail goes straight to ignored mail unless the sender is a contact. Empty on every mailbox before
// this, as nothing was ignored by sender.
const migration: MigrationDefinition = defineMigration({
  name: '202611100100_add_support_mailbox_ignored_senders',
  async up({ builder }) {
    await builder.alterCollection('supportMailboxes', (c) => {
      c.json('ignoredSenders', { nullable: true });
    });
  },
  async down({ builder }) {
    await builder.alterCollection('supportMailboxes', (c) => {
      c.dropField('ignoredSenders');
    });
  },
});

export default migration;
