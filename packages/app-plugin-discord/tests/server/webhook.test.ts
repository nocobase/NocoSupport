import type {
  ConnectionsService,
  OpenConnection,
} from '@nocobase/app-plugin-connections/server';
import type { MessagingService } from '@nocobase/app-plugin-messaging/server';
import type { DatabaseManager } from '@nocobase/db';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { DefaultDiscordService } from '../../server/services/discord.js';
import { parseWebhookUrl } from '../../server/webhook.js';
import {
  startFakeEndpoint,
  type FakeEndpoint,
} from '../helpers/fake-endpoint.js';

// The `discord-webhook` connection platform: which addresses it takes, and what its test reads from Discord.

const ID = '100000000000000012';
const TOKEN = 'webhook-token-abcdefghijklmnop';

let discord: FakeEndpoint;
beforeAll(async () => {
  discord = await startFakeEndpoint();
});
afterAll(() => discord.close());
beforeEach(() => {
  discord.requests.length = 0;
  discord.answers.length = 0;
});

function service(apiUrl?: string, connections = {} as ConnectionsService) {
  return new DefaultDiscordService({
    database: {} as DatabaseManager,
    connections: () => connections,
    messaging: () => ({}) as MessagingService,
    logger: { warn: () => undefined },
    options: { gateway: false, ...(apiUrl ? { apiUrl } : {}) },
    attachmentNote: () => Promise.resolve(''),
  });
}

function connection(webhookUrl?: string): OpenConnection {
  const now = new Date();
  return {
    id: 'hook',
    platform: 'discord-webhook',
    name: 'Discord Webhook',
    enabled: true,
    settings: {},
    identity: null,
    capabilities: [],
    capabilityChecks: null,
    state: 'off',
    lastError: null,
    checkedAt: null,
    failures: 0,
    pausedUntil: null,
    createdAt: now,
    updatedAt: now,
    secrets: webhookUrl ? { webhookUrl } : {},
  };
}

describe('Discord webhook address', () => {
  it("takes Discord's own webhook addresses and nothing else", () => {
    for (const host of [
      'discord.com',
      'discordapp.com',
      'ptb.discord.com',
      'canary.discord.com',
    ])
      expect(
        parseWebhookUrl(`https://${host}/api/webhooks/${ID}/${TOKEN}`),
      ).toEqual({ url: `https://${host}/api/webhooks/${ID}/${TOKEN}`, id: ID });
    expect(
      parseWebhookUrl(` https://discord.com/api/v10/webhooks/${ID}/${TOKEN}/ `),
    ).toEqual({
      url: `https://discord.com/api/v10/webhooks/${ID}/${TOKEN}`,
      id: ID,
    });
    for (const refused of [
      undefined,
      '',
      'not a url',
      `http://discord.com/api/webhooks/${ID}/${TOKEN}`,
      `https://discord.com.evil.example/api/webhooks/${ID}/${TOKEN}`,
      `https://evil.example/api/webhooks/${ID}/${TOKEN}`,
      `https://discord.com:8443/api/webhooks/${ID}/${TOKEN}`,
      `https://user:pass@discord.com/api/webhooks/${ID}/${TOKEN}`,
      `https://discord.com/api/webhooks/${ID}/${TOKEN}?thread_id=1`,
      `https://discord.com/api/webhooks/${ID}`,
      `https://discord.com/api/webhooks/abc/${TOKEN}`,
      `https://discord.com/api/channels/${ID}/messages`,
    ])
      expect(parseWebhookUrl(refused)).toBeNull();
    // A configured API address, for tests, is taken too.
    expect(
      parseWebhookUrl(
        `http://127.0.0.1:1234/api/webhooks/${ID}/${TOKEN}`,
        'http://127.0.0.1:1234/api',
      ),
    ).toEqual({
      url: `http://127.0.0.1:1234/api/webhooks/${ID}/${TOKEN}`,
      id: ID,
    });
  });
});

