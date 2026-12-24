import { uploadSupportFile } from '../helpers/support-upload.js';
import { randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import type { Application } from '@nocobase/app-server/application';
import { findUndeclaredApiRoutes } from '@nocobase/app-server/router';
import { createAppTest } from '@nocobase/app-testing/server';
import { afterAll, beforeAll, beforeEach, expect } from 'vitest';

import { encrypt, signature } from '@nocobase/app-plugin-wechat/server';

import { connectionsInternalToken } from '../../packages/app-plugin-connections/server/providers/connections.js';
import { supportWechatToken } from '../../server/providers/support-wechat.js';
import { wechatWebhookRoutes } from '../../server/routes/support/wechat.js';
import { createSupportTestServer } from '../helpers/support-test-server.js';
import { FILES_COLLECTION } from '../../server/support/files.js';

// WeCom is played by a local server, and the callback is encrypted and signed with what settings hand out, so the real
// checks on the public address and the real requests are what is tested.
const CORP = 'wwcorp';
const SECRET = 'wechat-secret';
const OPEN_KF = 'wkACCOUNT';

const PORT = 51000 + Math.floor(Math.random() * 9000);
const base = `http://127.0.0.1:${PORT}/cgi-bin`;
let wecom: Server;

interface Sent {
  readonly touser: string;
  readonly open_kfid: string;
  readonly text: { content: string };
  readonly msgtype?: string;
}
const sent: Sent[] = [];
let queue: Record<string, unknown>[] = [];
let sendError: number | null = null;
let uploadError = false;
let mediaSendError = false;
let failNextText = false;
const mediaUploads: string[] = [];
const syncCalls: { cursor?: string; token?: string; open_kfid: string }[] = [];
let tokensIssued = 0;
let expireNextCall = false;
let expireNextMedia = false;

beforeAll(async () => {
  wecom = createServer((request, response) => {
    let raw = '';
    request.on('data', (chunk) => {
      raw += String(chunk);
    });
    request.on('end', () => {
      const url = new URL(request.url ?? '', base);
      const path = url.pathname.replace(/^\/cgi-bin/, '');
      const answer = (value: unknown) => {
        response.setHeader('content-type', 'application/json');
        response.end(JSON.stringify(value));
      };
      if (path === '/gettoken') {
        if (url.searchParams.get('corpsecret') !== SECRET) {
          answer({ errcode: 40001, errmsg: 'invalid credential' });
          return;
        }
        tokensIssued++;
        answer({
          errcode: 0,
          access_token: `t${tokensIssued}`,
          expires_in: 7200,
        });
        return;
      }
      if (expireNextCall) {
        expireNextCall = false;
        answer({ errcode: 42001, errmsg: 'expired' });
        return;
      }
      if (path === '/media/upload') {
        mediaUploads.push(raw);
        answer(
          uploadError
            ? { errcode: 40007, errmsg: 'refused' }
            : { errcode: 0, media_id: 'uploaded' },
        );
        return;
      }
      const body = (raw ? JSON.parse(raw) : {}) as Record<string, any>;
      if (path === '/kf/account/list') {
        answer({
          errcode: 0,
          account_list:
            body.offset === 0
              ? [{ open_kfid: OPEN_KF, name: 'Acme Help' }]
              : [],
        });
        return;
      }
      if (path === '/kf/add_contact_way') {
        answer({
          errcode: 0,
          url: `https://work.weixin.qq.com/kf/${body.open_kfid as string}`,
        });
        return;
      }
      if (path === '/kf/customer/batchget') {
        answer({
          errcode: 0,
          customer_list: [
            { nickname: `nick-${body.external_userid_list[0] as string}` },
          ],
        });
        return;
      }
      if (path === '/kf/sync_msg') {
        syncCalls.push(body as (typeof syncCalls)[number]);
        // Two pages, to prove the cursor is followed by has_more, not by an empty list.
        const page = queue;
        queue = [];
        answer({
          errcode: 0,
          next_cursor: `cursor-${syncCalls.length}`,
          has_more: page.length ? 1 : 0,
          msg_list: page,
        });
        return;
      }
      if (path === '/kf/send_msg') {
        if (body.msgtype === 'text' && failNextText) {
          failNextText = false;
          answer({ errcode: -1, errmsg: 'busy' });
          return;
        }
        if (body.msgtype !== 'text' && mediaSendError) {
          answer({ errcode: 95018, errmsg: 'refused' });
          return;
        }
        if (sendError) {
          answer({ errcode: sendError, errmsg: 'refused' });
          return;
        }
        sent.push(body as Sent);
        answer({ errcode: 0, msgid: `sent-${sent.length}` });
        return;
      }
      if (path === '/media/get') {
        if (expireNextMedia) {
          expireNextMedia = false;
          answer({ errcode: 42001, errmsg: 'access_token expired' });
          return;
        }
        if (url.searchParams.get('media_id') === 'gone') {
          answer({ errcode: 40007, errmsg: 'invalid media_id' });
          return;
        }
        response.setHeader('content-type', 'image/png');
        response.setHeader(
          'content-disposition',
          'attachment; filename="photo.png"',
        );
        response.end(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
        return;
      }
      answer({ errcode: 404, errmsg: 'unknown' });
    });
  });
  await new Promise<void>((resolve) => {
    wecom.listen(PORT, '127.0.0.1', resolve);
  });
});
afterAll(async () => {
  wecom.closeAllConnections();
  await new Promise((resolve) => wecom.close(resolve));
});
beforeEach(() => {
  sendError = null;
  queue = [];
  uploadError = false;
  mediaSendError = false;
  failNextText = false;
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
    slack: { socketMode: false },
    discord: { gateway: false },
    wechat: { apiBase: base, schedule: false },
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
): Promise<{ status: number; body: Body; headers: Headers }> {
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
    headers: response.headers,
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
let clock = 0;

async function world(testApp: TestApp, app: { container: any }) {
  const n = ++worlds;
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const lead = await person(testApp, admin, `wclead${n}`, [
    'support-supervisor',
  ]);
  const agent = await person(testApp, admin, `wcagent${n}`, ['support-agent']);
  const company = (
    await send(lead, 'POST', '/companies', {
      name: `WeChat 客户${n}`,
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
  const saved = await send(lead, 'PUT', '/supportWechat', {
    corpId: CORP,
    appSecret: SECRET,
    locale: 'en-US',
    enabled: true,
  });
  expect(saved.status).toBe(200);
  // Messages must postdate the connection, even when database setup took a long time.
  clock = Math.max(clock, Math.floor(Date.now() / 1000));
  const answered = await send(lead, 'GET', '/supportWechat/callbackSetup');
  expect(answered.headers.get('cache-control')).toBe('private, no-store');
  const setup = answered.body.data as {
    path: string;
    token: string;
    encodingAesKey: string;
  };
  const service = app.container.resolve(supportWechatToken).channel();
  const routes = await wechatWebhookRoutes.createRouter(
    app as unknown as Application,
  );
  const customer = `wm-customer-${n}`;
  const chatId = `${OPEN_KF}:${customer}`;
  const callback = (
    inner: string,
    options: { corp?: string; signature?: string; timestamp?: string } = {},
  ) => {
    const encrypted = encrypt(
      setup.encodingAesKey,
      inner,
      options.corp ?? CORP,
    );
    const timestamp =
      options.timestamp ?? String(Math.floor(Date.now() / 1000));
    const query = new URLSearchParams({
      msg_signature:
        options.signature ??
        signature(setup.token, timestamp, '200', encrypted),
      timestamp,
      nonce: '200',
    });
    return routes.request(`/webhooks/wechat?${query.toString()}`, {
      method: 'POST',
      body: `<xml><ToUserName><![CDATA[${CORP}]]></ToUserName><Encrypt><![CDATA[${encrypted}]]></Encrypt></xml>`,
    });
  };
  const textMessage = (
    content: string,
    overrides: Record<string, unknown> = {},
  ) => ({
    msgid: `m-${randomUUID()}`,
    open_kfid: OPEN_KF,
    external_userid: customer,
    send_time: ++clock,
    origin: 3,
    msgtype: 'text',
    text: { content },
    ...overrides,
  });
  /** What WeCom's callback sets off: fetching, then handling. */
  const deliver = async (...messages: Record<string, unknown>[]) => {
    queue = messages;
    await service.sync(OPEN_KF, 'callback-token');
    await service.drain();
  };
  const group = async (): Promise<Body> =>
    (
      (await send(lead, 'GET', '/supportWechat/groups')).body.data as Body[]
    ).find(({ chatId: id }) => id === chatId) as Body;
  const bind = async () => {
    const found = await group();
    const bound = await send(
      lead,
      'PUT',
      `/supportWechat/groups/${found.id as string}/binding`,
      { companyId: company.id, contactId: contact.id },
    );
    expect(bound.status).toBe(200);
    await service.drain();
  };
  const row = async (connection: any, msgid: string) =>
    (await connection.query
      .selectFrom('messagingInbound')
      .select([
        'platform as provider',
        'subjectId as ticketId',
        'state',
        'reason',
        'chatId',
        'refusedFiles',
      ])
      .where('messageId', '=', msgid)
      .executeTakeFirstOrThrow()) as Body;
  const open = async (connection: any) => {
    const first = textMessage('the printer is down');
    await deliver(first);
    await bind();
    return str((await row(connection, first.msgid)).ticketId);
  };
  return {
    lead,
    agent,
    company,
    contact,
    setup,
    service,
    routes,
    customer,
    chatId,
    callback,
    textMessage,
    deliver,
    group,
    bind,
    row,
    open,
  };
}

const str = (value: unknown): string =>
  typeof value === 'string' ? value : '';

test('only who may manage it connects WeChat; the sign-in is checked and the secret never comes back', async ({
  app,
  testApp,
  request,
  connection,
}) => {
  expect(findUndeclaredApiRoutes(app)).toEqual([]);
  for (const path of [
    '/supportWechat',
    '/supportWechat/groups',
    '/supportWechat/callbackSetup',
    '/supportWechat/accounts',
  ])
    expect((await request(path)).status).toBe(401);
  const w = await world(testApp, app);
  expect((await send(w.agent, 'GET', '/supportWechat')).status).toBe(403);
  expect(
    (await send(w.agent, 'GET', '/supportWechat/callbackSetup')).status,
  ).toBe(403);
  const view = await send(w.lead, 'GET', '/supportWechat');
  expect(view.body.data).toMatchObject({
    configured: true,
    corpId: CORP,
    enabled: true,
    locale: 'en-US',
  });
  expect(JSON.stringify(view.body)).not.toContain(SECRET);
  // The connection is a row of `connections`, its secrets sealed together.
  const stored = await connection.query
    .selectFrom('connections')
    .select(['platform', 'secrets', 'settings'])
    .where('platform', '=', 'wechat')
    .executeTakeFirstOrThrow();
  expect(String(stored.secrets)).not.toContain(SECRET);
  expect(String(stored.secrets)).not.toContain(w.setup.token);
  expect(String(stored.secrets)).not.toContain(w.setup.encodingAesKey);
  expect(stored.settings).toMatchObject({ corpId: CORP });
  expect(w.setup.path).toMatch(/\/webhooks\/wechat$/);
  expect(w.setup.encodingAesKey).toHaveLength(43);

  const input = { corpId: CORP, locale: 'en-US', enabled: true };
  const bad = await send(w.lead, 'PUT', '/supportWechat', {
    ...input,
    appSecret: 'wrong',
  });
  expect(bad.status).toBe(400);
  expect(bad.body.error).toMatchObject({
    reason: 'WECHAT_REFUSED',
    metadata: { code: '40001' },
  });
  // Saving again keeps what was pasted into WeCom's console.
  expect((await send(w.lead, 'PUT', '/supportWechat', input)).status).toBe(200);
  expect(
    (await send(w.lead, 'GET', '/supportWechat/callbackSetup')).body.data,
  ).toEqual(w.setup);

  const accounts = await send(w.lead, 'GET', '/supportWechat/accounts');
  expect(accounts.body.data).toEqual([
    { openKfId: OPEN_KF, name: 'Acme Help' },
  ]);
  const link = await send(
    w.lead,
    'POST',
    `/supportWechat/accounts/${OPEN_KF}/link`,
  );
  expect(link.body.data.url).toContain(OPEN_KF);
  expect(
    (await send(w.agent, 'POST', `/supportWechat/accounts/${OPEN_KF}/link`))
      .status,
  ).toBe(403);

  // Disconnecting deletes the connection: the page asks for everything again, and only who may manage it does it.
  expect((await send(w.agent, 'DELETE', '/supportWechat')).status).toBe(403);
  const channelAccount = () =>
    app.container.resolve(supportWechatToken).serviceUserId();
  const originalAccount = await channelAccount();
  expect(originalAccount).toBeTruthy();
  const disconnected = await send(w.lead, 'DELETE', '/supportWechat');
  expect(disconnected.status).toBe(200);
  expect(disconnected.body.data).toMatchObject({
    configured: false,
    connection: { state: 'off' },
  });
  expect((await send(w.lead, 'GET', '/supportWechat')).body.data).toMatchObject(
    {
      configured: false,
    },
  );
  expect(await channelAccount()).toBe(originalAccount);
  expect(
    (
      await send(w.lead, 'PUT', '/supportWechat', {
        corpId: CORP,
        appSecret: SECRET,
        locale: 'en-US',
        enabled: true,
      })
    ).status,
  ).toBe(200);
  expect(await channelAccount()).toBe(originalAccount);
});

test('the public address answers WeCom’s check and keeps nothing it cannot prove', async ({
  app,
  testApp,
}) => {
  const w = await world(testApp, app);
  const echo = encrypt(w.setup.encodingAesKey, 'echo-123', CORP);
  const now = Math.floor(Date.now() / 1000);
  const stale = String(now - 301);
  const check = (timestamp: string, given?: string) =>
    w.routes.request(
      `/webhooks/wechat?${new URLSearchParams({
        msg_signature: given ?? signature(w.setup.token, timestamp, '2', echo),
        timestamp,
        nonce: '2',
        echostr: echo,
      }).toString()}`,
    );
  const good = await check(String(now));
  expect(good.status).toBe(200);
  expect(await good.text()).toBe('echo-123');
  expect((await check(String(now), '0'.repeat(40))).status).toBe(403);
  expect((await check(stale)).status).toBe(403);

  const event = `<xml><MsgType>event</MsgType><Event>kf_msg_or_event</Event><Token>tk</Token><OpenKfId>${OPEN_KF}</OpenKfId></xml>`;
  const before = syncCalls.length;
  expect((await w.callback(event, { timestamp: stale })).status).toBe(401);
  expect((await w.callback(event, { signature: '0'.repeat(40) })).status).toBe(
    401,
  );
  // Signed properly by someone who has the token, but encrypted for another enterprise.
  expect((await w.callback(event, { corp: 'other' })).status).toBe(401);
  expect(
    (
      await w.routes.request('/webhooks/wechat?msg_signature=x', {
        method: 'POST',
        body: 'not xml',
      })
    ).status,
  ).toBe(401);
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(syncCalls.length).toBe(before);

  // The genuine one is kept in the connection's inbox and answered at once; handling it fetches with its token.
  expect((await w.callback(event)).status).toBe(200);
  expect(syncCalls.length).toBe(before);
  await app.container.resolve(connectionsInternalToken).drain();
  expect(syncCalls.slice(before).map(({ token }) => token)).toContain('tk');
  expect(
    (await send(w.lead, 'GET', '/supportWechat')).body.data.lastCallbackAt,
  ).not.toBeNull();
});

test('a customer waits for a binding, then a ticket opens, continues and is answered', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  const first = w.textMessage('the printer is down');
  const old = w.textMessage('from before connecting', { send_time: 1000 });
  const fromClient = w.textMessage('a receptionist wrote this', {
    origin: 5,
    servicer_userid: 'staff',
  });
  const before = sent.length;
  await w.deliver(old, fromClient, first);
  expect(await w.row(connection, first.msgid)).toMatchObject({
    provider: 'wechat',
    state: 'waiting',
    reason: 'GROUP_NOT_BOUND',
    chatId: w.chatId,
  });
  for (const skipped of [old, fromClient])
    expect(
      await connection.query
        .selectFrom('messagingInbound')
        .select('id')
        .where('messageId', '=', skipped.msgid)
        .executeTakeFirst(),
    ).toBeUndefined();
  // They are told, in the account they wrote to.
  expect(sent.slice(before)).toEqual([
    expect.objectContaining({ touser: w.customer, open_kfid: OPEN_KF }),
  ]);
  expect(await w.group()).toMatchObject({
    name: `nick-${w.customer}`,
    waiting: 1,
  });

  // WeCom can hand the same message over twice.
  await w.deliver(first);
  expect(
    await connection.query
      .selectFrom('messagingInbound')
      .select('id')
      .where('chatId', '=', w.chatId)
      .execute(),
  ).toHaveLength(1);

  await w.bind();
  const { ticketId, state } = await w.row(connection, first.msgid);
  expect(state).toBe('handled');
  const ticket = (await send(w.lead, 'GET', `/tickets/${ticketId as string}`))
    .body.data;
  expect(ticket).toMatchObject({
    source: 'wechat',
    title: 'the printer is down',
    company: { id: w.company.id },
    contact: { id: w.contact.id },
  });
  expect(sent.at(-1)?.text.content).toContain(`#${ticket.number as number}`);

  // No binding needed again; the same ticket continues, and its file is kept.
  const photo = w.textMessage('', {
    msgtype: 'image',
    text: undefined,
    image: { media_id: 'photo-1' },
  });
  // The access token expires just before the photo is read: it is asked for anew, and the photo kept.
  expireNextMedia = true;
  await w.deliver(w.textMessage('here is a photo'), photo);
  expect(expireNextMedia).toBe(false);
  const entries = (
    await send(w.lead, 'GET', `/tickets/${ticketId as string}/entries`)
  ).body.data as Body[];
  expect(
    entries.some((entry) => String(entry.content).includes('here is a photo')),
  ).toBe(true);
  expect((await w.row(connection, photo.msgid)).ticketId).toBe(ticketId);
  const files = await connection.query
    .selectFrom(FILES_COLLECTION)
    .select('filename')
    .where('ownerType', '=', 'ticketEntry')
    .where('filename', '=', 'photo.png')
    .execute();
  expect(files.length).toBeGreaterThan(0);

  // A reply goes back as plain text; a file WeCom no longer has does not stop the message.
  const gone = w.textMessage('', {
    msgtype: 'file',
    text: undefined,
    file: { media_id: 'gone' },
  });
  await w.deliver(gone);
  // The ticket says a file came that could not be fetched, rather than nothing at all.
  const missed = await w.row(connection, gone.msgid);
  expect(missed).toMatchObject({ state: 'handled', ticketId });
  expect(JSON.stringify(missed.refusedFiles)).toContain('FILE_NOT_FETCHED');
  await send(w.lead, 'POST', `/tickets/${ticketId as string}/entries`, {
    type: 'reply',
    content: '**please** see [the guide](https://e.test)',
  });
  await w.service.drain();
  expect(sent.at(-1)).toMatchObject({
    touser: w.customer,
    open_kfid: OPEN_KF,
    text: { content: 'please see the guide (https://e.test)' },
  });
  // The cursor is kept, and asked for next time.
  const cursor = await connection.query
    .selectFrom('wechatCursors')
    .select('cursor')
    .where('openKfId', '=', OPEN_KF)
    .executeTakeFirstOrThrow();
  await w.deliver();
  expect(syncCalls.at(-1)?.cursor).toBe(cursor.cursor);
});

test('WeChat’s rules are kept: five messages, 48 hours, a long reply counts as several, and a later failure tells a person', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  const ticketId = await w.open(connection);
  const thread = async () =>
    (await send(w.lead, 'GET', `/tickets/${ticketId}/imThread`)).body
      .data as Body;
  const reply = async (content: string) => {
    const saved = await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
      type: 'reply',
      content,
    });
    expect(saved.status).toBe(201);
    await w.service.drain();
  };
  const latest = async () =>
    (await connection.query
      .selectFrom('messagingOutbound')
      .select(['id', 'state', 'lastError', 'sentMessageId'])
      .where('subjectId', '=', ticketId)
      .where('kind', '=', 'reply')
      .orderBy('createdAt', 'desc')
      .executeTakeFirstOrThrow()) as Body;

  // The note that it was waiting and the acknowledgement used two of five.
  expect(await thread()).toMatchObject({
    replyWindowHours: 48,
    replyWindowOpen: true,
    replyMessagesLeft: 3,
  });

  // A reply over 2,048 bytes takes as many messages as it needs.
  const before = sent.length;
  await reply('好'.repeat(1000));
  expect(sent.length).toBe(before + 2);
  expect((await thread()).replyMessagesLeft).toBe(1);
  await reply('one');
  expect((await thread()).replyMessagesLeft).toBe(0);

  // A sixth is not even tried, and is failed at once.
  const atLimit = sent.length;
  await reply('three');
  expect(sent.length).toBe(atLimit);
  expect(await latest()).toMatchObject({
    state: 'failed',
    lastError: 'TOO_MANY_MESSAGES',
  });

  // Their writing again opens it up.
  await w.deliver(w.textMessage('still there?'));
  expect((await thread()).replyMessagesLeft).toBe(5);

  // WeCom took a message, and later says it did not arrive.
  await reply('four');
  const taken = await latest();
  expect(taken.state).toBe('sent');
  await w.deliver({
    msgid: `event-${randomUUID()}`,
    origin: 4,
    msgtype: 'event',
    send_time: ++clock,
    event: {
      event_type: 'msg_send_fail',
      open_kfid: OPEN_KF,
      external_userid: w.customer,
      fail_msgid: taken.sentMessageId,
      fail_type: 4,
    },
  });
  expect(await latest()).toMatchObject({
    state: 'failed',
    lastError: 'wechat_fail_4',
  });

  // Busy is tried again; a refusal is not.
  sendError = -1;
  await reply('five');
  expect((await latest()).state).toBe('pending');
  await connection.query
    .updateTable('messagingOutbound')
    .set({ state: 'sent', nextAttemptAt: null })
    .where('subjectId', '=', ticketId)
    .where('state', '=', 'pending')
    .execute();
  sendError = 95018;
  await reply('six');
  expect(await latest()).toMatchObject({ state: 'failed', lastError: '95018' });
  sendError = null;

  // Past 48 hours it is not tried.
  await connection.query
    .updateTable('messagingInbound')
    .set({ createdAt: new Date(Date.now() - 49 * 60 * 60_000) })
    .where('chatId', '=', w.chatId)
    .execute();
  const late = sent.length;
  await reply('seven');
  expect(sent.length).toBe(late);
  expect(await latest()).toMatchObject({
    state: 'failed',
    lastError: 'WINDOW_CLOSED',
  });
  expect((await thread()).replyWindowOpen).toBe(false);
});

test('a token WeCom has dropped is asked for anew', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  const ticketId = await w.open(connection);
  const issued = tokensIssued;
  expireNextCall = true;
  await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
    type: 'reply',
    content: 'after renewal',
  });
  await w.service.drain();
  expect(tokensIssued).toBe(issued + 1);
  expect(sent.at(-1)?.text.content).toBe('after renewal');
});

