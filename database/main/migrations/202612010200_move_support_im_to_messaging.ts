import { randomUUID } from 'node:crypto';

import { defineMigration } from '@nocobase/db';

// The six IM channels move onto `@nocobase/app-plugin-messaging`: what the `supportIm*` tables held is copied into the
// plugin's tables and the old tables go. Requires `202612010100_messaging_create_tables` from that plugin, which sorts
// before this one. Chats are bound to a company (`subjectType` `company`), threads, messages and deliveries to a ticket;
// every row belongs to the channel's own settings row, `default`. A chat's default contact is support's, not the
// plugin's: it moves to `supportImChatContacts`, keyed by the chat's id. The names senders were stored with become
// `messagingSenders`. `supportImPeople` stays support's own table.
//
// Message states take the plugin's names: `processed` is `handled` (or `ignored` where nothing was said, `EMPTY`), and
// `rejected` is `ignored`. The demo records that tracked a group track its chat under the new collection name.

const CONNECTION = 'default';
const PLATFORMS = ['feishu', 'slack', 'whatsapp', 'discord', 'teams', 'wechat'];

const str = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : typeof value === 'number'
      ? String(value)
      : '';

const time = (value: unknown): number =>
  value instanceof Date ? value.getTime() : new Date(str(value)).getTime();

