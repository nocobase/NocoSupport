import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

// Support's Slack app moves from `supportSlackApps` into a row of `connections`, and its chats from the connection
// `default` to that row's id; the tokens wait, still sealed as they were, for the provider to reseal them at start.
// And back.

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-slack-connections-test',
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

describeMigration('202612010500_move_support_slack_to_connections', {
  sources,
  before: async ({ connection }) => {
    const { query } = connection;
    await query
      .insertInto('supportSlackApps')
      .values({
        id: 'default',
        botToken: 'sealed-bot',
        appToken: 'sealed-app',
        enabled: true,
        botUserId: 'UBOT',
        botName: 'support-bot',
        teamId: 'TOURS',
        teamName: 'Our team',
        serviceUserId: 'service-user',
        createdAt: at,
        updatedAt: at,
      })
      .execute();
    await query
      .insertInto('messagingChats')
      .values([chat('chat-slack', 'slack'), chat('chat-teams', 'teams')])
      .execute();
    await query
      .insertInto('messagingThreads')
      .values({
        id: 'thread-slack',
        platform: 'slack',
        connectionId: 'default',
        chatId: 'slack-chat',
        rootMessageId: 'slack-chat:1.000100',
        subjectType: 'ticket',
        subjectId: 'ticket-1',
        createdAt: at,
      })
      .execute();
    await query
      .insertInto('supportDemoRecords')
      .values({
        id: 'demo-1',
        collection: 'supportSlackApps',
        recordId: 'default',
        createdAt: at,
      })
      .execute();
  },
  up: async ({ connection }) => {
    const { query } = connection;
    await expect(
      query.selectFrom('supportSlackApps').select('id').execute(),
    ).rejects.toThrow();
    const support = await query
      .selectFrom('supportSlackConnections')
      .selectAll()
      .executeTakeFirstOrThrow();
    expect(support).toMatchObject({
      serviceUserId: 'service-user',
      legacyBotToken: 'sealed-bot',
      legacyAppToken: 'sealed-app',
    });
    const id = String(support.id);
    expect(id).toMatch(/^[0-9a-f-]{36}$/u);
    const saved = await query
      .selectFrom('connections')
      .selectAll()
      .where('platform', '=', 'slack')
      .executeTakeFirstOrThrow();
    expect(saved).toMatchObject({
      id,
      name: 'support-bot',
      secrets: null,
      state: 'ok',
    });
    expect(Boolean(saved.enabled)).toBe(true);
    const json = (value: unknown) =>
      typeof value === 'string' ? (JSON.parse(value) as unknown) : value;
    expect(json(saved.settings)).toEqual({});
    expect(json(saved.identity)).toEqual({
      userId: 'UBOT',
      name: 'support-bot',
      teamId: 'TOURS',
      teamName: 'Our team',
    });
    await expect(
      query
        .selectFrom('messagingChats')
        .select(['id', 'connectionId'])
        .orderBy('id')
        .execute(),
    ).resolves.toEqual([
      { id: 'chat-slack', connectionId: id },
      { id: 'chat-teams', connectionId: 'default' },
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
      query.selectFrom('supportSlackConnections').select('id').execute(),
    ).rejects.toThrow();
    await expect(
      query
        .selectFrom('connections')
        .select('id')
        .where('platform', '=', 'slack')
        .execute(),
    ).resolves.toEqual([]);
    const app = await query
      .selectFrom('supportSlackApps')
      .selectAll()
      .executeTakeFirstOrThrow();
    expect(app).toMatchObject({
      id: 'default',
      botToken: 'sealed-bot',
      appToken: 'sealed-app',
      botUserId: 'UBOT',
      botName: 'support-bot',
      teamId: 'TOURS',
      teamName: 'Our team',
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
      { id: 'chat-slack', connectionId: 'default' },
      { id: 'chat-teams', connectionId: 'default' },
    ]);
    await expect(
      query
        .selectFrom('supportDemoRecords')
        .select(['collection', 'recordId'])
        .execute(),
    ).resolves.toEqual([
      { collection: 'supportSlackApps', recordId: 'default' },
    ]);
  },
});
