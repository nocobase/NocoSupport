import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

// Support's Discord bot moves from `supportDiscordApps` into a row of `connections`, and its chats from the connection
// `default` to that row's id; the token waits, still sealed as it was, for the provider to reseal it at start. And back.

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-discord-connections-test',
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
  {
    packageName: '@nocobase/app-plugin-connections',
    directory: path.resolve(
      import.meta.dirname,
      '../../packages/app-plugin-connections/database/migrations',
    ),
  },
];

const at = new Date('2026-11-20T08:00:00.000Z');
const chat = (id: string, platform: string) => ({
  id,
  platform,
  connectionId: 'default',
  chatId: `${platform}-chat`,
  name: null,
  external: true,
  subjectType: null,
  subjectId: null,
  locale: 'zh-CN',
  createdAt: at,
  updatedAt: at,
});

describeMigration('202612010300_move_support_discord_to_connections', {
  sources,
  before: async ({ connection }) => {
    const { query } = connection;
    await query
      .insertInto('supportDiscordApps')
      .values({
        id: 'default',
        botToken: 'sealed-token',
        enabled: true,
        applicationId: '100000000000000002',
        botUserId: '100000000000000001',
        botName: 'Support bot',
        staffRoleIds: JSON.stringify(['100000000000000005']),
        serviceUserId: 'service-user',
        createdAt: at,
        updatedAt: at,
      })
      .execute();
    await query
      .insertInto('messagingChats')
      .values([chat('chat-discord', 'discord'), chat('chat-slack', 'slack')])
      .execute();
    await query
      .insertInto('messagingThreads')
      .values({
        id: 'thread-discord',
        platform: 'discord',
        connectionId: 'default',
        chatId: 'discord-chat',
        rootMessageId: 'root-1',
        subjectType: 'ticket',
        subjectId: 'ticket-1',
        createdAt: at,
      })
      .execute();
    await query
      .insertInto('supportDemoRecords')
      .values({
        id: 'demo-1',
        collection: 'supportDiscordApps',
        recordId: 'default',
        createdAt: at,
      })
      .execute();
  },
  up: async ({ connection }) => {
    const { query } = connection;
    await expect(
      query.selectFrom('supportDiscordApps').select('id').execute(),
    ).rejects.toThrow();
    const support = await query
      .selectFrom('supportDiscordConnections')
      .selectAll()
      .executeTakeFirstOrThrow();
    expect(support).toMatchObject({
      serviceUserId: 'service-user',
      legacyBotToken: 'sealed-token',
    });
    const id = String(support.id);
    expect(id).toMatch(/^[0-9a-f-]{36}$/u);
    const saved = await query
      .selectFrom('connections')
      .selectAll()
      .executeTakeFirstOrThrow();
    expect(saved).toMatchObject({
      id,
      platform: 'discord',
      name: 'Support bot',
      secrets: null,
      state: 'ok',
    });
    expect(Boolean(saved.enabled)).toBe(true);
    const json = (value: unknown) =>
      typeof value === 'string' ? (JSON.parse(value) as unknown) : value;
    expect(json(saved.settings)).toEqual({
      staffRoleIds: ['100000000000000005'],
    });
    expect(json(saved.identity)).toEqual({
      userId: '100000000000000001',
      name: 'Support bot',
      applicationId: '100000000000000002',
      readsMessages: true,
    });
    await expect(
      query
        .selectFrom('messagingChats')
        .select(['id', 'connectionId'])
        .orderBy('id')
        .execute(),
    ).resolves.toEqual([
      { id: 'chat-discord', connectionId: id },
      { id: 'chat-slack', connectionId: 'default' },
    ]);
    await expect(
      query.selectFrom('messagingThreads').select('connectionId').execute(),
    ).resolves.toEqual([{ connectionId: id }]);
    await expect(
      query
        .selectFrom('supportDemoRecords')
        .select(['collection', 'recordId'])
        .execute(),
    ).resolves.toEqual([{ collection: 'connections', recordId: id }]);
  },
  down: async ({ connection }) => {
    const { query } = connection;
    await expect(
      query.selectFrom('supportDiscordConnections').select('id').execute(),
    ).rejects.toThrow();
    await expect(
      query.selectFrom('connections').select('id').execute(),
    ).resolves.toEqual([]);
    const app = await query
      .selectFrom('supportDiscordApps')
      .selectAll()
      .executeTakeFirstOrThrow();
    expect(app).toMatchObject({
      id: 'default',
      botToken: 'sealed-token',
      applicationId: '100000000000000002',
      botUserId: '100000000000000001',
      botName: 'Support bot',
      serviceUserId: 'service-user',
    });
    await expect(
      query
        .selectFrom('messagingChats')
        .select(['id', 'connectionId'])
        .orderBy('id')
        .execute(),
    ).resolves.toEqual([
      { id: 'chat-discord', connectionId: 'default' },
      { id: 'chat-slack', connectionId: 'default' },
    ]);
    await expect(
      query
        .selectFrom('supportDemoRecords')
        .select(['collection', 'recordId'])
        .execute(),
    ).resolves.toEqual([
      { collection: 'supportDiscordApps', recordId: 'default' },
    ]);
  },
});