describe('Discord webhook platform', () => {
  it('reads the webhook with its own address and keeps where it posts', async () => {
    const platform = service(discord.api).webhookPlatform();
    expect(platform).toMatchObject({
      id: 'discord-webhook',
      secretFields: ['webhookUrl'],
    });
    expect(platform.capabilities).toBeUndefined();
    expect(platform.settingsSchema?.parse({})).toEqual({});
    discord.answers.push({
      status: 200,
      body: {
        id: ID,
        name: 'Release notes',
        channel_id: '100000000000000013',
        guild_id: '100000000000000014',
        token: TOKEN,
      },
    });
    expect(
      await platform.test(connection(`${discord.api}/webhooks/${ID}/${TOKEN}`)),
    ).toEqual({
      identity: {
        name: 'Release notes',
        channelId: '100000000000000013',
        guildId: '100000000000000014',
        channelName: null,
        guildName: null,
      },
    });
    expect(discord.requests).toMatchObject([
      { method: 'GET', path: `/api/webhooks/${ID}/${TOKEN}` },
    ]);
    expect(discord.requests[0].headers.authorization).toBeUndefined();
  });

  it('names the channel through a bot connection in the same server, and passes over one that is not', async () => {
    const bot = (id: string, guildId: string) => ({
      ...connection(),
      id,
      platform: 'discord',
      name: id,
      identity: { name: id, servers: [{ id: guildId, name: 'Acme' }] },
      secrets: { botToken: `${id}-token` },
    });
    const bots = [
      bot('elsewhere', '100000000000000099'),
      bot('member', '100000000000000014'),
    ];
    const connections = {
      list: () => Promise.resolve(bots),
      open: (id: string) =>
        Promise.resolve(bots.find((one) => one.id === id) ?? null),
    } as unknown as ConnectionsService;
    const platform = service(discord.api, connections).webhookPlatform();
    discord.answers.push(
      {
        status: 200,
        body: {
          id: ID,
          name: 'Release notes',
          channel_id: '100000000000000013',
          guild_id: '100000000000000014',
        },
      },
      {
        status: 200,
        body: {
          id: '100000000000000013',
          type: 0,
          name: 'general',
          guild_id: '100000000000000014',
        },
      },
    );
    expect(
      await platform.test(connection(`${discord.api}/webhooks/${ID}/${TOKEN}`)),
    ).toEqual({
      identity: {
        name: 'Release notes',
        channelId: '100000000000000013',
        guildId: '100000000000000014',
        channelName: 'general',
        guildName: 'Acme',
      },
    });
    expect(discord.requests).toMatchObject([
      { method: 'GET', path: `/api/webhooks/${ID}/${TOKEN}` },
      {
        method: 'GET',
        path: '/api/v10/channels/100000000000000013',
        headers: { authorization: 'Bot member-token' },
      },
    ]);
  });

  it('refuses an address that is not a webhook, one Discord does not know, and none at all, never naming it', async () => {
    const platform = service(discord.api).webhookPlatform();
    await expect(platform.test(connection())).rejects.toThrow(
      'WEBHOOK_URL_MISSING',
    );
    const elsewhere = `https://evil.example/api/webhooks/${ID}/${TOKEN}`;
    const invalid = await platform
      .test(connection(elsewhere))
      .catch((error: Error) => error);
    expect(String(invalid)).toContain('WEBHOOK_URL_INVALID');
    expect(String(invalid)).not.toContain(TOKEN);
    expect(discord.requests).toHaveLength(0);
    discord.answers.push({
      status: 404,
      body: { message: 'Unknown Webhook', code: 10015 },
    });
    const unknown = await platform
      .test(connection(`${discord.api}/webhooks/${ID}/${TOKEN}`))
      .catch((error: Error) => error);
    expect(String(unknown)).toContain('WEBHOOK_NOT_FOUND');
    expect(String(unknown)).not.toContain(TOKEN);
  });
});
