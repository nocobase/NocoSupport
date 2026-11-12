import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// A group message keeps the name its channel gave the sender, so a colleague answering in the customer's group is shown
// as who they are rather than as the channel, and the files it brought that the ticket could not take, each with why,
// shown under the message rather than said in its words. Empty on every message before this.
const migration: MigrationDefinition = defineMigration({
  name: '202611121800_add_support_im_message_senders',
  async up({ builder }) {
    await builder.alterCollection('supportImMessages', (c) => {
      c.string('senderName', { length: 255, nullable: true });
      c.json('refusedFiles', { nullable: true });
    });
  },
  async down({ builder }) {
    await builder.alterCollection('supportImMessages', (c) => {
      c.dropField('refusedFiles');
      c.dropField('senderName');
    });
  },
});

export default migration;