test('WeChat gives the body quota priority, counts files as messages, and folds media failures into the body', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  const ticketId = await w.open(connection);
  const files = await Promise.all(
    ['one', 'two', 'three'].map((name) =>
      uploadSupportFile(
        w.lead,
        `${name}.txt`,
        new TextEncoder().encode('guide'),
        'text/plain',
      ),
    ),
  );
  const reply = async (ids: string[]) => {
    expect(
      (
        await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
          type: 'reply',
          content: 'read this',
          fileIds: ids,
        })
      ).status,
    ).toBe(201);
    await w.service.drain();
  };
  // The waiting notice and acknowledgement left three slots. The body keeps one, so two files fit.
  const before = sent.length;
  await reply(files);
  expect(sent.slice(before).map(({ msgtype }) => msgtype)).toEqual([
    'file',
    'file',
    'text',
  ]);
  expect(sent.at(-1)?.text.content).toContain('read this');
  expect(sent.at(-1)?.text.content).toMatch(
    /1.*(?:not sent|未发出)|(?:not sent|未发出).*1/,
  );
  expect(
    (await send(w.lead, 'GET', `/tickets/${ticketId}/imThread`)).body.data
      .replyMessagesLeft,
  ).toBe(0);
  await w.deliver(w.textMessage('again'));
  mediaSendError = true;
  const failedBefore = sent.length;
  await reply([
    await uploadSupportFile(
      w.lead,
      'refused.txt',
      new TextEncoder().encode('guide'),
      'text/plain',
    ),
  ]);
  expect(sent.slice(failedBefore).map(({ msgtype }) => msgtype)).toEqual([
    'text',
  ]);
  expect(sent.at(-1)?.text.content).toContain('1');
  expect(
    (await send(w.lead, 'GET', `/tickets/${ticketId}/imThread`)).body.data
      .replyMessagesLeft,
  ).toBe(4);
  mediaSendError = false;
  uploadError = true;
  await reply([
    await uploadSupportFile(
      w.lead,
      'upload-refused.txt',
      new TextEncoder().encode('guide'),
      'text/plain',
    ),
  ]);
  expect(sent.at(-1)?.text.content).toContain('1');
  uploadError = false;
  const large = await uploadSupportFile(
    w.lead,
    'large.txt',
    new TextEncoder().encode('guide'),
    'text/plain',
  );
  await connection.query
    .updateTable('supportFiles')
    .set({ size: 21 * 1024 * 1024 })
    .where('id', '=', large)
    .execute();
  const uploadsBefore = mediaUploads.length;
  await reply([large]);
  expect(mediaUploads.length).toBe(uploadsBefore);
  expect(sent.at(-1)?.text.content).toContain('1');
});

