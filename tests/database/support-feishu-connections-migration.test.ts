import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

// Support's Feishu app moves from `supportFeishuApps` into a row of `connections`, and its chats from the connection
// `default` to that row's id; the secret waits, still sealed as it was, for the provider to reseal it at start. A
// disconnected app becomes no connection and keeps its service account. And back.

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-feishu-connections-test',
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
const json = (value: unknown) =>
  typeof value === 'string' ? (JSON.parse(value) as unknown) : value;

describeMigration('202612010400_move_support_feishu_to_connections', {
  sources,
  before: async ({ connection }) => {
    const { query } = connection;
    await query
      .insertInto('supportFeishuApps')
      .values({
        id: 'default',
        appId: 'cli_app',
        appSecret: 'sealed-secret',
        domain: 'lark',
        enabled: true,
        botOpenId: 'ou_bot',
        botName: 'Support bot',
        serviceUserId: 'service-user',
        createdAt: at,
        updatedAt: at,
      })
      .execute();
    await query
      .insertInto('messagingChats')
      .values([chat('chat-feishu', 'feishu'), chat('chat-slack', 'slack')])
      .execute();
    await query
      .insertInto('messagingThreads')
      .values({
        id: 'thread-feishu',
        platform: 'feishu',
        connectionId: 'default',
        chatId: 'feishu-chat',
        rootMessageId: 'om_root',
        subjectType: 'ticket',
        subjectId: 'ticket-1',
        createdAt: at,
      })
      .execute();
    await query
      .insertInto('supportDemoRecords')
      .values({
        id: 'demo-1',
        collection: 'supportFeishuApps',
        recordId: 'default',
        createdAt: at,
      })
      .execute();
  },
  up: async ({ connection }) => {
    const { query } = connection;
    await expect(
      query.selectFrom('supportFeishuApps').select('id').execute(),
    ).rejects.toThrow();
    const support = await query
      .selectFrom('supportFeishuConnections')
      .selectAll()
      .executeTakeFirstOrThrow();
    expect(support).toMatchObject({
      serviceUserId: 'service-user',
      legacyAppSecret: 'sealed-secret',
    });
    const id = String(support.id);
    expect(id).toMatch(/^[0-9a-f-]{36}$/u);
    const saved = await query
      .selectFrom('connections')
      .selectAll()
      .executeTakeFirstOrThrow();
    expect(saved).toMatchObject({
      id,
      platform: 'feishu',
      name: 'Support bot',
      secrets: null,
      state: 'ok',
    });
    expect(Boolean(saved.enabled)).toBe(true);
    expect(json(saved.settings)).toEqual({ appId: 'cli_app', domain: 'lark' });
    expect(json(saved.identity)).toEqual({
      userId: 'ou_bot',
      name: 'Support bot',
    });
    await expect(
      query
        .selectFrom('messagingChats')
        .select(['id', 'connectionId'])
        .orderBy('id')
        .execute(),
    ).resolves.toEqual([
      { id: 'chat-feishu', connectionId: id },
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
      query.selectFrom('supportFeishuConnections').select('id').execute(),
    ).rejects.toThrow();
    await expect(
      query.selectFrom('connections').select('id').execute(),
    ).resolves.toEqual([]);
    const app = await query
      .selectFrom('supportFeishuApps')
      .selectAll()
      .executeTakeFirstOrThrow();
    expect(app).toMatchObject({
      id: 'default',
      appId: 'cli_app',
      appSecret: 'sealed-secret',
      domain: 'lark',
      botOpenId: 'ou_bot',
      botName: 'Support bot',
      serviceUserId: 'service-user',
    });
    expect(Boolean(app.enabled)).toBe(true);
    await expect(
      query
        .selectFrom('messagingChats')
        .select(['id', 'connectionId'])
        .orderBy('id')
        .execute(),
    ).resolves.toEqual([
      { id: 'chat-feishu', connectionId: 'default' },
      { id: 'chat-slack', connectionId: 'default' },
    ]);
    await expect(
      query
        .selectFrom('supportDemoRecords')
        .select(['collection', 'recordId'])
        .execute(),
    ).resolves.toEqual([
      { collection: 'supportFeishuApps', recordId: 'default' },
    ]);
  },
});

describeMigration('202612010400_move_support_feishu_to_connections', {
  sources,
  before: async ({ connection }) => {
    // Disconnected by hand: only the service account is left.
    await connection.query
      .insertInto('supportFeishuApps')
      .values({
        id: 'default',
        appId: '',
        appSecret: '',
        domain: 'feishu',
        enabled: false,
        botOpenId: null,
        botName: null,
        serviceUserId: 'service-user',
        createdAt: at,
        updatedAt: at,
      })
      .execute();
  },
  up: async ({ connection }) => {
    const { query } = connection;
    await expect(
      query.selectFrom('connections').select('id').execute(),
    ).resolves.toEqual([]);
    await expect(
      query
        .selectFrom('supportFeishuConnections')
        .select(['serviceUserId', 'legacyAppSecret'])
        .execute(),
    ).resolves.toEqual([
      { serviceUserId: 'service-user', legacyAppSecret: null },
    ]);
  },
  down: async ({ connection }) => {
    await expect(
      connection.query
        .selectFrom('supportFeishuApps')
        .select(['appId', 'appSecret', 'serviceUserId'])
        .execute(),
    ).resolves.toEqual([
      { appId: '', appSecret: '', serviceUserId: 'service-user' },
    ]);
  },
});
