import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// What a group channel's bot says to customers by itself, one row per channel: whether a new ticket is acknowledged, and
// each automatic text in the languages it is kept in. A text left out reads as NocoSupport ships it.
const migration: MigrationDefinition = defineMigration({
  name: '202611121500_create_support_im_auto_replies',
  async up({ builder }) {
    await builder.createCollection('supportImAutoReplies', (c) => {
      c.string('id', { length: 36, nullable: false });
      c.string('provider', { length: 16, nullable: false });
      c.boolean('ackEnabled', { nullable: false, defaultValue: true });
      // `{ [text]: { [language]: string } }`, only what a person changed.
      c.json('texts', { nullable: true });
      c.datetimeTz('createdAt', { nullable: false });
      c.datetimeTz('updatedAt', { nullable: false });
      c.primary('id', { name: 'pk_support_im_auto_replies' });
      c.unique(['provider'], { name: 'uq_support_im_auto_replies_provider' });
    });
  },
  async down({ builder }) {
    await builder.dropCollection('supportImAutoReplies');
  },
});

export default migration;
