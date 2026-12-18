import { uploadSupportFile } from '../helpers/support-upload.js';
import { randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { findUndeclaredApiRoutes } from '@nocobase/app-server/router';
import { createAppTest } from '@nocobase/app-testing/server';
import { afterAll, beforeAll, beforeEach, expect } from 'vitest';
import { WebSocketServer } from 'ws';

import { connectionsToken } from '@nocobase/app-plugin-connections/server';
import type { DiscordMessageEvent } from '@nocobase/app-plugin-discord/server';
import { secretsServiceToken } from '@nocobase/app-server/secrets';

import { supportDiscordToken } from '../../server/providers/support-discord.js';
import { createSupportTestServer } from '../helpers/support-test-server.js';

// Discord is played by a local server, so the official libraries' real requests are what is tested. The plugin
// `@nocobase/app-plugin-discord` tests the Gateway connection itself; this file tests support's tickets over it.
const BOT = '100000000000000001';
const APPLICATION = '100000000000000002';
const CUSTOMER = '100000000000000003';
const COLLEAGUE = '100000000000000004';
const STAFF_ROLE = '100000000000000005';
const GUILD = '100000000000000006';
const GOOD_TOKEN = 'discord-good';
const NO_INTENT_TOKEN = 'discord-no-intent';
const DISALLOWED_TOKEN = 'discord-disallowed';
const MESSAGE_CONTENT_LIMITED = 1 << 19;

const PORT = 51000 + Math.floor(Math.random() * 9000);
const api = `http://127.0.0.1:${PORT}/api`;
let discord: Server;
let sockets: WebSocketServer;

interface Posted {
  readonly channel: string;
  readonly content: string;
  readonly nonce: string;
  readonly enforce_nonce: boolean;
  readonly allowed_mentions: unknown;
  readonly rawFiles?: string;
  readonly message_reference?: { message_id: string };
}
const posted: Posted[] = [];
const started: { channel: string; message: string; name: string }[] = [];
const channels = new Map<
  string,
  { name: string; type: number; guild_id: string; parent_id?: string }
>();
let rejectFiles = false;
let postError: { status: number; code: number } | null = null;
const channelErrors = new Map<string, { status: number; code: number }>();
let snowflake = 200000000000000000n;
const nextId = () => String(++snowflake);

beforeAll(async () => {
  sockets = new WebSocketServer({ noServer: true });
  sockets.on('connection', (client) => {
    client.send(
      JSON.stringify({ op: 10, d: { heartbeat_interval: 45000 }, s: null }),
    );
    client.on('message', (raw) => {
      const payload = JSON.parse(String(raw)) as {
        op: number;
        d: { token?: string };
      };
      if (payload.op === 1) client.send(JSON.stringify({ op: 11 }));
      if (payload.op !== 2) return;
      if (payload.d.token === DISALLOWED_TOKEN) {
        client.close(4014, 'Disallowed intent(s).');
        return;
      }
      client.send(
        JSON.stringify({
          op: 0,
          s: 1,
          t: 'READY',
          d: {
            v: 10,
            session_id: 'session',
            resume_gateway_url: `ws://127.0.0.1:${PORT}/gateway`,
            user: { id: BOT, username: 'support-bot' },
            guilds: [],
            shard: [0, 1],
            application: { id: APPLICATION, flags: MESSAGE_CONTENT_LIMITED },
          },
        }),
      );
      for (const [s, t, content] of [
        [2, 'TYPING_START', 'ignored'],
        [3, 'MESSAGE_CREATE', 'delivered'],
        [4, 'CHANNEL_UPDATE', 'renamed'],
        [5, 'CHANNEL_DELETE', 'deleted'],
        [6, 'GUILD_UPDATE', 'renamed'],
        [7, 'GUILD_DELETE', 'removed'],
        [8, 'GUILD_CREATE', 'created'],
      ])
        client.send(
          JSON.stringify({
            op: 0,
            s,
            t,
            d: { id: nextId(), channel_id: 'C', content },
          }),
        );
    });
  });
  discord = createServer((request, response) => {
    let raw = '';
    request.on('data', (chunk) => {
      raw += String(chunk);
    });
    request.on('end', () => {
      const path = decodeURIComponent(
        (request.url ?? '').split('?')[0].replace(/^\/api\/v10\//, ''),
      );
      const parts = path.split('/');
      const token = (request.headers.authorization ?? '').replace('Bot ', '');
      const answer = (value: unknown, status = 200) => {
        response.statusCode = status;
        response.setHeader('content-type', 'application/json');
        response.end(JSON.stringify(value));
      };
      const refuse = (status: number, code: number) => {
        answer({ code, message: `refused ${code}` }, status);
      };
      const multipart = request.headers['content-type']?.startsWith(
        'multipart/form-data',
      );
      const encoded = multipart
        ? /name="payload_json"[^\r]*\r\n\r\n([^\r]+)/.exec(raw)?.[1]
        : raw;
      const body = (encoded ? JSON.parse(encoded) : {}) as Record<string, any>;
      if (path === 'download/photo.png') {
        response.setHeader('content-type', 'image/png');
        response.end(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
        return;
      }
      if (
        token !== GOOD_TOKEN &&
        token !== NO_INTENT_TOKEN &&
        token !== DISALLOWED_TOKEN
      ) {
        refuse(401, 0);
        return;
      }
      if (path === 'gateway/bot') {
        answer({
          url: `ws://127.0.0.1:${PORT}/gateway`,
          shards: 1,
          session_start_limit: {
            total: 1000,
            remaining: 1000,
            reset_after: 0,
            max_concurrency: 1,
          },
        });
        return;
      }
      if (path === 'users/@me') {
        answer({ id: BOT, username: 'support-bot', global_name: 'Support' });
        return;
      }
      if (path === 'applications/@me') {
        answer({
          id: APPLICATION,
          flags: token === NO_INTENT_TOKEN ? 0 : MESSAGE_CONTENT_LIMITED,
        });
        return;
      }
      if (parts[0] === 'users') {
        answer({ id: parts[1], username: `name-${parts[1]}` });
        return;
      }
      if (parts[0] === 'guilds') {
        answer({ id: parts[1], name: 'Acme server' });
        return;
      }
      if (parts[0] === 'channels' && parts.length === 2) {
        const error = channelErrors.get(parts[1]);
        if (error) {
          refuse(error.status, error.code);
          return;
        }
        const channel = channels.get(parts[1]);
        if (channel) answer({ id: parts[1], ...channel });
        else refuse(404, 10003);
        return;
      }
      if (parts[0] === 'channels' && parts[2] === 'messages') {
        if (multipart && rejectFiles) {
          refuse(403, 50013);
          return;
        }
        if (parts[4] === 'threads') {
          if (channels.has(parts[3])) {
            refuse(400, 160004);
            return;
          }
          channels.set(parts[3], {
            name: String(body.name),
            type: 11,
            guild_id: GUILD,
            parent_id: parts[1],
          });
          started.push({
            channel: parts[1],
            message: parts[3],
            name: String(body.name),
          });
          answer({ id: parts[3], type: 11, name: body.name });
          return;
        }
        if (!channels.has(parts[1])) {
          refuse(404, 10003);
          return;
        }
        if (postError) {
          refuse(postError.status, postError.code);
          return;
        }
        posted.push({
          rawFiles: multipart ? raw : undefined,
          ...body,
          channel: parts[1],
        } as Posted);
        answer({ id: nextId(), channel_id: parts[1] });
        return;
      }
      refuse(404, 0);
    });
  });
  discord.on('upgrade', (request, socket, head) => {
    sockets.handleUpgrade(request, socket, head, (client) => {
      sockets.emit('connection', client, request);
    });
  });
  await new Promise<void>((resolve) => {
    discord.listen(PORT, '127.0.0.1', resolve);
  });
});
afterAll(async () => {
  sockets.close();
  discord.closeAllConnections();
  await new Promise((resolve) => discord.close(resolve));
});
beforeEach(() => {
  postError = null;
  channelErrors.clear();
  rejectFiles = false;
});

const test = createAppTest({
  createServer: createSupportTestServer,
  config: {
    app: { publicOrigin: 'http://localhost', sampleData: true },
    auth: { secret: 'test-auth-secret-at-least-32-characters' },
    users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
    secrets: {
      keys: [
        {
          version: 1,
          key: 'c9f1a7e24b6d08f35e12ab7c4d9036e1f8a2c5b7d3e60f19a4c8b2e7d1f05a36',
        },
      ],
    },
    supportFeishu: { longConnection: false },
    slack: { socketMode: false },
    discord: { gateway: false, apiUrl: api },
  },
});

type TestApp = Parameters<typeof signIn>[0];
type Session = Awaited<ReturnType<typeof signIn>>;
type Body = Record<string, any>;

async function send(
  session: Session,
  method: string,
  path: string,
  body?: unknown,
): Promise<{ status: number; body: Body }> {
  const response = await session.fetch(path, {
    method,
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost',
      'Idempotency-Key': `${Date.now()}.${randomUUID()}`,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  return {
    status: response.status,
    body: (text ? JSON.parse(text) : undefined) as Body,
  };
}

async function person(
  testApp: TestApp,
  admin: Session,
  username: string,
  sets: string[],
): Promise<Session> {
  const credentials = {
    name: username,
    username,
    email: `${username}@example.test`,
    password: 'Support-test-123!',
  };
  const created = await send(admin, 'POST', '/users', {
    ...credentials,
    roleScopes: { app: sets },
  });
  expect(created.status).toBe(201);
  return signIn(testApp, { username, password: credentials.password });
}

let worlds = 0;

async function world(testApp: TestApp, app: { container: any }) {
  const n = ++worlds;
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const lead = await person(testApp, admin, `dclead${n}`, [
    'support-supervisor',
  ]);
  const agent = await person(testApp, admin, `dcagent${n}`, ['support-agent']);
  const company = (
    await send(lead, 'POST', '/companies', {
      name: `Discord 客户${n}`,
      ownerId: lead.user.id,
    })
  ).body.data as Body;
  const contact = (
    await send(lead, 'POST', '/contacts', {
      name: `Sam${n}`,
      companyId: company.id,
      email: `sam${n}@customer.test`,
    })
  ).body.data as Body;
  const saved = await send(lead, 'PUT', '/supportDiscord', {
    botToken: GOOD_TOKEN,
    staffRoleIds: [STAFF_ROLE],
    enabled: true,
  });
  expect(saved.status).toBe(200);
  const service = app.container.resolve(supportDiscordToken).channel();
  const channel = nextId();
  channels.set(channel, {
    name: `support-${n}`,
    type: 0,
    guild_id: GUILD,
  });
  const say = async (
    content: string,
    options: Partial<DiscordMessageEvent> = {},
  ): Promise<string> => {
    const id = options.id ?? nextId();
    await service.receive({
      id,
      channel_id: channel,
      guild_id: GUILD,
      type: 0,
      author: { id: CUSTOMER, username: 'sam', global_name: 'Sam Global' },
      member: { nick: 'Sam Nick', roles: [] },
      content,
      mentions: [],
      attachments: [],
      ...options,
    });
    await service.drain();
    return id;
  };
  const mentioning = { mentions: [{ id: BOT, username: 'support-bot' }] };
  const group = async (): Promise<Body> =>
    (
      (await send(lead, 'GET', '/supportDiscord/groups')).body.data as Body[]
    ).find(({ chatId }) => chatId === channel) as Body;
  const bind = async () => {
    const found = await group();
    const bound = await send(
      lead,
      'PUT',
      `/supportDiscord/groups/${found.id as string}/binding`,
      { companyId: company.id, contactId: contact.id },
    );
    expect(bound.status).toBe(200);
    await service.drain();
  };
  const open = async () => {
    await say(`<@${BOT}> set up`, mentioning);
    await bind();
    return say(`<@${BOT}> the printer is down`, mentioning);
  };
  const row = async (connection: any, where: string, id: string) =>
    (await connection.query
      .selectFrom('messagingInbound')
      .select([
        'platform as provider',
        'subjectId as ticketId',
        'state',
        'reason',
        'chatId',
      ])
      .where('messageId', '=', `${where}:${id}`)
      .executeTakeFirstOrThrow()) as Body;
  return {
    lead,
    agent,
    company,
    contact,
    service,
    channel,
    mentioning,
    say,
    group,
    bind,
    open,
    row,
  };
}

test('only who may manage it connects Discord; the token is checked, kept sealed and never comes back', async ({
  app,
  testApp,
  request,
  connection,
}) => {
  expect(findUndeclaredApiRoutes(app)).toEqual([]);
  for (const path of ['/supportDiscord', '/supportDiscord/groups'])
    expect((await request(path)).status).toBe(401);
  const w = await world(testApp, app);
  expect((await send(w.agent, 'GET', '/supportDiscord')).status).toBe(403);
  expect(
    (
      await send(w.agent, 'PUT', '/supportDiscord', {
        staffRoleIds: [],
        enabled: true,
      })
    ).status,
  ).toBe(403);
  const view = await send(w.lead, 'GET', '/supportDiscord');
  expect(view.body.data).toMatchObject({
    configured: true,
    botName: 'Support',
    staffRoleIds: [STAFF_ROLE],
  });
  const invite = new URL(view.body.data.inviteUrl as string);
  expect(invite.searchParams.get('client_id')).toBe(APPLICATION);
  expect(invite.searchParams.get('scope')).toBe('bot');
  expect(JSON.stringify(view.body)).not.toContain(GOOD_TOKEN);
  // The connection is support's row of `connections`, sealed there, and the same one the Connections page shows.
  const support = app.container.resolve(supportDiscordToken);
  const stored = await connection.query
    .selectFrom('connections')
    .select(['id', 'platform', 'secrets'])
    .executeTakeFirstOrThrow();
  expect(stored).toMatchObject({
    id: support.connectionId,
    platform: 'discord',
  });
  expect(String(stored.secrets)).not.toContain(GOOD_TOKEN);
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const listed = await send(admin, 'GET', '/connections');
  expect(listed.status).toBe(200);
  expect(listed.body.data).toEqual([
    expect.objectContaining({
      id: support.connectionId,
      platform: 'discord',
      enabled: true,
      settings: { staffRoleIds: [STAFF_ROLE] },
      secretsSet: ['botToken'],
    }),
  ]);
  expect(JSON.stringify(listed.body)).not.toContain(GOOD_TOKEN);
  const tested = await send(
    admin,
    'POST',
    `/connections/${support.connectionId}/test`,
  );
  expect(tested.status).toBe(200);
  expect(tested.body.data).toMatchObject({ state: 'succeeded' });
  expect(await support.serviceUserId()).toEqual(expect.any(String));

  const bad = await send(w.lead, 'PUT', '/supportDiscord', {
    botToken: 'discord-bad',
    staffRoleIds: [],
    enabled: true,
  });
  expect(bad.status).toBe(400);
  expect(bad.body.error).toMatchObject({
    reason: 'DISCORD_TOKEN_REFUSED',
    metadata: { code: '0' },
  });
  const noIntent = await send(w.lead, 'PUT', '/supportDiscord', {
    botToken: NO_INTENT_TOKEN,
    staffRoleIds: [],
    enabled: true,
  });
  expect(noIntent.status).toBe(400);
  expect(noIntent.body.error.reason).toBe('DISCORD_INTENT_MISSING');
  const badRole = await send(w.lead, 'PUT', '/supportDiscord', {
    staffRoleIds: ['staff'],
    enabled: true,
  });
  expect(badRole.status).toBe(400);
  // Left out, the saved one stays, and still works.
  expect(
    (
      await send(w.lead, 'PUT', '/supportDiscord', {
        staffRoleIds: [STAFF_ROLE],
        enabled: true,
      })
    ).status,
  ).toBe(200);

  // Disconnecting deletes the connection: the page asks for everything again, and only who may manage it does it.
  expect((await send(w.agent, 'DELETE', '/supportDiscord')).status).toBe(403);
  const channelAccount = () =>
    app.container.resolve(supportDiscordToken).serviceUserId();
  const originalAccount = await channelAccount();
  expect(originalAccount).toBeTruthy();
  const tryDelete = async () => {
    const response = await send(
      admin,
      'DELETE',
      `/users/${originalAccount}?confirm=true`,
    );
    expect(response.status).toBe(400);
    expect(response.body.error).toMatchObject({
      reason: 'SERVICE_ACCOUNT_IN_USE',
      status: 'INVALID_ARGUMENT',
      domain: 'users',
    });
    return response.body.error.message;
  };
  const message = await tryDelete();
  expect(message).toContain('after you disconnect');
  expect(message).toContain('when you reconnect');
  const disconnected = await send(w.lead, 'DELETE', '/supportDiscord');
  expect(disconnected.status).toBe(200);
  expect(disconnected.body.data).toMatchObject({
    configured: false,
    connection: { state: 'off' },
  });
  expect(
    (await send(w.lead, 'GET', '/supportDiscord')).body.data,
  ).toMatchObject({
    configured: false,
  });
  // Support keeps its id for the next connection; the bot goes but the account stays.
  expect(
    await connection.query.selectFrom('connections').select('id').execute(),
  ).toEqual([]);

  expect(await tryDelete()).toBe(message);
  expect(
    (
      await send(admin, 'PUT', '/users/me/preferences/i18n.locale', {
        value: 'zh-CN',
      })
    ).status,
  ).toBeLessThan(300);
  expect(await tryDelete()).toContain('重新连接时继续使用');
  await send(admin, 'DELETE', '/users/me/preferences/i18n.locale');
  expect(await channelAccount()).toBe(originalAccount);
  expect(
    (
      await send(w.lead, 'PUT', '/supportDiscord', {
        botToken: GOOD_TOKEN,
        staffRoleIds: [STAFF_ROLE],
        enabled: true,
      })
    ).status,
  ).toBe(200);
  expect(await channelAccount()).toBe(originalAccount);
});

test('a mention waits for a binding, then opens a ticket and a thread on that message; chatter is not stored', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  const stored = async () =>
    connection.query
      .selectFrom('messagingInbound')
      .select('id')
      .where('chatId', '=', w.channel)
      .execute();
  await w.say('just chatting');
  await w.say(`<@${BOT}> from a bot`, {
    ...w.mentioning,
    author: { id: '9', username: 'other', bot: true },
  });
  await w.say(`<@${BOT}> from a webhook`, {
    ...w.mentioning,
    webhook_id: '9',
  });
  await w.say(`<@${BOT}> joined`, { ...w.mentioning, type: 7 });
  await w.say(`<@${BOT}> privately`, {
    ...w.mentioning,
    guild_id: undefined,
  });
  expect(await stored()).toEqual([]);

  // Before the binding it is kept, and they are told in answer to that message, with no thread yet.
  const before = posted.length;
  const threadsBefore = started.length;
  const first = await w.say(`<@${BOT}> the printer is down`, w.mentioning);
  expect(await w.row(connection, w.channel, first)).toMatchObject({
    provider: 'discord',
    state: 'waiting',
    reason: 'GROUP_NOT_BOUND',
  });
  // Nothing is said in the group: whoever may bind it is told once, in their inbox, that it waits.
  expect(
    await connection.query
      .selectFrom('supportNotices')
      .select(['userId', 'targetPath'])
      .where('type', '=', 'channelGroupUnbound')
      .where('userId', '=', w.lead.user.id)
      .execute(),
  ).toEqual([
    { userId: w.lead.user.id, targetPath: '/channel-groups/discord' },
  ]);
  expect(posted.length).toBe(before);
  expect(started.length).toBe(threadsBefore);
  expect(await w.group()).toMatchObject({
    name: `Acme server #support-${String(channels.get(w.channel)?.name).slice(8)}`,
    waiting: 1,
  });

  // The same message delivered twice is one row.
  await w.say(`<@${BOT}> the printer is down`, { ...w.mentioning, id: first });
  expect(await stored()).toHaveLength(1);

  await w.bind();
  const { ticketId, state } = await w.row(connection, w.channel, first);
  expect(state).toBe('handled');
  const ticket = (await send(w.lead, 'GET', `/tickets/${ticketId}`)).body.data;
  expect(ticket).toMatchObject({
    title: 'the printer is down',
    source: 'discord',
    company: { id: w.company.id },
    // Under whoever asked, made a contact of the company by the name the channel gives them, not the group's default.
    contact: { name: 'Sam Nick' },
  });
  expect(ticket.contact.id).not.toBe(w.contact.id);
  // The ticket is theirs, so their words need no signature.
  expect(ticket.description).toBe('the printer is down');

  // The answer opens a thread on the message, named for the ticket, and goes in it.
  expect(started.at(-1)).toEqual({
    channel: w.channel,
    message: first,
    name: `#${ticket.number as number} the printer is down`,
  });
  expect(posted.at(-1)).toMatchObject({
    channel: first,
    allowed_mentions: { parse: [] },
  });
  expect(posted.at(-1)?.content).toContain(`#${ticket.number as number}`);
  expect(posted.at(-1)?.message_reference).toBeUndefined();
});

test('a mention inside an existing thread makes that thread the ticket’s, under its parent channel', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  await w.open();
  const thread = nextId();
  channels.set(thread, {
    name: 'a question',
    type: 11,
    guild_id: GUILD,
    parent_id: w.channel,
  });
  const threadsBefore = started.length;
  const id = await w.say(`<@${BOT}> in a thread`, {
    ...w.mentioning,
    channel_id: thread,
  });
  expect(await w.row(connection, thread, id)).toMatchObject({
    chatId: w.channel,
    state: 'handled',
  });
  expect(started.length).toBe(threadsBefore);
  expect(posted.at(-1)?.channel).toBe(thread);
});

test('a thread continues its ticket both ways, safely, and a colleague by role is not the customer', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  const root = await w.open();
  const { ticketId } = await w.row(connection, w.channel, root);
  const entries = async () =>
    (await send(w.lead, 'GET', `/tickets/${ticketId}/entries`)).body
      .data as Body[];

  // No mention needed in the ticket's thread; the text is read, not shown raw.
  await w.say(`ask <@${COLLEAGUE}> <:wave:123> in <#55>`, {
    channel_id: root,
    mentions: [
      { id: COLLEAGUE, username: 'pat', member: { nick: 'Pat Nick' } },
    ],
    attachments: [{ filename: 'A1' }],
  });
  const customer = (await entries()).find(
    (entry) => entry.type === 'customerMessage',
  )!;
  // The ticket's own contact, so unsigned.
  expect(customer.content).toMatch(/^ask @Pat Nick :wave: in #channel/u);
  expect(customer.content).toContain('ask @Pat Nick :wave: in #channel');
  expect(
    (await send(w.lead, 'GET', `/tickets/${ticketId}/imThread`)).body.data
      .refusedFiles,
  ).toContainEqual({
    entryId: customer.id,
    files: [{ name: 'A1', reason: 'FILE_NOT_FETCHED' }],
  });

  // Words in the channel outside the thread are not the ticket's.
  const count = (await entries()).length;
  await w.say('in the channel, no mention');
  expect((await entries()).length).toBe(count);

  // A reply goes into the thread, mentions nobody; a note stays here.
  const before = posted.length;
  await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
    type: 'reply',
    content: '**please check** @everyone',
    then: { transition: 'pause' },
  });
  await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
    type: 'note',
    content: 'secret',
  });
  await w.service.drain();
  expect(posted.length).toBe(before + 1);
  expect(posted.at(-1)).toMatchObject({
    channel: root,
    content: '**please check** @everyone',
    enforce_nonce: true,
    allowed_mentions: { parse: [] },
  });
  expect(posted.at(-1)?.nonce.length).toBeLessThanOrEqual(25);

  // Someone with a colleague's role is an internal note.
  await w.say('checking this now', {
    channel_id: root,
    author: { id: COLLEAGUE, username: 'pat' },
    member: { roles: [STAFF_ROLE] },
  });
  const note = (await entries()).find((entry) =>
    String(entry.content).includes('checking this now'),
  )!;
  // The customer read it in their group: the reply it is, not sent there again.
  expect(note).toMatchObject({ type: 'reply', customerVisible: true });
});

