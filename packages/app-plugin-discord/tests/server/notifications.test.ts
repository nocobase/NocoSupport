import {
  connectionsToken,
  type ConnectionsService,
  type OpenConnection,
} from '@nocobase/app-plugin-connections/server';
import { ServiceContainer } from '@nocobase/service-provider';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { discordInternalToken } from '../../server/internal.js';
import {
  DiscordNotificationChannel,
  type DiscordNotificationMessage,
} from '../../server/notifications.js';
import type { DefaultDiscordService } from '../../server/services/discord.js';
import {
  startFakeEndpoint,
  type FakeEndpoint,
} from '../helpers/fake-endpoint.js';

// The `discord` notification channel type against a local stand-in for Discord: what it accepts, the request it sends
// through a bot connection and through a webhook connection, and how it classifies each answer.

const CHANNEL = '100000000000000011';
const WEBHOOK_ID = '100000000000000012';
const WEBHOOK_TOKEN = 'webhook-token-abcdefghijklmnop';
const BOT_TOKEN = 'bot-token-secret';

let discord: FakeEndpoint;
beforeAll(async () => {
  discord = await startFakeEndpoint();
});
afterAll(() => discord.close());
beforeEach(() => {
  discord.requests.length = 0;
  discord.answers.length = 0;
});

function connection(
  id: string,
  overrides: Partial<OpenConnection> = {},
): OpenConnection {
  const now = new Date();
  return {
    id,
    platform: 'discord',
    name: 'Discord',
    enabled: true,
    settings: {},
    identity: null,
    capabilities: ['notifications'],
    capabilityChecks: null,
    state: 'ok',
    lastError: null,
    checkedAt: null,
    failures: 0,
    pausedUntil: null,
    createdAt: now,
    updatedAt: now,
    secrets: { botToken: BOT_TOKEN },
    ...overrides,
  };
}

function channel(saved: readonly OpenConnection[]) {
  const container = new ServiceContainer();
  container.singleton(
    connectionsToken,
    () =>
      ({
        open: (id: string) =>
          Promise.resolve(saved.find((item) => item.id === id)),
      }) as unknown as ConnectionsService,
  );
  container.singleton(
    discordInternalToken,
    () => ({ apiUrl: discord.api }) as unknown as DefaultDiscordService,
  );
  return new DiscordNotificationChannel(
    { channelName: 'discord', container },
    { type: 'discord' },
  );
}

/** The connections a message may name; the webhook's address is under the stand-in's API, as `discord.apiUrl` allows. */
const saved = (): OpenConnection[] => [
  connection('bot'),
  connection('quiet', { capabilities: ['messaging'] }),
  connection('off', { enabled: false }),
  connection('hook', {
    platform: 'discord-webhook',
    capabilities: [],
    secrets: {
      webhookUrl: `${discord.api}/webhooks/${WEBHOOK_ID}/${WEBHOOK_TOKEN}`,
    },
  }),
  connection('github', { platform: 'github' }),
];

async function send(message: DiscordNotificationMessage) {
  const instance = channel(saved());
  const { message: valid, recipients } = instance.validateMessage(message);
  const prepared = await instance.prepare({
    notificationId: 'n-1',
    deliveryId: 'd-1',
    message: valid,
    recipient: recipients[0],
    signal: new AbortController().signal,
  });
  return instance.send({
    message: prepared,
    notificationId: 'n-1',
    deliveryId: 'd-1',
    attemptId: 'a-1',
    deadline: new Date(Date.now() + 60_000).toISOString(),
    signal: new AbortController().signal,
  });
}

