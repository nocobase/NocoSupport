import { randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { findUndeclaredApiRoutes } from '@nocobase/app-server/router';
import { createAppTest } from '@nocobase/app-testing/server';
import { afterAll, beforeAll, beforeEach, expect } from 'vitest';
import { WebSocketServer, type WebSocket } from 'ws';

import {
  SlackGateway,
  type SlackMessageEvent,
} from '@nocobase/app-plugin-slack/server';

import { supportSlackToken } from '../../server/providers/support-slack.js';
import { createSupportTestServer } from '../helpers/support-test-server.js';

// Slack is played by a local server, so the official SDKs' real requests are what is tested, the Socket Mode connection
// included.
const BOT = 'UBOT';
const OWN_TEAM = 'TOURS';
const CUSTOMER_TEAM = 'TCUSTOMER';
const GOOD_BOT = 'xoxb-good';
const GOOD_APP = 'xapp-good';

const PORT = 51000 + Math.floor(Math.random() * 9000);
const base = `http://127.0.0.1:${PORT}/api/`;
let slack: Server;
let sockets: WebSocketServer;
interface Posted {
  readonly channel: string;
  readonly thread_ts: string;
  readonly markdown_text: string;
}
const posted: Posted[] = [];
let postError: string | null = null;
/** The files uploaded into threads, as `files.completeUploadExternal` was told them. */
const uploaded: { channel_id: string; thread_ts: string; files: string }[] = [];
let uploadError: string | null = null;
/** A customer's file Slack serves at `files/<id>/<name>` to the bot token. */
const FILE_BYTES = 'export failed at row 10001';
const PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44,
  0x52,
]);
const channels = new Map<string, { name: string; external: boolean }>();

