import { defineMigration } from '@nocobase/db';

// A second group channel needs what Feishu's tables already hold, so they become the IM channels' tables, each row saying
// whose it is, and what Feishu held moves along. What is particular to a channel stays with its connection: Slack gets a
// table of its own for that. The framework cannot rename these atomically, so each is created anew and copied.

type Row = Record<string, unknown>;

export default defineMigration({
  name: '202611060010_generalize_support_im',
  async up({ builder, query }) {
    await builder.createCollection('supportImGroups', (c) => {
      c.string('id', { length: 36, nullable: false }).primary();
      c.string('provider', { length: 16, nullable: false });
      c.string('chatId', { length: 255, nullable: false });
      c.string('name', { length: 255, nullable: true });
      c.boolean('external', { nullable: false, defaultValue: false });
      c.string('companyId', { length: 36, nullable: true });
      c.string('contactId', { length: 36, nullable: true });
      c.string('locale', { length: 16, nullable: false });
      c.datetimeTz('createdAt', { nullable: false });
      c.datetimeTz('updatedAt', { nullable: false });
      c.unique(['provider', 'chatId']);
      c.index('companyId');
    });
    await builder.createCollection('supportImThreads', (c) => {
      c.string('id', { length: 36, nullable: false }).primary();
      c.string('provider', { length: 16, nullable: false });
      c.string('ticketId', { length: 36, nullable: false });
      c.string('chatId', { length: 255, nullable: false });
      c.string('rootMessageId', { length: 255, nullable: false });
      c.datetimeTz('createdAt', { nullable: false });
      c.unique(['provider', 'rootMessageId']);
      c.index('ticketId');
    });
    await builder.createCollection('supportImMessages', (c) => {
      c.string('id', { length: 36, nullable: false }).primary();
      c.string('provider', { length: 16, nullable: false });
      c.string('messageId', { length: 255, nullable: false });
      c.string('chatId', { length: 255, nullable: false });
      c.string('rootMessageId', { length: 255, nullable: false });
      c.string('senderId', { length: 255, nullable: true });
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
      c.unique(['provider', 'messageId']);
      c.index(['provider', 'state', 'nextAttemptAt']);
      c.index(['provider', 'chatId', 'state']);
    });
    await builder.createCollection('supportImDeliveries', (c) => {
      c.string('id', { length: 36, nullable: false }).primary();
      c.string('provider', { length: 16, nullable: false });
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
      c.index(['provider', 'state', 'nextAttemptAt']);
      c.index('ticketId');
    });
    await builder.createCollection('supportSlackApps', (c) => {
      c.string('id', { length: 36, nullable: false }).primary();
      c.text('botToken', { nullable: false });
      c.text('appToken', { nullable: false });
      c.boolean('enabled', { nullable: false, defaultValue: false });
      c.string('botUserId', { length: 255, nullable: true });
      c.string('botName', { length: 255, nullable: true });
      c.string('teamId', { length: 255, nullable: true });
      c.string('teamName', { length: 255, nullable: true });
      c.string('serviceUserId', { length: 255, nullable: false });
      c.datetimeTz('createdAt', { nullable: false });
      c.datetimeTz('updatedAt', { nullable: false });
    });

    const copy = async (
      from: string,
      to: string,
      shape: (row: Row) => Row = (row) => row,
    ) => {
      const rows = await query.selectFrom(from).selectAll().execute();
      for (const row of rows)
        await query
          .insertInto(to)
          .values({ ...shape(row), provider: 'feishu' })
          .execute();
    };
    await copy('supportFeishuGroups', 'supportImGroups');
    await copy('supportFeishuThreads', 'supportImThreads');
    await copy('supportFeishuDeliveries', 'supportImDeliveries');
    await copy(
      'supportFeishuMessages',
      'supportImMessages',
      ({ senderOpenId, ...row }) => ({ ...row, senderId: senderOpenId }),
    );

    await builder.dropCollection('supportFeishuDeliveries');
    await builder.dropCollection('supportFeishuMessages');
    await builder.dropCollection('supportFeishuThreads');
    await builder.dropCollection('supportFeishuGroups');
  },
  async down({ builder, query }) {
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

    // Only Feishu's rows have somewhere to go back to.
    const copy = async (
      from: string,
      to: string,
      shape: (row: Row) => Row = (row) => row,
    ) => {
      const rows = await query
        .selectFrom(from)
        .selectAll()
        .where('provider', '=', 'feishu')
        .execute();
      for (const { provider: _provider, ...row } of rows)
        await query.insertInto(to).values(shape(row)).execute();
    };
    await copy('supportImGroups', 'supportFeishuGroups');
    await copy('supportImThreads', 'supportFeishuThreads');
    await copy('supportImDeliveries', 'supportFeishuDeliveries');
    await copy(
      'supportImMessages',
      'supportFeishuMessages',
      ({ senderId, ...row }) => ({ ...row, senderOpenId: senderId }),
    );

    await builder.dropCollection('supportSlackApps');
    await builder.dropCollection('supportImDeliveries');
    await builder.dropCollection('supportImMessages');
    await builder.dropCollection('supportImThreads');
    await builder.dropCollection('supportImGroups');
  },
});