test('WeChat retries an unsent body without repeating its already sent image or resetting quota', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  const ticketId = await w.open(connection);
  await w.deliver(w.textMessage('new window'));
  const image = await uploadSupportFile(
    w.lead,
    'photo.png',
    new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
    'image/png',
  );
  failNextText = true;
  const before = sent.length;
  expect(
    (
      await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
        type: 'reply',
        content: 'screenshot',
        fileIds: [image],
      })
    ).status,
  ).toBe(201);
  await w.service.drain();
  expect(sent.slice(before).map(({ msgtype }) => msgtype)).toEqual(['image']);
  expect(
    await connection.query
      .selectFrom('messagingOutbound')
      .where('subjectId', '=', ticketId)
      .where('state', '=', 'pending')
      .value('payload'),
  ).toMatchObject({
    fileIds: [image],
    wechatProgress: { done: [image], textDone: 0 },
  });
  expect(
    (await send(w.lead, 'GET', `/tickets/${ticketId}/imThread`)).body.data
      .replyMessagesLeft,
  ).toBe(4);
  await connection.query
    .updateTable('messagingOutbound')
    .set({ nextAttemptAt: new Date(0) })
    .where('subjectId', '=', ticketId)
    .where('state', '=', 'pending')
    .execute();
  await w.service.drain();
  expect(sent.slice(before).map(({ msgtype }) => msgtype)).toEqual([
    'image',
    'text',
  ]);
  expect(
    (await send(w.lead, 'GET', `/tickets/${ticketId}/imThread`)).body.data
      .replyMessagesLeft,
  ).toBe(3);
});

