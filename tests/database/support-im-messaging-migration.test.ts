import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

// The IM channels' rows move into the messaging plugin's tables, whose migration sorts before this one, and back.

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-im-messaging-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
  {
    packageName: '@nocobase/app-plugin-messaging',
    directory: path.resolve(
      import.meta.dirname,
      '../../packages/app-plugin-messaging/database/migrations',
    ),
  },
];

const at = new Date('2026-11-20T08:00:00.000Z');

describeMigration('202612010200_move_support_im_to_messaging', {
  sources,
  before: async ({ connection }) => {
    const { query } = connection;
    await query
      .insertInto('supportImGroups')
      .values([
        {
          id: 'group-1',
          provider: 'slack',
          chatId: 'C1',
          name: '#acme',
          external: true,
          companyId: 'company-1',
          contactId: 'contact-1',
          locale: 'zh-CN',
          createdAt: at,
          updatedAt: at,
        },
        {
          id: 'group-2',
          provider: 'feishu',
          chatId: 'oc_2',
          name: null,
          external: false,
          companyId: null,
          contactId: null,
          locale: 'zh-CN',
          createdAt: at,
          updatedAt: at,
        },
      ])
      .execute();
    await query
      .insertInto('supportImThreads')
      .values({
        id: 'thread-1',
        provider: 'slack',
        ticketId: 'ticket-1',
        chatId: 'C1',
        rootMessageId: 'C1:1',
        createdAt: at,
      })
      .execute();
    const message = {
      provider: 'slack',
      chatId: 'C1',
      rootMessageId: 'C1:1',
      senderId: 'U1',
      fromOwnTenant: false,
      mentionsBot: true,
      messageType: 'message',
      content: '{"text":"Help"}',
      mentions: null,
      attempts: 0,
      nextAttemptAt: null,
      claimedUntil: null,
      createdAt: at,
    };
    await query
      .insertInto('supportImMessages')
      .values([
        {
          ...message,
          id: 'message-1',
          messageId: 'C1:1',
          state: 'processed',
          reason: null,
          ticketId: 'ticket-1',
          entryId: null,
          senderName: 'Ada',
          refusedFiles: JSON.stringify([{ name: 'a.exe', reason: 'BLOCKED' }]),
        },
        {
          ...message,
          id: 'message-2',
          messageId: 'C1:2',
          state: 'processed',
          reason: 'EMPTY',
          ticketId: null,
          entryId: null,
        },
        {
          ...message,
          id: 'message-3',
          messageId: 'C1:3',
          state: 'rejected',
          reason: 'TICKET_FINISHED',
          ticketId: null,
          entryId: null,
        },
        {
          ...message,
          id: 'message-4',
          provider: 'feishu',
          chatId: 'oc_2',
          messageId: 'om_4',
          rootMessageId: 'om_4',
          senderId: 'ou_4',
          state: 'waiting',
          reason: 'GROUP_NOT_BOUND',
          ticketId: null,
          entryId: null,
        },
      ])
      .execute();
    await query
      .insertInto('supportImDeliveries')
      .values({
        id: 'delivery-1',
        provider: 'slack',
        ticketId: 'ticket-1',
        entryId: 'entry-1',
        kind: 'reply',
        chatId: 'C1',
        targetMessageId: 'C1:1',
        content: 'Thanks',
        payload: JSON.stringify({ fileIds: ['file-1'] }),
        state: 'failed',
        attempts: 5,
        nextAttemptAt: null,
        claimedUntil: null,
        lastError: 'UNREACHABLE',
        sentMessageId: null,
        createdAt: at,
        sentAt: null,
      })
      .execute();
    await query
      .insertInto('supportImPeople')
      .values({
        id: 'person-1',
        provider: 'feishu',
        senderId: 'ou_9',
        contactId: 'contact-9',
        name: 'Grace',
        createdAt: at,
      })
      .execute();
    await query
      .insertInto('supportDemoRecords')
      .values({
        id: 'demo-1',
        collection: 'supportImGroups',
        recordId: 'group-1',
        createdAt: at,
      })
      .execute();
  },
  up: async ({ connection }) => {
    const { query } = connection;
    await expect(
      query.selectFrom('supportImGroups').select('id').execute(),
    ).rejects.toThrow();
    const chats = await query
      .selectFrom('messagingChats')
      .select([
        'id',
        'platform',
        'connectionId',
        'chatId',
        'subjectType',
        'subjectId',
      ])
      .orderBy('id')
      .execute();
    expect(chats).toEqual([
      {
        id: 'group-1',
        platform: 'slack',
        connectionId: 'default',
        chatId: 'C1',
        subjectType: 'company',
        subjectId: 'company-1',
      },
      {
        id: 'group-2',
        platform: 'feishu',
        connectionId: 'default',
        chatId: 'oc_2',
        subjectType: null,
        subjectId: null,
      },
    ]);
    await expect(
      query
        .selectFrom('supportImChatContacts')
        .select(['id', 'contactId'])
        .execute(),
    ).resolves.toEqual([{ id: 'group-1', contactId: 'contact-1' }]);
    await expect(
      query
        .selectFrom('messagingThreads')
        .select(['rootMessageId', 'subjectType', 'subjectId'])
        .execute(),
    ).resolves.toEqual([
      { rootMessageId: 'C1:1', subjectType: 'ticket', subjectId: 'ticket-1' },
    ]);
    const inbound = await query
      .selectFrom('messagingInbound')
      .select(['id', 'state', 'reason', 'subjectId', 'senderName'])
      .orderBy('id')
      .execute();
    expect(inbound).toEqual([
      {
        id: 'message-1',
        state: 'handled',
        reason: null,
        subjectId: 'ticket-1',
        senderName: 'Ada',
      },
      {
        id: 'message-2',
        state: 'ignored',
        reason: 'EMPTY',
        subjectId: null,
        senderName: null,
      },
      {
        id: 'message-3',
        state: 'ignored',
        reason: 'TICKET_FINISHED',
        subjectId: null,
        senderName: null,
      },
      {
        id: 'message-4',
        state: 'waiting',
        reason: 'GROUP_NOT_BOUND',
        subjectId: null,
        senderName: null,
      },
    ]);
    const outbound = await query
      .selectFrom('messagingOutbound')
      .selectAll()
      .executeTakeFirstOrThrow();
    expect(outbound).toMatchObject({
      id: 'delivery-1',
      key: 'delivery-1',
      platform: 'slack',
      subjectType: 'ticket',
      subjectId: 'ticket-1',
      resultId: 'entry-1',
      state: 'failed',
      lastError: 'UNREACHABLE',
    });
    const payload: unknown =
      typeof outbound.payload === 'string'
        ? JSON.parse(outbound.payload)
        : outbound.payload;
    expect(payload).toEqual({ fileIds: ['file-1'] });
    await expect(
      query
        .selectFrom('messagingSenders')
        .select(['platform', 'senderId', 'name'])
        // Not by the id: PostgreSQL's collation puts `ou_9` before `U1`, SQLite's after.
        .orderBy('platform', 'desc')
        .execute(),
    ).resolves.toEqual([
      { platform: 'slack', senderId: 'U1', name: 'Ada' },
      { platform: 'feishu', senderId: 'ou_9', name: 'Grace' },
    ]);
    await expect(
      query.selectFrom('supportDemoRecords').select('collection').execute(),
    ).resolves.toEqual([{ collection: 'messagingChats' }]);
  },
  down: async ({ connection }) => {
    const { query } = connection;
    await expect(
      query.selectFrom('supportImChatContacts').select('id').execute(),
    ).rejects.toThrow();
    await expect(
      query.selectFrom('messagingChats').select('id').execute(),
    ).resolves.toEqual([]);
    await expect(
      query
        .selectFrom('supportImGroups')
        .select(['id', 'companyId', 'contactId'])
        .orderBy('id')
        .execute(),
    ).resolves.toEqual([
      { id: 'group-1', companyId: 'company-1', contactId: 'contact-1' },
      { id: 'group-2', companyId: null, contactId: null },
    ]);
    await expect(
      query
        .selectFrom('supportImMessages')
        .select(['id', 'state', 'ticketId'])
        .orderBy('id')
        .execute(),
    ).resolves.toEqual([
      { id: 'message-1', state: 'processed', ticketId: 'ticket-1' },
      { id: 'message-2', state: 'processed', ticketId: null },
      { id: 'message-3', state: 'rejected', ticketId: null },
      { id: 'message-4', state: 'waiting', ticketId: null },
    ]);
    await expect(
      query
        .selectFrom('supportImDeliveries')
        .select(['id', 'ticketId', 'entryId'])
        .execute(),
    ).resolves.toEqual([
      { id: 'delivery-1', ticketId: 'ticket-1', entryId: 'entry-1' },
    ]);
    await expect(
      query.selectFrom('supportImThreads').select('ticketId').execute(),
    ).resolves.toEqual([{ ticketId: 'ticket-1' }]);
    await expect(
      query.selectFrom('supportDemoRecords').select('collection').execute(),
    ).resolves.toEqual([{ collection: 'supportImGroups' }]);
  },
});