test('a long reply goes out in pieces Discord takes, and a failure is retried or told at once', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  const root = await w.open();
  const { ticketId } = await w.row(connection, w.channel, root);
  const before = posted.length;
  const words = 'word '.repeat(900).trim();
  await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
    type: 'reply',
    content: words,
  });
  await w.service.drain();
  const pieces = posted.slice(before);
  expect(pieces.length).toBe(3);
  expect(pieces.every(({ content }) => content.length <= 2000)).toBe(true);
  expect(pieces.map(({ content }) => content).join(' ')).toBe(words);
  expect(new Set(pieces.map(({ nonce }) => nonce)).size).toBe(3);

  const delivery = async () =>
    (await connection.query
      .selectFrom('messagingOutbound')
      .select(['id', 'state', 'attempts', 'lastError'])
      .where('subjectId', '=', ticketId)
      .where('kind', '=', 'reply')
      .orderBy('createdAt', 'desc')
      .executeTakeFirstOrThrow()) as Body;

  // Discord being unwell is tried again.
  postError = { status: 500, code: 0 };
  await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
    type: 'reply',
    content: 'second',
  });
  await w.service.drain();
  expect(await delivery()).toMatchObject({
    state: 'pending',
    attempts: 1,
    lastError: 'UNREACHABLE',
  });

  // No permission will not mend itself: failed now, and it can be sent again from the ticket.
  postError = { status: 403, code: 50013 };
  await connection.query
    .updateTable('messagingOutbound')
    .set({ nextAttemptAt: new Date() })
    .where('subjectId', '=', ticketId)
    .where('state', '=', 'pending')
    .execute();
  await w.service.drain();
  const failed = await delivery();
  expect(failed).toMatchObject({ state: 'failed', lastError: '50013' });
  postError = null;
  const retried = await send(
    w.lead,
    'POST',
    `/tickets/${ticketId}/imThread/deliveries/${failed.id as string}/retry`,
  );
  expect(retried.status).toBe(204);
  await w.service.drain();
  expect((await delivery()).state).toBe('sent');
});

