import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// The tables every messaging platform shares: the chats it delivered from, the threads bound to business records, what
// arrived and what is owed, and the names senders go by. Every row says which platform and connection it belongs to.

const migration: MigrationDefinition = defineMigration({
  name: '202612010100_messaging_create_tables',
  async up({ builder }) {
    await builder.createCollection('messagingChats', (c) => {
      c.string('id', { length: 36, nullable: false }).primary();
      c.string('platform', { length: 32, nullable: false });
      c.string('connectionId', { length: 64, nullable: false });
      c.string('chatId', { length: 255, nullable: false });
      c.string('name', { length: 255, nullable: true });
      c.boolean('external', { nullable: false, defaultValue: false });
      c.string('subjectType', { length: 32, nullable: true });
      c.string('subjectId', { length: 64, nullable: true });
      c.string('locale', { length: 16, nullable: false });
      c.datetimeTz('createdAt', { nullable: false });
      c.datetimeTz('updatedAt', { nullable: false });
      c.unique(['platform', 'connectionId', 'chatId']);
      c.index(['subjectType', 'subjectId']);
    });
    await builder.createCollection('messagingThreads', (c) => {
      c.string('id', { length: 36, nullable: false }).primary();
      c.string('platform', { length: 32, nullable: false });
      c.string('connectionId', { length: 64, nullable: false });
      c.string('chatId', { length: 255, nullable: false });
      c.string('rootMessageId', { length: 255, nullable: false });
      c.string('subjectType', { length: 32, nullable: false });
      c.string('subjectId', { length: 64, nullable: false });
      c.datetimeTz('createdAt', { nullable: false });
      c.unique(['platform', 'connectionId', 'rootMessageId']);
      c.index(['subjectType', 'subjectId']);
      c.index(['platform', 'connectionId', 'chatId']);
    });
    await builder.createCollection('messagingInbound', (c) => {
      c.string('id', { length: 36, nullable: false }).primary();
      c.string('platform', { length: 32, nullable: false });
      c.string('connectionId', { length: 64, nullable: false });
      c.string('messageId', { length: 255, nullable: false });
      c.string('chatId', { length: 255, nullable: false });
      c.string('rootMessageId', { length: 255, nullable: false });
      c.string('senderId', { length: 255, nullable: true });
      c.string('senderName', { length: 255, nullable: true });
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
      c.string('subjectType', { length: 32, nullable: true });
      c.string('subjectId', { length: 64, nullable: true });
      c.string('resultId', { length: 64, nullable: true });
      c.json('refusedFiles', { nullable: true });
      c.datetimeTz('createdAt', { nullable: false });
      c.unique(['platform', 'connectionId', 'messageId']);
      c.index(['platform', 'connectionId', 'state', 'nextAttemptAt']);
      c.index(['platform', 'connectionId', 'chatId', 'state']);
      c.index(['subjectType', 'subjectId']);
      c.index('resultId');
    });
    await builder.createCollection('messagingOutbound', (c) => {
      c.string('id', { length: 36, nullable: false }).primary();
      c.string('platform', { length: 32, nullable: false });
      c.string('connectionId', { length: 64, nullable: false });
      c.string('key', { length: 255, nullable: false });
      c.string('subjectType', { length: 32, nullable: true });
      c.string('subjectId', { length: 64, nullable: true });
      c.string('resultId', { length: 64, nullable: true });
      c.string('kind', { length: 16, nullable: false });
      c.string('chatId', { length: 255, nullable: false });
      c.string('targetMessageId', { length: 255, nullable: false });
      c.text('content', { nullable: false });
      c.json('payload', { nullable: true });
      c.string('state', { length: 16, nullable: false });
      c.integer('attempts', { nullable: false, defaultValue: 0 });
      c.datetimeTz('nextAttemptAt', { nullable: true });
      c.datetimeTz('claimedUntil', { nullable: true });
      c.string('lastError', { length: 64, nullable: true });
      c.string('sentMessageId', { length: 255, nullable: true });
      c.datetimeTz('createdAt', { nullable: false });
      c.datetimeTz('sentAt', { nullable: true });
      c.unique(['key']);
      c.index(['platform', 'connectionId', 'state', 'nextAttemptAt']);
      c.index(['platform', 'connectionId', 'sentMessageId']);
      c.index(['subjectType', 'subjectId']);
    });
    await builder.createCollection('messagingSenders', (c) => {
      c.string('id', { length: 36, nullable: false }).primary();
      c.string('platform', { length: 32, nullable: false });
      c.string('connectionId', { length: 64, nullable: false });
      c.string('senderId', { length: 255, nullable: false });
      c.string('name', { length: 255, nullable: true });
      c.datetimeTz('updatedAt', { nullable: false });
      c.unique(['platform', 'connectionId', 'senderId']);
    });
  },
  async down({ builder }) {
    await builder.dropCollection('messagingSenders');
    await builder.dropCollection('messagingOutbound');
    await builder.dropCollection('messagingInbound');
    await builder.dropCollection('messagingThreads');
    await builder.dropCollection('messagingChats');
  },
});

export default migration;