beforeAll(async () => {
  sockets = new WebSocketServer({ noServer: true });
  slack = createServer((request, response) => {
    let raw = '';
    request.on('data', (chunk) => {
      raw += String(chunk);
    });
    request.on('end', () => {
      const method = (request.url ?? '').replace(/^\/api\//, '').split('?')[0];
      // Some methods are asked with their arguments in the address rather than the body.
      const body = Object.fromEntries([
        ...new URLSearchParams((request.url ?? '').split('?')[1] ?? ''),
        ...new URLSearchParams(raw),
      ]) as Record<string, string>;
      const token = (request.headers.authorization ?? '').replace(
        'Bearer ',
        '',
      );
      const answer = (value: unknown) => {
        response.setHeader('content-type', 'application/json');
        response.end(JSON.stringify(value));
      };
      // The address a file is uploaded to, which Slack gave out and takes without a token.
      if ((request.url ?? '').startsWith('/upload/')) {
        response.end('OK');
        return;
      }
      if (method === 'apps.connections.open') {
        answer(
          token === GOOD_APP
            ? { ok: true, url: `ws://127.0.0.1:${PORT}/socket` }
            : { ok: false, error: 'invalid_auth' },
        );
        return;
      }
      if (token !== GOOD_BOT) {
        answer({ ok: false, error: 'invalid_auth' });
        return;
      }
      if (method === 'auth.test') {
        answer({
          ok: true,
          user_id: BOT,
          user: 'support-bot',
          team_id: OWN_TEAM,
          team: 'Our team',
        });
        return;
      }
      if (method === 'conversations.info') {
        const found = channels.get(body.channel);
        answer({
          ok: true,
          channel: { name: found?.name, is_ext_shared: found?.external },
        });
        return;
      }
      if (method === 'users.info') {
        answer({
          ok: true,
          user: { profile: { display_name: `name-${body.user}` } },
        });
        return;
      }
      // A customer's file, fetched with the bot token as Slack serves it.
      if (method.startsWith('files/')) {
        const image = method.endsWith('.png');
        response.setHeader('content-type', image ? 'image/png' : 'text/plain');
        response.end(image ? PNG : FILE_BYTES);
        return;
      }
      // A file shared from another workspace comes with its id alone: its name, type and address are looked up.
      if (method === 'files.info') {
        answer(
          body.file === 'F3'
            ? {
                ok: true,
                file: {
                  id: 'F3',
                  name: 'screen.png',
                  mimetype: 'image/png',
                  url_private_download: `http://127.0.0.1:${PORT}/api/files/F3/screen.png`,
                },
              }
            : { ok: false, error: 'file_not_found' },
        );
        return;
      }
      if (method === 'files.getUploadURLExternal') {
        if (uploadError) {
          answer({ ok: false, error: uploadError });
          return;
        }
        answer({
          ok: true,
          upload_url: `http://127.0.0.1:${PORT}/upload/${body.filename}`,
          file_id: `F-${body.filename}`,
        });
        return;
      }
      if (method === 'files.completeUploadExternal') {
        uploaded.push(body as unknown as (typeof uploaded)[number]);
        answer({ ok: true, files: [] });
        return;
      }
      if (method === 'chat.postMessage') {
        if (postError) {
          answer({ ok: false, error: postError });
          return;
        }
        posted.push(body as unknown as Posted);
        answer({ ok: true, ts: `${Date.now()}.000100` });
        return;
      }
      answer({ ok: false, error: 'unknown_method' });
    });
  });
  slack.on('upgrade', (request, socket, head) => {
    sockets.handleUpgrade(request, socket, head, (client) => {
      sockets.emit('connection', client, request);
    });
  });
  await new Promise<void>((resolve) => {
    slack.listen(PORT, '127.0.0.1', resolve);
  });
});
afterAll(async () => {
  sockets.close();
  slack.closeAllConnections();
  await new Promise((resolve) => slack.close(resolve));
});
beforeEach(() => {
  postError = null;
  uploadError = null;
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
    feishu: { longConnection: false },
    slack: { socketMode: false, apiUrl: base },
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
let clock = 1700000000;

async function world(testApp: TestApp, app: { container: any }) {
  const n = ++worlds;
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const lead = await person(testApp, admin, `sklead${n}`, [
    'support-supervisor',
  ]);
  const agent = await person(testApp, admin, `skagent${n}`, ['support-agent']);
  const company = (
    await send(lead, 'POST', '/companies', {
      name: `Slack 客户${n}`,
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
  const saved = await send(lead, 'PUT', '/supportSlack', {
    botToken: GOOD_BOT,
    appToken: GOOD_APP,
    enabled: true,
  });
  expect(saved.status).toBe(200);
  const service = app.container.resolve(supportSlackToken).channel();
  const channel = `C${n}`;
  channels.set(channel, { name: `support-${n}`, external: true });
  const say = async (
    text: string,
    options: Partial<SlackMessageEvent> = {},
  ): Promise<string> => {
    const ts = options.ts ?? `${++clock}.000100`;
    await service.receive({
      type: 'message',
      channel,
      channel_type: 'channel',
      user: 'UCUSTOMER',
      team: CUSTOMER_TEAM,
      user_team: CUSTOMER_TEAM,
      ts,
      text,
      ...options,
    });
    await service.drain();
    return ts;
  };
  const group = async (): Promise<Body> =>
    (
      (await send(lead, 'GET', '/supportSlack/groups')).body.data as Body[]
    ).find(({ chatId }) => chatId === channel) as Body;
  const bind = async () => {
    const found = await group();
    const bound = await send(
      lead,
      'PUT',
      `/supportSlack/groups/${found.id as string}/binding`,
      { companyId: company.id, contactId: contact.id },
    );
    expect(bound.status).toBe(200);
    await service.drain();
  };
  const open = async () => {
    await say(`<@${BOT}> set up`);
    await bind();
    const ts = await say(`<@${BOT}> the printer is down`);
    return ts;
  };
  const row = async (connection: any, ts: string) =>
    (await connection.query
      .selectFrom('messagingInbound')
      .select([
        'platform as provider',
        'subjectId as ticketId',
        'resultId as entryId',
        'state',
        'reason',
        'senderId',
      ])
      .where('messageId', '=', `${channel}:${ts}`)
      .executeTakeFirstOrThrow()) as Body;
  return {
    lead,
    agent,
    company,
    contact,
    service,
    channel,
    say,
    group,
    bind,
    open,
    row,
  };
}

test('only who may manage it connects Slack; each token is checked and neither comes back', async ({
  app,
  testApp,
  request,
  connection,
}) => {
  expect(findUndeclaredApiRoutes(app)).toEqual([]);
  for (const path of ['/supportSlack', '/supportSlack/groups'])
    expect((await request(path)).status).toBe(401);
  const w = await world(testApp, app);
  expect((await send(w.agent, 'GET', '/supportSlack')).status).toBe(403);
  const view = await send(w.lead, 'GET', '/supportSlack');
  expect(view.body.data).toMatchObject({
    configured: true,
    botName: 'support-bot',
    teamName: 'Our team',
  });
  expect(JSON.stringify(view.body)).not.toContain('xoxb');
  // Kept sealed in support's row of `connections`, never as given.
  const stored = await connection.query
    .selectFrom('connections')
    .select(['secrets', 'identity'])
    .where('platform', '=', 'slack')
    .executeTakeFirstOrThrow();
  expect(String(stored.secrets)).not.toContain(GOOD_BOT);
  expect(String(stored.secrets)).not.toContain(GOOD_APP);
  expect(stored.identity).toMatchObject({
    userId: BOT,
    teamId: OWN_TEAM,
  });

  const badBot = await send(w.lead, 'PUT', '/supportSlack', {
    botToken: 'xoxb-bad',
    enabled: true,
  });
  expect(badBot.status).toBe(400);
  expect(badBot.body.error).toMatchObject({
    reason: 'SLACK_CREDENTIALS_REFUSED',
    metadata: { code: 'invalid_auth', field: 'botToken' },
  });
  const badApp = await send(w.lead, 'PUT', '/supportSlack', {
    appToken: 'xapp-bad',
    enabled: true,
  });
  expect(badApp.body.error.metadata.field).toBe('appToken');
  // Left out, the saved ones stay, and still work.
  expect(
    (await send(w.lead, 'PUT', '/supportSlack', { enabled: true })).status,
  ).toBe(200);

  // Disconnecting deletes the connection: the page asks for everything again, and only who may manage it does it.
  expect((await send(w.agent, 'DELETE', '/supportSlack')).status).toBe(403);
  const channelAccount = () =>
    app.container.resolve(supportSlackToken).serviceUserId();
  const originalAccount = await channelAccount();
  expect(originalAccount).toBeTruthy();
  const disconnected = await send(w.lead, 'DELETE', '/supportSlack');
  expect(disconnected.status).toBe(200);
  expect(disconnected.body.data).toMatchObject({
    configured: false,
    connection: { state: 'off' },
  });
  expect((await send(w.lead, 'GET', '/supportSlack')).body.data).toMatchObject({
    configured: false,
  });
  expect(await channelAccount()).toBe(originalAccount);
  expect(
    (
      await send(w.lead, 'PUT', '/supportSlack', {
        botToken: GOOD_BOT,
        appToken: GOOD_APP,
        enabled: true,
      })
    ).status,
  ).toBe(200);
  expect(await channelAccount()).toBe(originalAccount);
});

test('a mention opens a ticket once, however it arrives; chatter, bots and edits are not stored', async ({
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
  await w.say(`<@${BOT}> from a bot`, { bot_id: 'B1' });
  await w.say(`<@${BOT}> edited`, { subtype: 'message_changed' });
  await w.say('elsewhere', { thread_ts: '1.1' });
  await w.say(`<@${BOT}> privately`, { channel_type: 'im' });
  expect(await stored()).toEqual([]);

  // Before the binding it is kept, and they are told.
  const before = posted.length;
  const first = await w.say(`<@${BOT}> the printer is down`);
  expect(await w.row(connection, first)).toMatchObject({
    provider: 'slack',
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
  ).toEqual([{ userId: w.lead.user.id, targetPath: '/channel-groups/slack' }]);
  expect(posted.length).toBe(before);
  expect(await w.group()).toMatchObject({
    name: `support-${w.channel.slice(1)}`,
    external: true,
    waiting: 1,
  });

  // Slack sends a mention as a message and as a mention: one row.
  await w.say(`<@${BOT}> the printer is down`, {
    ts: first,
    type: 'app_mention',
  });
  expect(await stored()).toHaveLength(1);

  await w.bind();
  const { ticketId, state } = await w.row(connection, first);
  expect(state).toBe('handled');
  const ticket = (await send(w.lead, 'GET', `/tickets/${ticketId}`)).body.data;
  expect(ticket).toMatchObject({
    title: 'the printer is down',
    source: 'slack',
    company: { id: w.company.id },
    // Under whoever asked, made a contact of the company by the name the channel gives them, not the group's default.
    contact: { name: 'name-UCUSTOMER' },
  });
  expect(ticket.contact.id).not.toBe(w.contact.id);
  // The ticket is theirs, so their words need no signature.
  expect(ticket.description).toBe('the printer is down');
});

test('a channel shows as soon as the bot joins it, to be bound before anyone mentions it, as a Feishu group does', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  // Not shared yet: the customer is invited once it is bound.
  channels.set(w.channel, {
    name: `support-${w.channel.slice(1)}`,
    external: false,
  });
  // Someone else joining is nothing to it.
  await w.say('', {
    subtype: 'channel_join',
    user: 'USOMEONE',
    team: OWN_TEAM,
    user_team: OWN_TEAM,
  });
  expect(await w.group()).toBeUndefined();

  // The bot joining: the channel is listed, with nothing waiting, and whoever may bind it is told once.
  await w.say('', {
    subtype: 'channel_join',
    user: BOT,
    team: OWN_TEAM,
    user_team: OWN_TEAM,
  });
  expect(await w.group()).toMatchObject({
    name: `support-${w.channel.slice(1)}`,
    external: false,
    company: null,
    waiting: 0,
  });
  expect(
    await connection.query
      .selectFrom('messagingInbound')
      .select('id')
      .where('chatId', '=', w.channel)
      .execute(),
  ).toEqual([]);
  expect(
    await connection.query
      .selectFrom('supportNotices')
      .select(['userId', 'targetPath'])
      .where('type', '=', 'channelGroupUnbound')
      .where('userId', '=', w.lead.user.id)
      .execute(),
  ).toEqual([{ userId: w.lead.user.id, targetPath: '/channel-groups/slack' }]);

  // Bound first, then shared: the customer joining from their own workspace makes it a shared channel, so our own
  // people in it count as colleagues.
  await w.bind();
  await w.say('', { subtype: 'channel_join', user: 'UCUSTOMER' });
  expect(await w.group()).toMatchObject({ external: true });
  // The first mention opens its ticket at once.
  const first = await w.say(`<@${BOT}> the printer is down`);
  expect(await w.row(connection, first)).toMatchObject({ state: 'handled' });
});

test('a channel renamed takes its new name; the bot removed, or the channel archived or deleted, takes it off the list', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  const ts = await w.open();
  const { ticketId } = await w.row(connection, ts);
  await w.service.channelChanged({
    type: 'channel_rename',
    channel: { id: w.channel, name: 'acme-renamed' },
  });
  expect(await w.group()).toMatchObject({ name: 'acme-renamed' });

  await w.service.channelChanged({ type: 'channel_left', channel: w.channel });
  expect(await w.group()).toBeUndefined();
  // The ticket stays, with its timeline.
  expect((await send(w.lead, 'GET', `/tickets/${ticketId}`)).status).toBe(200);

  // Added again, it comes back unbound; archived or deleted, it goes again.
  await w.say('', {
    subtype: 'channel_join',
    user: BOT,
    team: OWN_TEAM,
    user_team: OWN_TEAM,
  });
  expect(await w.group()).toMatchObject({ company: null });
  for (const type of ['group_archive', 'channel_deleted'] as const) {
    await w.service.channelChanged({ type, channel: w.channel });
    expect(await w.group()).toBeUndefined();
    await w.say('', {
      subtype: 'channel_join',
      user: BOT,
      team: OWN_TEAM,
      user_team: OWN_TEAM,
    });
  }
});

test('files cross both ways: a customer’s are kept on the ticket, a reply’s are uploaded into the thread after its words', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  await w.say('', {
    subtype: 'channel_join',
    user: BOT,
    team: OWN_TEAM,
    user_team: OWN_TEAM,
  });
  await w.bind();
  // A customer's file comes with the message: downloaded with the bot token, kept on the ticket, with no note.
  const ts = await w.say(`<@${BOT}> the export fails, log attached`, {
    subtype: 'file_share',
    files: [
      {
        id: 'F1',
        name: 'export.log',
        mimetype: 'text/plain',
        size: FILE_BYTES.length,
        url_private_download: `http://127.0.0.1:${PORT}/api/files/F1/export.log`,
      },
    ],
  });
  const { ticketId } = await w.row(connection, ts);
  const ticket = (await send(w.lead, 'GET', `/tickets/${ticketId}`)).body.data;
  expect(ticket.description).toBe('the export fails, log attached');
  expect(
    await connection.query
      .selectFrom('supportFiles')
      .select(['filename', 'mimeType', 'size'])
      .where('ownerType', '=', 'ticket')
      .where('ownerId', '=', ticketId)
      .execute(),
  ).toEqual([
    {
      filename: 'export.log',
      mimeType: 'text/plain',
      size: String(FILE_BYTES.length),
    },
  ]);

  // One that cannot be fetched stays in the channel, said so in the words.
  const lost = await w.say('one more', {
    thread_ts: ts,
    subtype: 'file_share',
    files: [{ id: 'F2', name: 'gone.png', mimetype: 'image/png' }],
  });
  expect(
    (
      await connection.query
        .selectFrom('ticketEntries')
        .select('content')
        .where('id', '=', (await w.row(connection, lost)).entryId)
        .executeTakeFirstOrThrow()
    ).content,
  ).toBe('one more\n[附件未同步，请到频道里查看]');

  // From another workspace (Slack Connect) a file comes as its id alone: looked up, kept under its own name.
  const shared = await w.say('from our side', {
    thread_ts: ts,
    subtype: 'file_share',
    files: [{ id: 'F3' }],
  });
  expect(
    await connection.query
      .selectFrom('supportFiles')
      .select(['filename'])
      .where('ownerType', '=', 'ticketEntry')
      .where('ownerId', '=', (await w.row(connection, shared)).entryId)
      .execute(),
  ).toEqual([{ filename: 'screen.png' }]);

  // A reply's file is uploaded into the thread, after its words.
  const upload = async (name: string): Promise<string> => {
    const form = new FormData();
    form.append(
      'file',
      new File([new TextEncoder().encode('steps')], name, {
        type: 'text/plain',
      }),
    );
    const stored = await w.lead.fetch('/supportFiles/uploadOne', {
      method: 'POST',
      headers: { origin: 'http://localhost' },
      body: form,
    });
    expect(stored.status).toBe(201);
    return ((await stored.json()) as Body).data.record.id as string;
  };
  const fileId = await upload('steps.txt');
  const before = posted.length;
  const replied = await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
    type: 'reply',
    content: `Try these steps [steps.txt](attachment://${fileId})`,
    fileIds: [fileId],
  });
  expect(replied.status).toBe(201);
  await w.service.drain();
  expect(
    posted.slice(before).map(({ markdown_text }) => markdown_text),
  ).toEqual(['Try these steps steps.txt']);
  expect(uploaded.at(-1)).toMatchObject({
    channel_id: w.channel,
    thread_ts: ts,
  });
  expect(JSON.parse(uploaded.at(-1)!.files)).toEqual([
    expect.objectContaining({ title: 'steps.txt' }),
  ]);

  // Refused by Slack (no files:write, say): the words go, and the thread is told the file did not.
  uploadError = 'missing_scope';
  const after = posted.length;
  const again = await upload('again.txt');
  expect(
    (
      await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
        type: 'reply',
        content: 'Here it is again',
        fileIds: [again],
      })
    ).status,
  ).toBe(201);
  await w.service.drain();
  const out = posted.slice(after).map(({ markdown_text }) => markdown_text);
  expect(out[0]).toBe('Here it is again');
  expect(out).toHaveLength(2);
});

test('a channel registered before it was shared is marked shared when someone from another workspace speaks', async ({
  app,
  testApp,
}) => {
  const w = await world(testApp, app);
  channels.set(w.channel, {
    name: `support-${w.channel.slice(1)}`,
    external: false,
  });
  await w.say('', {
    subtype: 'channel_join',
    user: BOT,
    team: OWN_TEAM,
    user_team: OWN_TEAM,
  });
  expect(await w.group()).toMatchObject({ external: false });
  // Our own people mentioning it leave it as it is.
  await w.say(`<@${BOT}> a note`, {
    user: 'UCOLLEAGUE',
    team: OWN_TEAM,
    user_team: OWN_TEAM,
  });
  expect(await w.group()).toMatchObject({ external: false });
  await w.say(`<@${BOT}> the printer is down`);
  expect(await w.group()).toMatchObject({ external: true });
});

test('a thread continues its ticket both ways, in Markdown, and our own colleagues are not the customer', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  const root = await w.open();
  const { ticketId } = await w.row(connection, root);
  const entries = async () =>
    (await send(w.lead, 'GET', `/tickets/${ticketId}/entries`)).body
      .data as Body[];

  // No mention needed in the ticket's thread; the text is read, not shown raw.
  await w.say(
    'see <https://example.test|the log> &amp; ask <@UOTHER> in <#C9|ops>',
    { thread_ts: root, files: [{ id: 'F1' }], subtype: 'file_share' },
  );
  const customer = (await entries()).find(
    (entry) => entry.type === 'customerMessage',
  )!;
  // The ticket's own contact, so unsigned.
  expect(customer.content.startsWith('see the log')).toBe(true);
  expect(customer.content).toContain(
    'see the log (https://example.test) & ask @name-UOTHER in #ops',
  );
  // Written for the team, in its working language (Chinese unless set otherwise).
  expect(customer.content).toContain('附件未同步');

  // A reply goes back into the thread, in Markdown; a note stays here.
  const before = posted.length;
  await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
    type: 'reply',
    content: '**please check**',
    then: { transition: 'pause' },
  });
  await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
    type: 'note',
    content: 'internal',
  });
  await w.service.drain();
  expect(posted.length).toBe(before + 1);
  expect(posted.at(-1)).toMatchObject({
    channel: w.channel,
    thread_ts: root,
    markdown_text: '**please check**',
  });
  // Our own bot's reply coming back is not a customer's message.
  const count = (await entries()).length;
  await w.say('**please check**', { thread_ts: root, bot_id: 'B1' });
  expect((await entries()).length).toBe(count);

  // A colleague in the shared channel is noted, not the customer, and the ticket stays waiting.
  await w.say('we are on it', {
    thread_ts: root,
    user: 'UOURS',
    user_team: OWN_TEAM,
    team: OWN_TEAM,
  });
  const note = (await entries()).find(
    (entry) => entry.content === 'we are on it',
  )!;
  // The customer read it in their group: the reply it is, not sent there again.
  expect(note).toMatchObject({ type: 'reply', customerVisible: true });
  expect(
    (await send(w.lead, 'GET', `/tickets/${ticketId}`)).body.data.status,
  ).toBe('paused');

  // The customer answering resumes it.
  await w.say('it is X100', { thread_ts: root });
  expect(
    (await send(w.lead, 'GET', `/tickets/${ticketId}`)).body.data.status,
  ).toBe('open');
});