export default defineMigration({
  name: '202612010200_move_support_im_to_messaging',
  async up({ builder, query }) {
    await builder.createCollection('supportImChatContacts', (c) => {
      // The chat's `messagingChats` id.
      c.string('id', { length: 36, nullable: false }).primary();
      c.string('contactId', { length: 36, nullable: false });
      c.datetimeTz('updatedAt', { nullable: false });
      c.index('contactId');
    });

    for (const group of await query
      .selectFrom('supportImGroups')
      .selectAll()
      .execute()) {
      await query
        .insertInto('messagingChats')
        .values({
          id: group.id,
          platform: group.provider,
          connectionId: CONNECTION,
          chatId: group.chatId,
          name: group.name,
          external: group.external,
          subjectType: group.companyId ? 'company' : null,
          subjectId: group.companyId ?? null,
          locale: group.locale,
          createdAt: group.createdAt,
          updatedAt: group.updatedAt,
        })
        .execute();
      if (group.contactId)
        await query
          .insertInto('supportImChatContacts')
          .values({
            id: group.id,
            contactId: group.contactId,
            updatedAt: group.updatedAt,
          })
          .execute();
    }

    for (const thread of await query
      .selectFrom('supportImThreads')
      .selectAll()
      .execute())
      await query
        .insertInto('messagingThreads')
        .values({
          id: thread.id,
          platform: thread.provider,
          connectionId: CONNECTION,
          chatId: thread.chatId,
          rootMessageId: thread.rootMessageId,
          subjectType: 'ticket',
          subjectId: thread.ticketId,
          createdAt: thread.createdAt,
        })
        .execute();

    const names = new Map<string, { name: string; at: number }>();
    const named = (provider: unknown, senderId: unknown, name: unknown, at: unknown) => {
      if (!str(senderId) || !str(name)) return;
      const key = `${str(provider)}\n${str(senderId)}`;
      const known = names.get(key);
      if (!known || time(at) > known.at)
        names.set(key, { name: str(name), at: time(at) });
    };
    for (const message of await query
      .selectFrom('supportImMessages')
      .selectAll()
      .execute()) {
      const state =
        message.state === 'processed'
          ? message.reason === 'EMPTY'
            ? 'ignored'
            : 'handled'
          : message.state === 'rejected'
            ? 'ignored'
            : message.state;
      await query
        .insertInto('messagingInbound')
        .values({
          id: message.id,
          platform: message.provider,
          connectionId: CONNECTION,
          messageId: message.messageId,
          chatId: message.chatId,
          rootMessageId: message.rootMessageId,
          senderId: message.senderId,
          senderName: message.senderName ?? null,
          fromOwnTenant: message.fromOwnTenant,
          mentionsBot: message.mentionsBot,
          messageType: message.messageType,
          content: message.content,
          mentions: message.mentions ?? null,
          state,
          reason: message.reason ?? null,
          attempts: message.attempts,
          nextAttemptAt: message.nextAttemptAt ?? null,
          claimedUntil: message.claimedUntil ?? null,
          subjectType: message.ticketId ? 'ticket' : null,
          subjectId: message.ticketId ?? null,
          resultId: message.entryId ?? null,
          refusedFiles: message.refusedFiles ?? null,
          createdAt: message.createdAt,
        })
        .execute();
      named(
        message.provider,
        message.senderId,
        message.senderName,
        message.createdAt,
      );
    }

    for (const delivery of await query
      .selectFrom('supportImDeliveries')
      .selectAll()
      .execute())
      await query
        .insertInto('messagingOutbound')
        .values({
          id: delivery.id,
          platform: delivery.provider,
          connectionId: CONNECTION,
          key: delivery.id,
          subjectType: delivery.ticketId ? 'ticket' : null,
          subjectId: delivery.ticketId ?? null,
          resultId: delivery.entryId ?? null,
          kind: delivery.kind,
          chatId: delivery.chatId,
          targetMessageId: delivery.targetMessageId,
          content: delivery.content,
          payload: delivery.payload ?? null,
          state: delivery.state,
          attempts: delivery.attempts,
          nextAttemptAt: delivery.nextAttemptAt ?? null,
          claimedUntil: delivery.claimedUntil ?? null,
          lastError: delivery.lastError ?? null,
          sentMessageId: delivery.sentMessageId ?? null,
          createdAt: delivery.createdAt,
          sentAt: delivery.sentAt ?? null,
        })
        .execute();

    // A name a message was stored with is the latest the channel gave; a person matched by hand keeps theirs otherwise.
    for (const person of await query
      .selectFrom('supportImPeople')
      .selectAll()
      .execute()) {
      const key = `${str(person.provider)}\n${str(person.senderId)}`;
      if (!names.has(key) && str(person.name))
        names.set(key, { name: str(person.name), at: time(person.createdAt) });
    }
    for (const [key, { name, at }] of names) {
      const [platform, senderId] = key.split('\n');
      await query
        .insertInto('messagingSenders')
        .values({
          id: randomUUID(),
          platform,
          connectionId: CONNECTION,
          senderId,
          name,
          updatedAt: Number.isNaN(at) ? new Date() : new Date(at),
        })
        .execute();
    }

    await query
      .updateTable('supportDemoRecords')
      .set({ collection: 'messagingChats' })
      .where('collection', '=', 'supportImGroups')
      .execute();

    await builder.dropCollection('supportImDeliveries');
    await builder.dropCollection('supportImMessages');
    await builder.dropCollection('supportImThreads');
    await builder.dropCollection('supportImGroups');
  },

  async down({ builder, query }) {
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
      c.string('senderName', { length: 255, nullable: true });
      c.json('refusedFiles', { nullable: true });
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
      c.json('payload', { nullable: true });
      c.index(['provider', 'state', 'nextAttemptAt']);
      c.index('ticketId');
    });

    const ours = (table: string) =>
      query
        .selectFrom(table)
        .selectAll()
        .where('connectionId', '=', CONNECTION)
        .where('platform', 'in', PLATFORMS);

    const contacts = new Map(
      (
        await query.selectFrom('supportImChatContacts').selectAll().execute()
      ).map((row) => [str(row.id), row.contactId]),
    );
    for (const chat of await ours('messagingChats').execute())
      await query
        .insertInto('supportImGroups')
        .values({
          id: chat.id,
          provider: chat.platform,
          chatId: chat.chatId,
          name: chat.name,
          external: chat.external,
          companyId: chat.subjectType === 'company' ? chat.subjectId : null,
          contactId: contacts.get(str(chat.id)) ?? null,
          locale: chat.locale,
          createdAt: chat.createdAt,
          updatedAt: chat.updatedAt,
        })
        .execute();
    for (const thread of await ours('messagingThreads')
      .where('subjectType', '=', 'ticket')
      .execute())
      await query
        .insertInto('supportImThreads')
        .values({
          id: thread.id,
          provider: thread.platform,
          ticketId: thread.subjectId,
          chatId: thread.chatId,
          rootMessageId: thread.rootMessageId,
          createdAt: thread.createdAt,
        })
        .execute();
    for (const message of await ours('messagingInbound').execute())
      await query
        .insertInto('supportImMessages')
        .values({
          id: message.id,
          provider: message.platform,
          messageId: message.messageId,
          chatId: message.chatId,
          rootMessageId: message.rootMessageId,
          senderId: message.senderId,
          senderName: message.senderName ?? null,
          fromOwnTenant: message.fromOwnTenant,
          mentionsBot: message.mentionsBot,
          messageType: message.messageType,
          content: message.content,
          mentions: message.mentions ?? null,
          state:
            message.state === 'handled'
              ? 'processed'
              : message.state === 'ignored'
                ? message.reason === 'EMPTY'
                  ? 'processed'
                  : 'rejected'
                : message.state,
          reason: message.reason ?? null,
          attempts: message.attempts,
          nextAttemptAt: message.nextAttemptAt ?? null,
          claimedUntil: message.claimedUntil ?? null,
          ticketId: message.subjectType === 'ticket' ? message.subjectId : null,
          entryId: message.resultId ?? null,
          refusedFiles: message.refusedFiles ?? null,
          createdAt: message.createdAt,
        })
        .execute();
    for (const delivery of await ours('messagingOutbound').execute())
      await query
        .insertInto('supportImDeliveries')
        .values({
          id: delivery.id,
          provider: delivery.platform,
          ticketId:
            delivery.subjectType === 'ticket' ? delivery.subjectId : null,
          entryId: delivery.resultId ?? null,
          kind: delivery.kind,
          chatId: delivery.chatId,
          targetMessageId: delivery.targetMessageId,
          content: delivery.content,
          payload: delivery.payload ?? null,
          state: delivery.state,
          attempts: delivery.attempts,
          nextAttemptAt: delivery.nextAttemptAt ?? null,
          claimedUntil: delivery.claimedUntil ?? null,
          lastError: delivery.lastError ?? null,
          sentMessageId: delivery.sentMessageId ?? null,
          createdAt: delivery.createdAt,
          sentAt: delivery.sentAt ?? null,
        })
        .execute();

    await query
      .updateTable('supportDemoRecords')
      .set({ collection: 'supportImGroups' })
      .where('collection', '=', 'messagingChats')
      .execute();

    // The plugin's tables are left as they were before this migration copied into them.
    for (const table of [
      'messagingSenders',
      'messagingOutbound',
      'messagingInbound',
      'messagingThreads',
      'messagingChats',
    ])
      await query
        .deleteFrom(table)
        .where('connectionId', '=', CONNECTION)
        .where('platform', 'in', PLATFORMS)
        .execute();
    await builder.dropCollection('supportImChatContacts');
  },
});