describe('Discord notification channel', () => {
  it('declares its type and accepts a complete message, one recipient, and nothing else', () => {
    expect(DiscordNotificationChannel.type).toBe('discord');
    const instance = channel([]);
    expect(
      instance.validateMessage({
        connectionId: 'bot',
        channelId: CHANNEL,
        title: ' Ticket T-1 ',
        content: 'Waiting for you',
        url: 'https://support.example.com/tickets/1',
      }),
    ).toEqual({
      message: {
        connectionId: 'bot',
        channelId: CHANNEL,
        title: 'Ticket T-1',
        content: 'Waiting for you',
        url: 'https://support.example.com/tickets/1',
      },
      recipients: [{ connectionId: 'bot', channelId: CHANNEL }],
    });
    expect(
      instance.validateMessage({ connectionId: 'hook', title: 'Hi' }),
    ).toEqual({
      message: { connectionId: 'hook', title: 'Hi' },
      recipients: [{ connectionId: 'hook' }],
    });
    for (const invalid of [
      null,
      { title: 'No connection' },
      { connectionId: 'bot' },
      { connectionId: 'bot', title: ' ' },
      { connectionId: 'bot', title: 'Hi', to: 'someone' },
      { connectionId: 'bot', title: 'Hi', channelId: 'general' },
      { connectionId: 'bot', title: 'Hi', url: 'javascript:alert(1)' },
      { connectionId: 'bot', title: 'Hi', content: 3 },
      { connectionId: 'bot', title: 'Hi', label: 3 },
      { connectionId: 'bot', title: 'Hi', color: '#ff0000' },
      { connectionId: 'bot', title: 'Hi', color: 0x1000000 },
      { connectionId: 'bot', title: 'Hi', color: 1.5 },
    ])
      expect(() => instance.validateMessage(invalid)).toThrow();
    expect(
      instance.recipientKey({ connectionId: 'bot', channelId: CHANNEL }),
    ).toBe(CHANNEL);
  });

  it('cuts the title and text to what an embed holds', async () => {
    const instance = channel([]);
    const prepared = await instance.prepare({
      notificationId: 'n-1',
      deliveryId: 'd-1',
      message: {
        connectionId: 'bot',
        channelId: CHANNEL,
        title: 't'.repeat(300),
        content: 'c'.repeat(5000),
      },
      recipient: { connectionId: 'bot', channelId: CHANNEL },
      signal: new AbortController().signal,
    });
    expect(prepared.embed.title).toHaveLength(256);
    expect(prepared.embed.title.endsWith('…')).toBe(true);
    expect(prepared.embed.description).toHaveLength(4096);
    expect(prepared.embed.description?.endsWith('…')).toBe(true);
  });

  it('posts through a bot connection into the channel, with the bot token and no mentions', async () => {
    discord.answers.push({ status: 200, body: { id: 'm-1' } });
    expect(
      await send({
        connectionId: 'bot',
        channelId: CHANNEL,
        title: 'Ticket T-1',
        content: 'Waiting for you',
        url: 'https://support.example.com/tickets/1',
        label: 'SLA breached',
        color: 0xe5484d,
      }),
    ).toEqual({ status: 'accepted', providerMessageId: 'm-1' });
    expect(discord.requests).toHaveLength(1);
    const [request] = discord.requests;
    expect(request).toMatchObject({
      method: 'POST',
      path: `/api/v10/channels/${CHANNEL}/messages`,
      headers: { authorization: `Bot ${BOT_TOKEN}` },
      body: {
        embeds: [
          {
            title: 'Ticket T-1',
            description: 'Waiting for you',
            url: 'https://support.example.com/tickets/1',
            author: { name: 'SLA breached' },
            color: 0xe5484d,
          },
        ],
        allowed_mentions: { parse: [] },
        enforce_nonce: true,
      },
    });
    expect(String(Reflect.get(Object(request.body), 'nonce'))).toHaveLength(25);
  });

  it('posts through a webhook connection to its address, waiting for the message, without a token header', async () => {
    discord.answers.push({ status: 200, body: { id: 'm-2' } });
    expect(await send({ connectionId: 'hook', title: 'Release 1.2' })).toEqual({
      status: 'accepted',
      providerMessageId: 'm-2',
    });
    const [request] = discord.requests;
    expect(request).toMatchObject({
      method: 'POST',
      path: `/api/webhooks/${WEBHOOK_ID}/${WEBHOOK_TOKEN}`,
      query: 'wait=true',
      body: {
        embeds: [{ title: 'Release 1.2' }],
        allowed_mentions: { parse: [] },
      },
    });
    expect(request.headers.authorization).toBeUndefined();
  });

  it('retries a rate limit after the wait Discord asks, gives up on refusals, and leaves a server error unknown', async () => {
    const bot = { connectionId: 'bot', channelId: CHANNEL, title: 'Hi' };
    discord.answers.push({
      status: 429,
      body: {
        message: 'You are being rate limited.',
        retry_after: 1.5,
        code: 0,
      },
      headers: { 'retry-after': '2' },
    });
    expect(await send(bot)).toMatchObject({
      status: 'failed',
      disposition: 'same_provider',
      retryAfterMs: 2000,
      error: { category: 'rate_limit' },
    });
    discord.answers.push({
      status: 403,
      body: { message: 'Missing Permissions', code: 50013 },
    });
    const refused = await send(bot);
    expect(refused).toMatchObject({
      status: 'failed',
      disposition: 'never',
      error: { code: '50013', category: 'authentication' },
    });
    discord.answers.push({
      status: 404,
      body: { message: 'Unknown Webhook', code: 10015 },
    });
    expect(await send({ connectionId: 'hook', title: 'Hi' })).toMatchObject({
      status: 'failed',
      disposition: 'never',
      error: { code: '10015', category: 'configuration' },
    });
    discord.answers.push({ status: 502, body: {} });
    expect(await send(bot)).toMatchObject({
      status: 'submission_unknown',
      error: { category: 'provider' },
    });
    // No error carries the token or the webhook's address.
    discord.answers.push({
      status: 401,
      body: { message: '401: Unauthorized' },
    });
    const results = [
      refused,
      await send({ connectionId: 'hook', title: 'Hi' }),
    ];
    for (const result of results) {
      expect(JSON.stringify(result)).not.toContain(BOT_TOKEN);
      expect(JSON.stringify(result)).not.toContain(WEBHOOK_TOKEN);
    }
  });

  it('fails for good, without asking Discord, when the connection cannot post', async () => {
    const cases: [DiscordNotificationMessage, string][] = [
      [
        { connectionId: 'missing', channelId: CHANNEL, title: 'Hi' },
        'CONNECTION_NOT_FOUND',
      ],
      [
        { connectionId: 'off', channelId: CHANNEL, title: 'Hi' },
        'CONNECTION_DISABLED',
      ],
      [
        { connectionId: 'quiet', channelId: CHANNEL, title: 'Hi' },
        'NOTIFICATIONS_OFF',
      ],
      [{ connectionId: 'bot', title: 'Hi' }, 'CHANNEL_REQUIRED'],
      [
        { connectionId: 'hook', channelId: CHANNEL, title: 'Hi' },
        'CHANNEL_NOT_ALLOWED',
      ],
      [
        { connectionId: 'github', channelId: CHANNEL, title: 'Hi' },
        'CONNECTION_NOT_DISCORD',
      ],
    ];
    for (const [message, code] of cases)
      expect(await send(message)).toMatchObject({
        status: 'failed',
        disposition: 'never',
        error: { code, category: 'configuration' },
      });
    expect(discord.requests).toHaveLength(0);
  });

  it('leaves a send it could not get an answer to unknown', async () => {
    const instance = new DiscordNotificationChannel(
      {
        channelName: 'discord',
        container: (() => {
          const container = new ServiceContainer();
          container.singleton(
            connectionsToken,
            () =>
              ({
                open: () => Promise.resolve(connection('bot')),
              }) as unknown as ConnectionsService,
          );
          container.singleton(
            discordInternalToken,
            // Nothing listens there.
            () =>
              ({
                apiUrl: 'http://127.0.0.1:9/api',
              }) as unknown as DefaultDiscordService,
          );
          return container;
        })(),
      },
      { type: 'discord' },
    );
    expect(
      await instance.send({
        message: {
          connectionId: 'bot',
          channelId: CHANNEL,
          embed: { title: 'Hi' },
        },
        notificationId: 'n-1',
        deliveryId: 'd-1',
        attemptId: 'a-1',
        deadline: new Date().toISOString(),
        signal: new AbortController().signal,
      }),
    ).toMatchObject({
      status: 'submission_unknown',
      error: { category: 'network' },
    });
  });
});
