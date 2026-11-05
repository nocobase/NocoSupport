import { defineMigration } from '@nocobase/db';

export default defineMigration({
  name: '202611050004_create_support_mail',
  async up({ builder }) {
    await builder.createCollection('supportMailboxes', (c) => {
      c.string('id', { length: 36, nullable: false }).primary();
      c.string('serviceUserId', { length: 255, nullable: false });
      c.string('accountId', { length: 255, nullable: false }).unique();
      c.string('identityId', { length: 255, nullable: false });
      c.string('address', { length: 320, nullable: false }).unique();
      c.string('displayName', { length: 255, nullable: false });
      c.boolean('enabled', { nullable: false, defaultValue: false });
      c.string('serviceId', { length: 36, nullable: true });
      c.string('priority', { length: 16, nullable: false });
      c.json('tagIds', { nullable: false });
      c.boolean('acknowledge', { nullable: false, defaultValue: false });
      c.text('ackEn', { nullable: false });
      c.text('ackZh', { nullable: false });
      c.string('locale', { length: 16, nullable: false });
      c.text('cursor', { nullable: true });
      c.datetimeTz('enabledAt', { nullable: true });
      c.string('syncError', { length: 64, nullable: true });
      c.datetimeTz('createdAt', { nullable: false });
      c.datetimeTz('updatedAt', { nullable: false });
      c.index('enabled');
    });
    await builder.alterCollection('tickets', (c) => {
      c.string('mergedIntoId', { length: 36, nullable: true });
      c.index('mergedIntoId', { name: 'ix_tickets_merged_into' });
    });
    await builder.createCollection('supportMailMessages', (c) => {
      c.string('id', { length: 36, nullable: false }).primary();
      c.string('mailboxId', { length: 36, nullable: false });
      // Hash the normalized Message-ID (or provider ID), so arbitrary provider IDs fit a portable unique index.
      c.string('dedupKey', { length: 64, nullable: false });
      c.string('messageId', { length: 255, nullable: false });
      c.text('internetMessageId', { nullable: true });
      c.string('state', { length: 32, nullable: false });
      c.string('reason', { length: 64, nullable: true });
      c.json('snapshot', { nullable: false });
      c.string('ticketId', { length: 36, nullable: true });
      c.string('entryId', { length: 36, nullable: true });
      c.datetimeTz('createdAt', { nullable: false });
      c.unique(['mailboxId', 'dedupKey']);
      c.index(['state', 'createdAt']);
      c.index('ticketId');
      c.foreignKey('mailboxId', { references: { collection: 'supportMailboxes', fields: ['id'] } });
    });
    await builder.createCollection('supportMailThreads', (c) => {
      c.string('id', { length: 36, nullable: false }).primary();
      c.string('ticketId', { length: 36, nullable: false });
      c.string('mailboxId', { length: 36, nullable: false });
      c.text('subject', { nullable: false });
      c.string('replyMessageId', { length: 255, nullable: false });
      c.unique(['ticketId', 'mailboxId']);
      c.foreignKey('ticketId', { references: { collection: 'tickets', fields: ['id'] } });
      c.foreignKey('mailboxId', { references: { collection: 'supportMailboxes', fields: ['id'] } });
    });
    await builder.createCollection('supportMailFollowers', (c) => {
      c.string('id', { length: 36, nullable: false }).primary();
      c.string('ticketId', { length: 36, nullable: false });
      c.string('contactId', { length: 36, nullable: false });
      c.unique(['ticketId', 'contactId']);
      c.foreignKey('ticketId', { references: { collection: 'tickets', fields: ['id'] } });
      c.foreignKey('contactId', { references: { collection: 'contacts', fields: ['id'] } });
    });
    await builder.createCollection('supportMailDeliveries', (c) => {
      c.string('id', { length: 36, nullable: false }).primary();
      c.string('ticketId', { length: 36, nullable: false });
      c.string('mailboxId', { length: 36, nullable: false });
      c.string('entryId', { length: 36, nullable: true });
      c.string('operationKey', { length: 255, nullable: false }).unique();
      c.string('submissionId', { length: 255, nullable: true });
      c.string('providerMessageId', { length: 255, nullable: true });
      c.string('status', { length: 32, nullable: false });
      c.string('error', { length: 64, nullable: true });
      c.json('compose', { nullable: true });
      c.text('text', { nullable: false });
      c.datetimeTz('createdAt', { nullable: false });
      c.foreignKey('ticketId', { references: { collection: 'tickets', fields: ['id'] } });
      c.foreignKey('mailboxId', { references: { collection: 'supportMailboxes', fields: ['id'] } });
      c.index('ticketId');
      c.index(['mailboxId', 'submissionId']);
      c.index(['mailboxId', 'providerMessageId']);
    });
  },
  async down({ builder }) {
    await builder.dropCollection('supportMailDeliveries');
    await builder.dropCollection('supportMailFollowers');
    await builder.dropCollection('supportMailThreads');
    await builder.dropCollection('supportMailMessages');
    await builder.dropCollection('supportMailboxes');
    await builder.alterCollection('tickets', (c) => {
      c.dropIndex('ix_tickets_merged_into');
    });
    await builder.alterCollection('tickets', (c) => {
      c.dropField('mergedIntoId');
    });
  },
});