test('a reply Slack refuses is retried, tells the owner, and shows on the ticket; Feishu’s rows are kept apart', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  const root = await w.open();
  const { ticketId } = await w.row(connection, root);
  const version = (await send(w.lead, 'GET', `/tickets/${ticketId}`)).body.data
    .version as number;
  await send(w.lead, 'PATCH', `/tickets/${ticketId}`, {
    version,
    ownerId: w.lead.user.id,
  });
  postError = 'not_in_channel';
  await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
    type: 'reply',
    content: 'cannot be sent',
  });
  await w.service.drain();
  const row = () =>
    connection.query
      .selectFrom('messagingOutbound')
      .selectAll()
      .where('subjectId', '=', ticketId)
      .where('kind', '=', 'reply')
      .executeTakeFirstOrThrow();
  let delivery = await row();
  expect(delivery).toMatchObject({
    platform: 'slack',
    state: 'pending',
    attempts: 1,
    lastError: 'not_in_channel',
  });
  for (let attempt = 2; attempt <= 5; attempt += 1) {
    await connection.query
      .updateTable('messagingOutbound')
      .set({ nextAttemptAt: new Date(Date.now() - 1000) })
      .where('id', '=', delivery.id as string)
      .execute();
    await w.service.drain();
  }
  delivery = await row();
  expect(delivery).toMatchObject({ state: 'failed', attempts: 5 });
  expect(
    await connection.query
      .selectFrom('supportNotices')
      .select('type')
      .where('factKey', '=', `ticketReplyUndelivered:${delivery.id as string}`)
      .execute(),
  ).toEqual([{ type: 'ticketReplyUndelivered' }]);
  const panel = await send(w.lead, 'GET', `/tickets/${ticketId}/imThread`);
  expect(panel.body.data).toMatchObject({
    group: { name: `support-${w.channel.slice(1)}` },
    // Beside the confirmation its creation was sent.
    deliveries: expect.arrayContaining([
      expect.objectContaining({
        kind: 'reply',
        state: 'failed',
        error: 'not_in_channel',
      }),
    ]),
  });

  postError = null;
  const before = posted.length;
  const retried = await send(
    w.lead,
    'POST',
    `/tickets/${ticketId}/imThread/deliveries/${delivery.id as string}/retry`,
  );
  expect(retried.status).toBe(204);
  await w.service.drain();
  expect(posted.length).toBe(before + 1);

  // Feishu's groups do not list Slack's channels.
  const feishu = await send(w.lead, 'GET', '/supportFeishu/groups');
  expect(
    (feishu.body.data as Body[]).some(({ chatId }) => chatId === w.channel),
  ).toBe(false);
  const group = await w.group();
  expect(
    (
      await send(
        w.lead,
        'PUT',
        `/supportFeishu/groups/${group.id as string}/binding`,
        { companyId: w.company.id, contactId: w.contact.id },
      )
    ).status,
  ).toBe(404);
});

