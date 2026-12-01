import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

// Support's Teams bot moves from `supportTeamsApps` into a row of `connections`, where its channels are served from
// into the plugin's `teamsChannels`, and its chats from the connection `default` to that row's id; the secret waits,
// still sealed as it was, for the provider to reseal it at start. And back.

const STAGED = process.env.TEAMS_MIGRATION_STAGED;
const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-teams-connections-test',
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
    packageName: '@nocobase/app-plugin-teams',
    directory: STAGED
      ? path.join(STAGED, 'plugin')
      : path.resolve(
          import.meta.dirname,
          '../../packages/app-plugin-teams/database/migrations',
        ),
  },
  ...(STAGED
    ? [
        {
          packageName: 'support-teams-staged',
          directory: path.join(STAGED, 'app'),
        },
      ]
    : []),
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
const APP_ID = '11111111-1111-1111-1111-111111111111';
const TENANT = '22222222-2222-2222-2222-222222222222';
const json = (value: unknown) =>
  typeof value === 'string' ? (JSON.parse(value) as unknown) : value;

describeMigration('202612010600_move_support_teams_to_connections', {
  sources,
  before: async ({ connection }) => {
    const { query } = connection;
    await query
      .insertInto('supportTeamsApps')
      .values({
        id: 'default',
        appId: APP_ID,
        appSecret: 'sealed-secret',
        tenantId: TENANT,
        multiTenant: false,
        enabled: true,
        lastActivityAt: at,
        serviceUserId: 'service-user',
        createdAt: at,
        updatedAt: at,
      })
      .execute();
    await query
      .insertInto('supportTeamsChannels')
      .values({
        chatId: '19:ch@thread.tacv2',
        serviceUrl: 'https://smba.trafficmanager.net/emea/',
        teamId: '19:team@thread.tacv2',
        createdAt: at,
        updatedAt: at,
      })
      .execute();
    await query
      .insertInto('messagingChats')
      .values([chat('chat-teams', 'teams'), chat('chat-slack', 'slack')])
      .execute();
    await query
      .insertInto('messagingThreads')
      .values({
        id: 'thread-teams',
        platform: 'teams',
        connectionId: 'default',
        chatId: 'teams-chat',
        rootMessageId: '19:ch@thread.tacv2;messageid=1',
        subjectType: 'ticket',
        subjectId: 'ticket-1',
        createdAt: at,
      })
      .execute();
  },
  up: async ({ connection }) => {
    const { query } = connection;
    await expect(
      query.selectFrom('supportTeamsApps').select('id').execute(),
    ).rejects.toThrow();
    await expect(
      query.selectFrom('supportTeamsChannels').select('chatId').execute(),
    ).rejects.toThrow();
    const support = await query
      .selectFrom('supportTeamsConnections')
      .selectAll()
      .executeTakeFirstOrThrow();
    expect(support).toMatchObject({
      serviceUserId: 'service-user',
      legacyAppSecret: 'sealed-secret',
    });
    expect(support.lastActivityAt).toBeTruthy();
    const id = String(support.id);
    expect(id).toMatch(/^[0-9a-f-]{36}$/u);
    const saved = await query
      .selectFrom('connections')
      .selectAll()
      .executeTakeFirstOrThrow();
    expect(saved).toMatchObject({
      id,
      platform: 'teams',
      secrets: null,
      state: 'ok',
    });
    expect(Boolean(saved.enabled)).toBe(true);
    expect(json(saved.settings)).toEqual({
      appId: APP_ID,
      tenantId: TENANT,
      multiTenant: false,
    });
    await expect(
      query
        .selectFrom('teamsChannels')
        .select(['connectionId', 'chatId', 'serviceUrl', 'teamId'])
        .execute(),
    ).resolves.toEqual([
      {
        connectionId: id,
        chatId: '19:ch@thread.tacv2',
        serviceUrl: 'https://smba.trafficmanager.net/emea/',
        teamId: '19:team@thread.tacv2',
      },
    ]);
    await expect(
      query
        .selectFrom('messagingChats')
        .select(['id', 'connectionId'])
        .orderBy('id')
        .execute(),
    ).resolves.toEqual([
      { id: 'chat-slack', connectionId: 'default' },
      { id: 'chat-teams', connectionId: id },
    ]);
    await expect(
      query.selectFrom('messagingThreads').select('connectionId').execute(),
    ).resolves.toEqual([{ connectionId: id }]);
  },
  down: async ({ connection }) => {
    const { query } = connection;
    await expect(
      query.selectFrom('supportTeamsConnections').select('id').execute(),
    ).rejects.toThrow();
    await expect(
      query.selectFrom('connections').select('id').execute(),
    ).resolves.toEqual([]);
    await expect(
      query.selectFrom('teamsChannels').select('id').execute(),
    ).resolves.toEqual([]);
    const app = await query
      .selectFrom('supportTeamsApps')
      .selectAll()
      .executeTakeFirstOrThrow();
    expect(app).toMatchObject({
      id: 'default',
      appId: APP_ID,
      appSecret: 'sealed-secret',
      tenantId: TENANT,
      serviceUserId: 'service-user',
    });
    expect(Boolean(app.enabled)).toBe(true);
    await expect(
      query
        .selectFrom('supportTeamsChannels')
        .select(['chatId', 'serviceUrl'])
        .execute(),
    ).resolves.toEqual([
      {
        chatId: '19:ch@thread.tacv2',
        serviceUrl: 'https://smba.trafficmanager.net/emea/',
      },
    ]);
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
  },
});