test('WeCom continues a merged ticket only while its destination can reopen', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  const source = await w.open(connection);
  const created = await send(w.lead, 'POST', '/tickets', {
    companyId: w.company.id,
    contactId: w.contact.id,
    title: 'Printer repair',
  });
  expect(created.status).toBe(201);
  const targetId = created.body.data.id;
  expect(
    (await send(w.lead, 'POST', `/tickets/${source}/merge`, { targetId }))
      .status,
  ).toBe(200);
  const follow = w.textMessage('Still broken');
  await w.deliver(follow);
  expect((await w.row(connection, follow.msgid)).ticketId).toBe(targetId);
  const target = (await send(w.lead, 'GET', `/tickets/${targetId}`)).body.data;
  expect(
    (
      await send(w.lead, 'POST', `/lifecycles/tickets/${targetId}/fire`, {
        transition: 'complete',
        requestId: randomUUID(),
        expectVersion: target.version,
      })
    ).status,
  ).toBe(200);
  await connection.query
    .updateTable('tickets')
    .set({ completedAt: new Date(Date.now() - 365 * 86400000) })
    .where('id', '=', targetId)
    .execute();
  const later = w.textMessage('A new issue');
  await w.deliver(later);
  const opened = await w.row(connection, later.msgid);
  expect(opened.state).toBe('handled');
  expect(opened.ticketId).toBeTruthy();
  expect([source, targetId]).not.toContain(opened.ticketId);
});