test('the Socket Mode connection hands events over and acknowledges them once stored', async () => {
  const gateway = new SlackGateway(
    { botToken: GOOD_BOT, appToken: GOOD_APP },
    base,
  );
  const received: SlackMessageEvent[] = [];
  const changed: string[] = [];
  const acks: string[] = [];
  const connected = new Promise<WebSocket>((resolve) => {
    sockets.once('connection', (client: WebSocket) => {
      client.on('message', (data: Buffer) => {
        const message = JSON.parse(String(data)) as { envelope_id?: string };
        if (message.envelope_id) acks.push(message.envelope_id);
      });
      client.send(
        JSON.stringify({ type: 'hello', connection_info: { app_id: 'A1' } }),
      );
      resolve(client);
    });
  });
  const ready = new Promise<void>((resolve) => {
    const close = gateway.connect({
      onEvent: (event) => {
        received.push(event);
        return Promise.resolve();
      },
      onChannelEvent: (event) => {
        changed.push(event.type);
        return Promise.resolve();
      },
      onReady: resolve,
      onError: () => undefined,
    });
    closers.push(close);
  });
  const client = await connected;
  await ready;
  for (const [id, type] of [
    ['env-1', 'message'],
    ['env-2', 'app_mention'],
    ['env-3', 'group_left'],
  ])
    client.send(
      JSON.stringify({
        type: 'events_api',
        envelope_id: id,
        accepts_response_payload: false,
        payload: {
          type: 'event_callback',
          event: { type, channel: 'C1', user: 'U1', ts: '1.1', text: 'hello' },
        },
      }),
    );
  await expect
    .poll(() => acks, { timeout: 5000 })
    .toEqual(['env-1', 'env-2', 'env-3']);
  expect(received.map(({ type }) => type)).toEqual(['message', 'app_mention']);
  // A channel's own events go to their own handler.
  expect(changed).toEqual(['group_left']);
  closers.splice(0).forEach((close) => {
    close();
  });
});

const closers: (() => void)[] = [];
