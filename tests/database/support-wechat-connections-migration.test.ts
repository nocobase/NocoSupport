import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

// Support's WeCom app moves from `supportWechatApps` into a row of `connections`, its cursors into the plugin's
// `wechatCursors`, and its chats from the connection `default` to that row's id; the secrets wait, still sealed as they
// were, for the provider to reseal them at start. And back.

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-wechat-connections-test',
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
  {
    packageName: '@nocobase/app-plugin-wechat',
    directory: path.resolve(
      import.meta.dirname,
      '../../packages/app-plugin-wechat/database/migrations',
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
  external: false,
  subjectType: null,
  subjectId: null,
  locale: 'zh-CN',
  createdAt: at,
  updatedAt: at,
});

describeMigration('202612010700_move_support_wechat_to_connections', {
  sources,
  before: async ({ connection }) => {
    const { query } = connection;
    await query
      .insertInto('supportWechatApps')
      .values({
        id: 'default',
        corpId: 'wwcorp',
        appSecret: 'sealed-secret',
        callbackToken: 'sealed-token',
        encodingAesKey: 'sealed-key',
        enabled: true,
        locale: 'en-US',
        lastCallbackAt: at,
        serviceUserId: 'service-user',
        createdAt: at,
        updatedAt: at,
      })
      .execute();
    await query
      .insertInto('supportWechatCursors')
      .values({ openKfId: 'wkACCOUNT', cursor: 'cursor-7', updatedAt: at })
      .execute();
    await query
      .insertInto('messagingChats')
      .values([chat('chat-wechat', 'wechat'), chat('chat-slack', 'slack')])
      .execute();
    await query
      .insertInto('messagingThreads')
      .values({
        id: 'thread-wechat',
        platform: 'wechat',
        connectionId: 'default',
        chatId: 'wechat-chat',
        rootMessageId: 'root-1',
        subjectType: 'ticket',
        subjectId: 'ticket-1',
        createdAt: at,
      })
      .execute();
  },
  up: async ({ connection }) => {
    const { query } = connection;
    for (const table of ['supportWechatApps', 'supportWechatCursors'])
      await expect(
        query.selectFrom(table).select('id').execute(),
      ).rejects.toThrow();
    const support = await query
      .selectFrom('supportWechatConnections')
      .selectAll()
      .executeTakeFirstOrThrow();
    expect(support).toMatchObject({
      serviceUserId: 'service-user',
      locale: 'en-US',
      legacyAppSecret: 'sealed-secret',
      legacyCallbackToken: 'sealed-token',
      legacyEncodingAesKey: 'sealed-key',
    });
    const id = String(support.id);
    expect(id).toMatch(/^[0-9a-f-]{36}$/u);
    const saved = await query
      .selectFrom('connections')
      .selectAll()
      .executeTakeFirstOrThrow();
    expect(saved).toMatchObject({
      id,
      platform: 'wechat',
      name: 'WeCom',
      secrets: null,
      state: 'ok',
    });
    expect(Boolean(saved.enabled)).toBe(true);
    expect(new Date(saved.createdAt as string).getTime()).toBe(at.getTime());
    const json = (value: unknown) =>
      typeof value === 'string' ? (JSON.parse(value) as unknown) : value;
    expect(json(saved.settings)).toEqual({ corpId: 'wwcorp' });
    await expect(
      query
        .selectFrom('wechatCursors')
        .select(['connectionId', 'openKfId', 'cursor'])
        .execute(),
    ).resolves.toEqual([
      { connectionId: id, openKfId: 'wkACCOUNT', cursor: 'cursor-7' },
    ]);
    await expect(
      query
        .selectFrom('messagingChats')
        .select(['id', 'connectionId'])
        .orderBy('id')
        .execute(),
    ).resolves.toEqual([
      { id: 'chat-slack', connectionId: 'default' },
      { id: 'chat-wechat', connectionId: id },
    ]);
    await expect(
      query.selectFrom('messagingThreads').select('connectionId').execute(),
    ).resolves.toEqual([{ connectionId: id }]);
  },
  down: async ({ connection }) => {
    const { query } = connection;
    await expect(
      query.selectFrom('supportWechatConnections').select('id').execute(),
    ).rejects.toThrow();
    await expect(
      query.selectFrom('connections').select('id').execute(),
    ).resolves.toEqual([]);
    await expect(
      query.selectFrom('wechatCursors').select('id').execute(),
    ).resolves.toEqual([]);
    const app = await query
      .selectFrom('supportWechatApps')
      .selectAll()
      .executeTakeFirstOrThrow();
    expect(app).toMatchObject({
      id: 'default',
      corpId: 'wwcorp',
      appSecret: 'sealed-secret',
      callbackToken: 'sealed-token',
      encodingAesKey: 'sealed-key',
      locale: 'en-US',
      serviceUserId: 'service-user',
    });
    expect(Boolean(app.enabled)).toBe(true);
    await expect(
      query
        .selectFrom('supportWechatCursors')
        .select(['openKfId', 'cursor'])
        .execute(),
    ).resolves.toEqual([{ openKfId: 'wkACCOUNT', cursor: 'cursor-7' }]);
    await expect(
      query
        .selectFrom('messagingChats')
        .select(['id', 'connectionId'])
        .orderBy('id')
        .execute(),
    ).resolves.toEqual([
      { id: 'chat-slack', connectionId: 'default' },
      { id: 'chat-wechat', connectionId: 'default' },
    ]);
  },
});
