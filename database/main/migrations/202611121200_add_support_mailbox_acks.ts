import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// A mailbox's acknowledgement of a new ticket, kept in each language a team can work in, by BCP 47 tag, so it goes to a
// customer in theirs as written. Empty until someone saves the mailbox again: until then the one text it kept (`ack`)
// stands for its language and the others are as shipped.
const migration: MigrationDefinition = defineMigration({
  name: '202611121200_add_support_mailbox_acks',
  async up({ builder }) {
    await builder.alterCollection('supportMailboxes', (c) => {
      c.json('acks', { nullable: true });
    });
  },
  async down({ builder }) {
    await builder.alterCollection('supportMailboxes', (c) => {
      c.dropField('acks');
    });
  },
});

export default migration;
