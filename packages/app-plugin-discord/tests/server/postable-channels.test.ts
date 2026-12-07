import type {
  ConnectionsService,
  OpenConnection,
} from '@nocobase/app-plugin-connections/server';
import type { MessagingService } from '@nocobase/app-plugin-messaging/server';
import type { DatabaseManager } from '@nocobase/db';
import { afterAll, beforeAll, expect, test } from 'vitest';

import { DiscordError } from '../../server/errors.js';
import { DefaultDiscordService } from '../../server/services/discord.js';
import {
  BOT,
  GOOD_TOKEN,
  GUILD,
  startFakeDiscord,
  type FakeDiscord,
} from '../helpers/fake-discord.js';

// The channels a bot connection can post a notification in, worked out from the server's roles and each channel's
// overwrites as Discord answers them.

let discord: FakeDiscord;
beforeAll(async () => {
  discord = await startFakeDiscord();
});
afterAll(() => discord.close());

const VIEW = 1n << 10n;
const SEND = 1n << 11n;
const EMBED = 1n << 14n;
const NOTIFY = String(VIEW | SEND | EMBED);
const ROLE = '100000000000000020';

function connection(overrides: Partial<OpenConnection> = {}): OpenConnection {
  const now = new Date();
  return {
    id: 'bot',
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
    secrets: { botToken: GOOD_TOKEN },
    ...overrides,
  };
}

function service(saved: OpenConnection | undefined) {
  return new DefaultDiscordService({
    database: {} as DatabaseManager,
    connections: () =>
      ({ open: () => Promise.resolve(saved) }) as unknown as ConnectionsService,
    messaging: () => ({}) as MessagingService,
    logger: { warn: () => undefined },
    options: { gateway: false, apiUrl: discord.api },
    attachmentNote: () => Promise.resolve(''),
  });
}

test('lists the text and announcement channels the bot may see, send in and embed links in, by server', async () => {
  discord.guild.roles = [
    { id: GUILD, permissions: String(VIEW) },
    { id: ROLE, permissions: String(SEND | EMBED) },
  ];
  discord.guild.memberRoles = [ROLE];
  discord.guild.channels = [
    { id: '100000000000000031', type: 0, name: 'releases', position: 2 },
    { id: '100000000000000032', type: 5, name: 'announcements', position: 1 },
    // A voice channel and a category are never posted in.
    { id: '100000000000000033', type: 2, name: 'voice', position: 3 },
    { id: '100000000000000034', type: 4, name: 'Info', position: 0 },
    // Hidden from @everyone, and the bot's role is not let back in.
    {
      id: '100000000000000035',
      type: 0,
      name: 'staff',
      position: 4,
      permission_overwrites: [
        { id: GUILD, type: 0, allow: '0', deny: String(VIEW) },
      ],
    },
    // Hidden from @everyone, but the bot itself is let in.
    {
      id: '100000000000000036',
      type: 0,
      name: 'alerts',
      position: 5,
      permission_overwrites: [
        { id: GUILD, type: 0, allow: '0', deny: String(VIEW) },
        { id: BOT, type: 1, allow: NOTIFY, deny: '0' },
      ],
    },
    // The bot's role may not embed links here.
    {
      id: '100000000000000037',
      type: 0,
      name: 'plain',
      position: 6,
      permission_overwrites: [
        { id: ROLE, type: 0, allow: '0', deny: String(EMBED) },
      ],
    },
  ];
  expect(await service(connection()).postableChannels('bot')).toEqual([
    {
      serverId: GUILD,
      serverName: 'Acme server',
      channels: [
        { id: '100000000000000032', name: 'announcements' },
        { id: '100000000000000031', name: 'releases' },
        { id: '100000000000000036', name: 'alerts' },
      ],
    },
  ]);
  // An administrator may post anywhere it can write.
  discord.guild.roles = [
    { id: GUILD, permissions: '0' },
    { id: ROLE, permissions: String(1n << 3n) },
  ];
  expect(
    (await service(connection()).postableChannels('bot'))[0].channels,
  ).toHaveLength(5);
  // A server with no channel to post in is left out.
  discord.guild.roles = [{ id: GUILD, permissions: '0' }];
  discord.guild.memberRoles = [];
  discord.guild.channels = [
    { id: '100000000000000031', type: 0, name: 'releases', position: 0 },
  ];
  expect(await service(connection()).postableChannels('bot')).toEqual([]);
});

test('keeps what it read for a minute, until the connection is saved again', async () => {
  discord.guild.roles = [{ id: GUILD, permissions: NOTIFY }];
  discord.guild.memberRoles = [];
  discord.guild.channels = [
    { id: '100000000000000031', type: 0, name: 'releases', position: 0 },
  ];
  let saved = connection();
  const discordService = new DefaultDiscordService({
    database: {} as DatabaseManager,
    connections: () =>
      ({ open: () => Promise.resolve(saved) }) as unknown as ConnectionsService,
    messaging: () => ({}) as MessagingService,
    logger: { warn: () => undefined },
    options: { gateway: false, apiUrl: discord.api },
    attachmentNote: () => Promise.resolve(''),
  });
  const names = async () =>
    (await discordService.postableChannels('bot')).flatMap((server) =>
      server.channels.map((channel) => channel.name),
    );
  expect(await names()).toEqual(['releases']);
  discord.guild.channels = [
    { id: '100000000000000032', type: 0, name: 'alerts', position: 0 },
  ];
  // Asked again at once: what was read, without asking Discord.
  expect(await names()).toEqual(['releases']);
  // Saved since: read again.
  saved = connection({ updatedAt: new Date(Date.now() + 1000) });
  expect(await names()).toEqual(['alerts']);
});

test('refuses a connection that is not a bot, has notifications off or has no token', async () => {
  const code = (saved: OpenConnection | undefined) =>
    service(saved)
      .postableChannels('bot')
      .then(
        () => null,
        (error: unknown) =>
          error instanceof DiscordError ? error.code : String(error),
      );
  expect(await code(undefined)).toBe('CONNECTION_NOT_FOUND');
  expect(await code(connection({ platform: 'discord-webhook' }))).toBe(
    'CONNECTION_NOT_FOUND',
  );
  expect(await code(connection({ capabilities: ['messaging'] }))).toBe(
    'NOTIFICATIONS_OFF',
  );
  expect(await code(connection({ secrets: {} }))).toBe('BOT_TOKEN_MISSING');
});
