import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// Who someone in a group channel is among a company's contacts: the channel's own id for them (Feishu's open_id, Slack's
// user id) and the contact their tickets go under. Found by name among the group's company's contacts the first time
// they write, or made a contact of their own; a person can correct it. A group's default contact becomes only what is
// used when the channel cannot say who wrote.
const migration: MigrationDefinition = defineMigration({
  name: '202611111100_create_support_im_people',
  async up({ builder }) {
    await builder.createCollection('supportImPeople', (c) => {
      c.string('id', { length: 36, nullable: false });
      c.string('provider', { length: 16, nullable: false });
      c.string('senderId', { length: 255, nullable: false });
      c.string('contactId', { length: 36, nullable: false });
      // The name the channel gave them when they were matched or made, for the contact's page to say who it was.
      c.string('name', { length: 255, nullable: true });
      c.datetimeTz('createdAt', { nullable: false });
      c.primary('id', { name: 'pk_support_im_people' });
      c.unique(['provider', 'senderId'], { name: 'uq_support_im_people_sender' });
      c.index('contactId', { name: 'idx_support_im_people_contact' });
    });
  },
  async down({ builder }) {
    await builder.dropCollection('supportImPeople');
  },
});

export default migration;
