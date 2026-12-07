import { afterAll, beforeAll, expect, test } from 'vitest';

import { inviteUrl as clientInviteUrl } from '../../client/constants.js';
import {
  DiscordApiError,
  DiscordGateway,
  inviteUrl,
  type DiscordLifecycleEvent,
  type DiscordMessageEvent,
} from '../../server/gateway.js';
import {
  APPLICATION,
  BOT,
  DISALLOWED_TOKEN,
  GOOD_TOKEN,
  startFakeDiscord,
  type FakeDiscord,
} from '../helpers/fake-discord.js';

let discord: FakeDiscord;
beforeAll(async () => {
  discord = await startFakeDiscord();
});
afterAll(() => discord.close());

test('the invite link asks for what the bot needs, the same on the server and in the form', () => {
  const link = new URL(inviteUrl(APPLICATION));
  expect(link.searchParams.get('client_id')).toBe(APPLICATION);
  expect(link.searchParams.get('scope')).toBe('bot');
  expect(clientInviteUrl(APPLICATION)).toBe(inviteUrl(APPLICATION));
  // The permissions follow what is switched on: notifications add Embed Links, and alone ask only to post.
  const permissions = (capabilities: string[]) =>
    BigInt(
      new URL(inviteUrl(APPLICATION, capabilities)).searchParams.get(
        'permissions',
      ) ?? '0',
    );
  expect(permissions(['notifications'])).toBe(1024n | 2048n | 16384n);
  expect(permissions(['messaging', 'notifications'])).toBe(
    permissions(['messaging']) | 16384n,
  );
  for (const capabilities of [
    ['messaging'],
    ['notifications'],
    ['messaging', 'notifications'],
    [],
  ])
    expect(clientInviteUrl(APPLICATION, capabilities)).toBe(
      inviteUrl(APPLICATION, capabilities),
    );
});

test('reads the bot, refuses a bad token, and sends long text in pieces that mention nobody', async () => {
  const gateway = new DiscordGateway(GOOD_TOKEN, discord.api);
  expect(await gateway.bot()).toEqual({
    userId: BOT,
    name: 'Support',
    applicationId: APPLICATION,
    readsMessages: true,
  });
  await expect(
    new DiscordGateway('wrong', discord.api).bot(),
  ).rejects.toMatchObject({ code: '0' });
  await expect(
    new DiscordGateway(GOOD_TOKEN, 'http://127.0.0.1:1/api').bot(),
  ).rejects.toMatchObject({ code: 'UNREACHABLE' });

  const channel = discord.nextId();
  discord.channels.set(channel, { name: 'help', type: 0, guild_id: '1' });
  const before = discord.posted.length;
  await gateway.post({
    channelId: channel,
    text: 'word '.repeat(900).trim(),
    uuid: 'u-1',
  });
  const pieces = discord.posted.slice(before);
  expect(pieces).toHaveLength(3);
  expect(pieces.every((piece) => piece.content.length <= 2000)).toBe(true);
  expect(pieces[0]).toMatchObject({
    enforce_nonce: true,
    allowed_mentions: { parse: [] },
  });
  // A thread already there is as good as a new one.
  const message = discord.nextId();
  await gateway.startThread({
    channelId: channel,
    messageId: message,
    name: 'x',
  });
  await gateway.startThread({
    channelId: channel,
    messageId: message,
    name: 'x',
  });
  expect(discord.started.filter((s) => s.message === message)).toHaveLength(1);
  await expect(
    gateway.download('https://evil.example.test/file', 10),
  ).rejects.toThrow('FILE_NOT_FETCHED');
  expect(
    await gateway.download(`${discord.api}/v10/download/photo.png`, 10),
  ).toHaveLength(4);
  await expect(
    gateway.download(`${discord.api}/v10/download/photo.png`, 2),
  ).rejects.toThrow('FILE_TOO_LARGE');
  expect(new DiscordApiError('10003', 'gone').code).toBe('10003');
});

test('the Gateway connection comes up, hands over messages and lifecycle events, and says when Discord refuses the intents', async () => {
  const events: DiscordMessageEvent[] = [];
  const lifecycle: DiscordLifecycleEvent[] = [];
  const ready = Promise.withResolvers<void>();
  const close = new DiscordGateway(GOOD_TOKEN, discord.api).connect({
    onLifecycle: (event) => {
      lifecycle.push(event);
      return Promise.resolve();
    },
    onEvent: (event) => {
      events.push(event);
      return Promise.resolve();
    },
    onReady: () => ready.resolve(),
    onError: (error) => ready.reject(error),
  });
  await ready.promise;
  await expect.poll(() => events.length).toBe(1);
  expect(events[0].content).toBe('delivered');
  await expect.poll(() => lifecycle.length).toBe(5);
  expect(lifecycle.map(({ type }) => type)).toEqual([
    'CHANNEL_UPDATE',
    'CHANNEL_DELETE',
    'GUILD_UPDATE',
    'GUILD_DELETE',
    'GUILD_CREATE',
  ]);
  close();

  const refused = Promise.withResolvers<Error>();
  const closeRefused = new DiscordGateway(
    DISALLOWED_TOKEN,
    discord.api,
  ).connect({
    onLifecycle: () => Promise.resolve(),
    onEvent: () => Promise.resolve(),
    onReady: () => undefined,
    onError: (error) => refused.resolve(error),
  });
  expect((await refused.promise).message).toContain('disallowed intents');
  closeRefused();
});
