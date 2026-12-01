import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

// Support's WhatsApp number moves from `supportWhatsappApps` into a row of `connections`, its templates into the plugin's
// `whatsappTemplates`, the last template copy into the connection's runs, and its conversations from the connection
// `default` to that row's id; the secrets wait, still sealed as they were, for the provider to reseal them at start. And
// back.

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-whatsapp-connections-test',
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
    packageName: '@nocobase/app-plugin-whatsapp',
    directory: path.resolve(
      import.meta.dirname,
      '../../packages/app-plugin-whatsapp/database/migrations',
    ),
  },
];

const at = new Date('2026-11-20T08:00:00.000Z');
const synced = new Date('2026-11-21T08:00:00.000Z');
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
const json = (value: unknown) =>
  typeof value === 'string' ? (JSON.parse(value) as unknown) : value;
const time = (value: unknown) => new Date(value as string).getTime();

describeMigration('202612010800_move_support_whatsapp_to_connections', {
  sources,
  before: async ({ connection }) => {
    const { query } = connection;
    await query
      .insertInto('supportWhatsappApps')
      .values({
        id: 'default',
        phoneNumberId: '1000000001',
        accessToken: 'sealed-access',
        appSecret: 'sealed-secret',
        verifyToken: 'sealed-verify',
        enabled: true,
        displayPhone: '+1 555 0100',
        displayName: 'Acme Support',
        locale: 'zh-CN',
        lastWebhookAt: at,
        serviceUserId: 'service-user',
        createdAt: at,
        updatedAt: at,
        wabaId: '2000000002',
        templatesSyncedAt: synced,
        templatesSyncError: null,
      })
      .execute();
    await query
      .insertInto('supportWhatsappTemplates')
      .values({
        id: 't-1',
        name: 'order_update',
        language: 'en_US',
        category: 'UTILITY',
        status: 'APPROVED',
        parameterFormat: 'POSITIONAL',
        components: JSON.stringify([{ type: 'BODY', text: 'Hi {{1}}' }]),
        syncedAt: synced,
      })
      .execute();
    await query
      .insertInto('messagingChats')
      .values([chat('chat-whatsapp', 'whatsapp'), chat('chat-slack', 'slack')])
      .execute();
    await query
      .insertInto('messagingThreads')
      .values({
        id: 'thread-whatsapp',
        platform: 'whatsapp',
        connectionId: 'default',
        chatId: 'whatsapp-chat',
        rootMessageId: 'wamid.1',
        subjectType: 'ticket',
        subjectId: 'ticket-1',
        createdAt: at,
      })
      .execute();
  },
  up: async ({ connection }) => {
    const { query } = connection;
    for (const table of ['supportWhatsappApps', 'supportWhatsappTemplates'])
      await expect(
        query.selectFrom(table).select('id').execute(),
      ).rejects.toThrow();
    const support = await query
      .selectFrom('supportWhatsappConnections')
      .selectAll()
      .executeTakeFirstOrThrow();
    expect(support).toMatchObject({
      serviceUserId: 'service-user',
      locale: 'zh-CN',
      legacyAccessToken: 'sealed-access',
      legacyAppSecret: 'sealed-secret',
      legacyVerifyToken: 'sealed-verify',
    });
    expect(time(support.lastWebhookAt)).toBe(at.getTime());
    const id = String(support.id);
    expect(id).toMatch(/^[0-9a-f-]{36}$/u);
    const saved = await query
      .selectFrom('connections')
      .selectAll()
      .executeTakeFirstOrThrow();
    expect(saved).toMatchObject({
      id,
      platform: 'whatsapp',
      name: 'Acme Support',
      secrets: null,
      state: 'ok',
    });
    expect(Boolean(saved.enabled)).toBe(true);
    expect(json(saved.settings)).toEqual({
      phoneNumberId: '1000000001',
      wabaId: '2000000002',
    });
    expect(json(saved.identity)).toEqual({
      name: 'Acme Support',
      displayPhone: '+1 555 0100',
      qualityRating: null,
    });
    const runs = await query.selectFrom('connectionRuns').selectAll().execute();
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({
      connectionId: id,
      kind: 'templates',
      state: 'succeeded',
    });
    expect(time(runs[0]!.finishedAt)).toBe(synced.getTime());
    const templates = await query
      .selectFrom('whatsappTemplates')
      .selectAll()
      .execute();
    expect(templates).toHaveLength(1);
    expect(templates[0]).toMatchObject({
      connectionId: id,
      templateId: 't-1',
      name: 'order_update',
      status: 'APPROVED',
    });
    expect(json(templates[0]!.components)).toEqual([
      { type: 'BODY', text: 'Hi {{1}}' },
    ]);
    await expect(
      query
        .selectFrom('messagingChats')
        .select(['id', 'connectionId'])
        .orderBy('id')
        .execute(),
    ).resolves.toEqual([
      { id: 'chat-slack', connectionId: 'default' },
      { id: 'chat-whatsapp', connectionId: id },
    ]);
    await expect(
      query.selectFrom('messagingThreads').select('connectionId').execute(),
    ).resolves.toEqual([{ connectionId: id }]);
  },
  down: async ({ connection }) => {
    const { query } = connection;
    await expect(
      query.selectFrom('supportWhatsappConnections').select('id').execute(),
    ).rejects.toThrow();
    for (const table of ['connections', 'connectionRuns', 'whatsappTemplates'])
      await expect(
        query.selectFrom(table).select('id').execute(),
      ).resolves.toEqual([]);
    const app = await query
      .selectFrom('supportWhatsappApps')
      .selectAll()
      .executeTakeFirstOrThrow();
    expect(app).toMatchObject({
      id: 'default',
      phoneNumberId: '1000000001',
      accessToken: 'sealed-access',
      appSecret: 'sealed-secret',
      verifyToken: 'sealed-verify',
      displayPhone: '+1 555 0100',
      displayName: 'Acme Support',
      locale: 'zh-CN',
      serviceUserId: 'service-user',
      wabaId: '2000000002',
      templatesSyncError: null,
    });
    expect(time(app.templatesSyncedAt)).toBe(synced.getTime());
    await expect(
      query
        .selectFrom('supportWhatsappTemplates')
        .select(['id', 'name'])
        .execute(),
    ).resolves.toEqual([{ id: 't-1', name: 'order_update' }]);
    await expect(
      query
        .selectFrom('messagingChats')
        .select(['id', 'connectionId'])
        .orderBy('id')
        .execute(),
    ).resolves.toEqual([
      { id: 'chat-slack', connectionId: 'default' },
      { id: 'chat-whatsapp', connectionId: 'default' },
    ]);
  },
});