test('channel and server lifecycle changes keep tickets and stop replies to removed channels', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  const root = await w.open();
  const { ticketId } = await w.row(connection, w.channel, root);
  const other = nextId();
  channels.set(other, { name: 'other', type: 0, guild_id: 'another-server' });
  await w.say('hello', { ...w.mentioning, channel_id: other });
  channels.get(w.channel)!.name = 'renamed';
  await w.service.lifecycle({ type: 'CHANNEL_UPDATE', id: w.channel });
  expect((await w.group()).name).toBe('Acme server #renamed');
  await w.service.lifecycle({
    type: 'GUILD_UPDATE',
    id: GUILD,
    name: 'New server',
  });
  expect((await w.group()).name).toBe('New server #renamed');
  await w.service.lifecycle({
    type: 'GUILD_DELETE',
    id: GUILD,
    unavailable: true,
  });
  expect(await w.group()).toBeDefined();
  channelErrors.set(other, { status: 403, code: 50001 });
  await w.service.lifecycle({ type: 'GUILD_DELETE', id: 'unrelated-server' });
  expect(await w.group()).toBeDefined();
  // A fresh Gateway snapshot restores ownership after a reconnect, without persisting new fields.
  w.service.disconnect();
  await w.service.lifecycle({
    type: 'GUILD_CREATE',
    id: GUILD,
    channels: [{ id: w.channel }],
  });
  await w.service.lifecycle({ type: 'GUILD_DELETE', id: GUILD });
  expect(await w.group()).toBeUndefined();
  const groups = (await send(w.lead, 'GET', '/supportDiscord/groups')).body
    .data as Body[];
  expect(groups.some(({ chatId }) => chatId === other)).toBe(true);
  expect((await send(w.lead, 'GET', `/tickets/${ticketId}`)).status).toBe(200);
  const before = posted.length;
  const reply = await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
    type: 'reply',
    content: 'hello',
  });
  expect(reply.status).toBe(400);
  expect(reply.body.error.reason).toBe('IM_GROUP_REMOVED');
  await w.service.drain();
  expect(posted.length).toBe(before);
  const beforeDelete = (await send(w.lead, 'GET', '/supportDiscord/groups'))
    .body.data as Body[];
  await w.service.lifecycle({ type: 'CHANNEL_DELETE', id: other });
  expect(
    (await send(w.lead, 'GET', '/supportDiscord/groups')).body.data,
  ).toEqual(beforeDelete.filter(({ chatId }) => chatId !== other));
  await w.service.lifecycle({ type: 'CHANNEL_DELETE', id: other });
});

