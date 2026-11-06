import { defineMigration } from '@nocobase/db';

// The Feishu channel: the one app this deployment connects, the groups its bot was seen in and the company each is bound
// to, what arrived, which thread is which ticket, and what is owed back to a group. A message that matters is stored
// before it is handled, so a failure or a group not yet bound never loses it.
export default defineMigration({
  name: '202611060002_create_support_feishu',
  async up({ builder }) {
    await builder.createCollection('supportFeishuApps', (c) => {
      c.string('id', { length: 36, nullable: false }).primary();
      c.string('appId', { length: 255, nullable: false });
      c.text('appSecret', { nullable: false });
      c.string('domain', { length: 16, nullable: false });
      c.boolean('enabled', { nullable: false, defaultValue: false });
      c.string('botOpenId', { length: 255, nullable: true });
      c.string('botName', { length: 255, nullable: true });
      c.string('serviceUserId', { length: 255, nullable: false });
      c.datetimeTz('createdAt', { nullable: false });
      c.datetimeTz('updatedAt', { nullable: false });
    });
    await builder.createCollection('supportFeishuGroups', (c) => {
      c.string('id', { length: 36, nullable: false }).primary();
      c.string('chatId', { length: 255, nullable: false }).unique();
      c.string('name', { length: 255, nullable: true });
      c.boolean('external', { nullable: false, defaultValue: false });
      c.string('companyId', { length: 36, nullable: true });
      c.string('contactId', { length: 36, nullable: true });
      c.string('locale', { length: 16, nullable: false });
      c.datetimeTz('createdAt', { nullable: false });
      c.datetimeTz('updatedAt', { nullable: false });
      c.index('companyId');
    });
    await builder.createCollection('supportFeishuThreads', (c) => {
      c.string('id', { length: 36, nullable: false }).primary();
      c.string('ticketId', { length: 36, nullable: false });
      c.string('chatId', { length: 255, nullable: false });
      c.string('rootMessageId', { length: 255, nullable: false }).unique();
      c.datetimeTz('createdAt', { nullable: false });
      c.index('ticketId');
    });
    await builder.createCollection('supportFeishuMessages', (c) => {
      c.string('id', { length: 36, nullable: false }).primary();
      c.string('messageId', { length: 255, nullable: false }).unique();
      c.string('chatId', { length: 255, nullable: false });
      c.string('rootMessageId', { length: 255, nullable: false });
      c.string('senderOpenId', { length: 255, nullable: true });
      c.boolean('fromOwnTenant', { nullable: false, defaultValue: false });
      c.boolean('mentionsBot', { nullable: false, defaultValue: false });
      c.string('messageType', { length: 32, nullable: false });
      c.text('content', { nullable: false });
      c.json('mentions', { nullable: true });
      c.string('state', { length: 16, nullable: false });
      c.string('reason', { length: 32, nullable: true });
      c.integer('attempts', { nullable: false, defaultValue: 0 });
      c.datetimeTz('nextAttemptAt', { nullable: true });
      c.datetimeTz('claimedUntil', { nullable: true });
      c.string('ticketId', { length: 36, nullable: true });
      c.string('entryId', { length: 36, nullable: true });
      c.datetimeTz('createdAt', { nullable: false });
      c.index(['state', 'nextAttemptAt']);
      c.index(['chatId', 'state']);
    });
    await builder.createCollection('supportFeishuDeliveries', (c) => {
      c.string('id', { length: 36, nullable: false }).primary();
      c.string('ticketId', { length: 36, nullable: true });
      c.string('entryId', { length: 36, nullable: true });
      c.string('kind', { length: 16, nullable: false });
      c.string('chatId', { length: 255, nullable: false });
      c.string('targetMessageId', { length: 255, nullable: false });
      c.text('content', { nullable: false });
      c.string('state', { length: 16, nullable: false });
      c.integer('attempts', { nullable: false, defaultValue: 0 });
      c.datetimeTz('nextAttemptAt', { nullable: true });
      c.datetimeTz('claimedUntil', { nullable: true });
      c.string('lastError', { length: 64, nullable: true });
      c.string('sentMessageId', { length: 255, nullable: true });
      c.datetimeTz('createdAt', { nullable: false });
      c.datetimeTz('sentAt', { nullable: true });
      c.index(['state', 'nextAttemptAt']);
      c.index('ticketId');
    });
  },
  async down({ builder }) {
    await builder.dropCollection('supportFeishuDeliveries');
    await builder.dropCollection('supportFeishuMessages');
    await builder.dropCollection('supportFeishuThreads');
    await builder.dropCollection('supportFeishuGroups');
    await builder.dropCollection('supportFeishuApps');
  },
});