test('Discord stores incoming files and sends replies with attachments, counting oversized and refused files', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  const root = await w.open();
  const { ticketId } = await w.row(connection, w.channel, root);
  const incoming = await w.say('screenshot', {
    channel_id: root,
    attachments: [
      {
        url: `${api}/v10/download/photo.png`,
        filename: 'photo.png',
        content_type: 'image/png',
        size: 4,
      },
      {
        url: 'https://evil.example.test/private',
        filename: 'bad.png',
        content_type: 'image/png',
        size: 4,
      },
      {
        url: `${api}/v10/download/photo.png`,
        filename: 'large.png',
        content_type: 'image/png',
        size: 1024 * 1024 * 1024,
      },
    ],
  });
  const message = await connection.query
    .selectFrom('messagingInbound')
    .select(['resultId as entryId', 'refusedFiles'])
    .where('messageId', '=', `${root}:${incoming}`)
    .executeTakeFirstOrThrow();
  expect(
    await connection.query
      .selectFrom('supportFiles')
      .select('filename')
      .where('ownerId', '=', message.entryId)
      .execute(),
  ).toEqual([{ filename: 'photo.png' }]);
  expect(message.refusedFiles).toEqual([
    { name: 'bad.png', reason: 'FILE_NOT_FETCHED' },
    { name: 'large.png', reason: 'FILE_TOO_LARGE' },
  ]);
  let file = await uploadSupportFile(
    w.lead,
    'guide.txt',
    new TextEncoder().encode('steps'),
    'text/plain',
  );
  const reply = () =>
    send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
      type: 'reply',
      content: 'read this',
      fileIds: [file],
    });
  expect((await reply()).status).toBe(201);
  await w.service.drain();
  expect(posted.at(-1)?.rawFiles).toContain('guide.txt');
  expect(posted.at(-1)?.rawFiles).toContain('steps');
  file = await uploadSupportFile(
    w.lead,
    'refused.txt',
    new TextEncoder().encode('steps'),
    'text/plain',
  );
  postError = { status: 403, code: 50013 };
  // Refuse multipart only, so the fallback words and missing-file note can still go.
  rejectFiles = true;
  postError = null;
  await reply();
  await w.service.drain();
  expect(posted.at(-1)?.content).toContain('1');
  expect(posted.at(-1)?.content).toMatch(/not sent|未发出/);
  rejectFiles = false;
  file = await uploadSupportFile(
    w.lead,
    'large.txt',
    new TextEncoder().encode('steps'),
    'text/plain',
  );
  await connection.query
    .updateTable('supportFiles')
    .set({ size: 11 * 1024 * 1024 })
    .where('id', '=', file)
    .execute();
  await reply();
  await w.service.drain();
  expect(posted.at(-1)?.rawFiles).toBeUndefined();
  expect(posted.at(-1)?.content).toContain('1');
});

test('a token kept from before connections is resealed into the connection at start, once', async ({
  app,
  connection,
}) => {
  const support = app.container.resolve(supportDiscordToken);
  const connections = app.container.resolve(connectionsToken);
  const id = support.connectionId;
  await connections.remove(id);
  // As `202612010300_move_support_discord_to_connections` leaves it: no secrets, the old sealed token beside it.
  await connections.create({
    id,
    platform: 'discord',
    name: 'Support',
    enabled: false,
    settings: { staffRoleIds: [] },
  });
  await connection.query
    .updateTable('supportDiscordConnections')
    .set({
      legacyBotToken: app.container
        .resolve(secretsServiceToken)
        .seal(GOOD_TOKEN, { purpose: 'support.discord', aad: ['default'] }),
    })
    .where('id', '=', id)
    .execute();
  await support.reconcile();
  expect((await connections.open(id))?.secrets).toEqual({
    botToken: GOOD_TOKEN,
  });
  const row = await connection.query
    .selectFrom('supportDiscordConnections')
    .select(['id', 'legacyBotToken'])
    .execute();
  expect(row).toEqual([{ id, legacyBotToken: null }]);
  await support.reconcile();
  expect(support.connectionId).toBe(id);
  await connections.remove(id);
});
