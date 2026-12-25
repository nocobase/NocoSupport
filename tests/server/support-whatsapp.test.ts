import { uploadSupportFile } from '../helpers/support-upload.js';
import { createHash, createHmac, randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { connectionsToken } from '@nocobase/app-plugin-connections/server';
import type { Application } from '@nocobase/app-server/application';
import { secretsServiceToken } from '@nocobase/app-server/secrets';
import { findUndeclaredApiRoutes } from '@nocobase/app-server/router';
import { createAppTest } from '@nocobase/app-testing/server';
import type { Knex } from 'knex';
import { afterAll, beforeAll, beforeEach, expect } from 'vitest';

import { connectionsInternalToken } from '../../packages/app-plugin-connections/server/providers/connections.js';
import { supportWhatsappToken } from '../../server/providers/support-whatsapp.js';
import { whatsappWebhookRoutes } from '../../server/routes/support/whatsapp.js';
import { createSupportTestServer } from '../helpers/support-test-server.js';

// Meta is played by a local server, and deliveries go through the real webhook route with real signatures.
const NUMBER = '1000000001';
const TOKEN = 'good-token';
const SECRET = 'app-secret';
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');

const PORT = 42000 + Math.floor(Math.random() * 8000);
const graph = `http://127.0.0.1:${PORT}/graph`;
let meta: Server;
interface Sent {
  readonly to: string;
  readonly text: string;
}
const sent: Sent[] = [];
const sentMedia: Record<string, any>[] = [];
let mediaError = false;
let failMediaFilename: string | null = null;
const mediaUploads: string[] = [];
const sentTemplates: Record<string, any>[] = [];
const WABA = '2000000002';
const META_TEMPLATES = [
  {
    id: 't-positional',
    name: 'order_update',
    language: 'en_US',
    category: 'UTILITY',
    status: 'APPROVED',
    components: [
      { type: 'HEADER', format: 'TEXT', text: 'Update' },
      { type: 'BODY', text: 'Hi {{1}}, ticket {{2}} is {{2}} ready' },
      { type: 'FOOTER', text: 'Acme' },
    ],
  },
  {
    id: 't-named',
    name: 'follow_up',
    language: 'zh_CN',
    category: 'UTILITY',
    status: 'APPROVED',
    parameter_format: 'NAMED',
    components: [{ type: 'BODY', text: '{{first_name}} 你好' }],
  },
  {
    id: 't-plain',
    name: 'plain',
    language: 'en_US',
    category: 'UTILITY',
    status: 'APPROVED',
    components: [{ type: 'BODY', text: 'We tried to reach you.' }],
  },
  {
    id: 't-marketing',
    name: 'promo',
    language: 'en_US',
    category: 'MARKETING',
    status: 'APPROVED',
    components: [{ type: 'BODY', text: 'Sale' }],
  },
  {
    id: 't-pending',
    name: 'waiting',
    language: 'en_US',
    category: 'UTILITY',
    status: 'PENDING',
    components: [{ type: 'BODY', text: 'Soon' }],
  },
  {
    id: 't-image',
    name: 'picture',
    language: 'en_US',
    category: 'UTILITY',
    status: 'APPROVED',
    components: [
      { type: 'HEADER', format: 'IMAGE' },
      { type: 'BODY', text: 'Look' },
    ],
  },
  {
    id: 't-button',
    name: 'tracked',
    language: 'en_US',
    category: 'UTILITY',
    status: 'APPROVED',
    components: [
      { type: 'BODY', text: 'Track' },
      {
        type: 'BUTTONS',
        buttons: [{ type: 'URL', text: 'Open', url: 'https://a.test/{{1}}' }],
      },
    ],
  },
];
let sendError: { status: number; code: number } | null = null;

beforeAll(async () => {
  meta = createServer((request, response) => {
    let raw = '';
    request.on('data', (chunk) => {
      raw += String(chunk);
    });
    request.on('end', () => {
      const path = (request.url ?? '').split('?')[0].replace('/graph', '');
      const answer = (status: number, body: unknown) => {
        response.statusCode = status;
        response.setHeader('content-type', 'application/json');
        response.end(JSON.stringify(body));
      };
      if (request.headers.authorization !== `Bearer ${TOKEN}`) {
        answer(401, { error: { code: 190 } });
        return;
      }
      if (path === `/${NUMBER}` && request.method === 'GET') {
        answer(200, {
          display_phone_number: '+1 555 0100',
          verified_name: 'Acme Support',
        });
        return;
      }
      if (path === `/${WABA}/message_templates`) {
        // Two pages, so following the cursor is what finds the rest.
        const query = new URL(request.url ?? '', 'http://x').searchParams;
        answer(
          200,
          query.get('after')
            ? { data: META_TEMPLATES.slice(2), paging: { cursors: {} } }
            : {
                data: META_TEMPLATES.slice(0, 2),
                paging: { cursors: { after: 'next' }, next: 'more' },
              },
        );
        return;
      }
      if (path === `/${NUMBER}/media`) {
        mediaUploads.push(raw);
        if (failMediaFilename && raw.includes(failMediaFilename)) {
          failMediaFilename = null;
          answer(503, { error: { code: 131000 } });
          return;
        }
        if (mediaError) {
          answer(400, { error: { code: 131053 } });
          return;
        }
        answer(200, { id: 'uploaded-media' });
        return;
      }
      if (path === `/${NUMBER}/messages`) {
        if (sendError) {
          answer(sendError.status, { error: { code: sendError.code } });
          return;
        }
        const body = JSON.parse(raw) as {
          to: string;
          type: string;
          text: { body: string };
        };
        if (body.type === 'template') {
          sentTemplates.push(body);
          answer(200, {
            messages: [{ id: `wamid.tpl.${sentTemplates.length}` }],
          });
          return;
        }
        if (body.type === 'image' || body.type === 'document') {
          sentMedia.push(body);
          answer(200, {
            messages: [{ id: `wamid.media.${sentMedia.length}` }],
          });
          return;
        }
        sent.push({ to: body.to, text: body.text.body });
        answer(200, { messages: [{ id: `wamid.out.${sent.length}` }] });
        return;
      }
      if (path === '/file.png') {
        response.setHeader('content-type', 'image/png');
        response.end(PNG);
        return;
      }
      if (path === '/media-1') {
        answer(200, { url: `${graph}/file.png`, mime_type: 'image/png' });
        return;
      }
      if (path === '/big.pdf') {
        // 21 MiB, past the 20 MB a received file may be.
        response.setHeader('content-type', 'application/pdf');
        response.end(Buffer.alloc(21 * 1024 * 1024));
        return;
      }
      if (path === '/media-big') {
        answer(200, { url: `${graph}/big.pdf`, mime_type: 'application/pdf' });
        return;
      }
      answer(404, { error: { code: 803 } });
    });
  });
  await new Promise<void>((resolve) => {
    meta.listen(PORT, '127.0.0.1', resolve);
  });
});
afterAll(async () => {
  await new Promise((resolve) => meta.close(resolve));
});
beforeEach(() => {
  sendError = null;
  mediaError = false;
  failMediaFilename = null;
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
    whatsapp: { graphBase: graph, templateSyncMinutes: 0 },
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
let messages = 0;

const sign = (body: string) =>
  `sha256=${createHmac('sha256', SECRET).update(body).digest('hex')}`;

function delivery(
  items: readonly Record<string, unknown>[],
  options: { number?: string; name?: string } = {},
) {
  return {
    object: 'whatsapp_business_account',
    entry: [
      {
        changes: [
          {
            field: 'messages',
            value: {
              metadata: { phone_number_id: options.number ?? NUMBER },
              contacts: options.name
                ? [{ profile: { name: options.name } }]
                : [],
              messages: items,
            },
          },
        ],
      },
    ],
  };
}

const textMessage = (from: string, body: string, id?: string) => ({
  id: id ?? `wamid.in.${++messages}`,
  from,
  timestamp: String(Math.floor(Date.now() / 1000)),
  type: 'text',
  text: { body },
});

async function world(testApp: TestApp, app: { container: any }) {
  const n = ++worlds;
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const lead = await person(testApp, admin, `walead${n}`, [
    'support-supervisor',
  ]);
  const agent = await person(testApp, admin, `waagent${n}`, ['support-agent']);
  const company = (
    await send(lead, 'POST', '/companies', {
      name: `WhatsApp 客户${n}`,
      ownerId: lead.user.id,
    })
  ).body.data as Body;
  // Numbers of their own for each test, so one's conversations do not meet another's.
  const local = `1391000${String(1000 + n)}`;
  const waId = `86${local}`;
  const contact = (
    await send(lead, 'POST', '/contacts', {
      name: `Wang${n}`,
      companyId: company.id,
      phone: local,
    })
  ).body.data as Body;
  const saved = await send(lead, 'PUT', '/supportWhatsapp', {
    phoneNumberId: NUMBER,
    accessToken: TOKEN,
    appSecret: SECRET,
    locale: 'zh-CN',
    enabled: true,
  });
  expect(saved.status).toBe(200);
  const support = app.container.resolve(supportWhatsappToken);
  const service = support.channel();
  const routes = await whatsappWebhookRoutes.createRouter(
    app as unknown as Application,
  );
  const deliver = async (payload: unknown, signature?: string) => {
    const text = JSON.stringify(payload);
    const response = await routes.request('/webhooks/whatsapp', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(signature === ''
          ? {}
          : { 'x-hub-signature-256': signature ?? sign(text) }),
      },
      body: text,
    });
    // What the old address took waits in the connection's webhook inbox until the next drain.
    await app.container.resolve(connectionsInternalToken).drain();
    // Recreating a connection replaces the channel that owns the in-flight delivery.
    await support.channel().drain();
    return response;
  };
  return {
    admin,
    lead,
    agent,
    company,
    contact,
    waId,
    support,
    service,
    routes,
    deliver,
  };
}

const messageRow = async (connection: any, messageId: string) =>
  (await connection.query
    .selectFrom('messagingInbound')
    .select(['subjectId as ticketId', 'resultId as entryId', 'state', 'reason'])
    .where('messageId', '=', messageId)
    .executeTakeFirstOrThrow()) as Body;

test('only who may manage it connects WhatsApp; Meta checks the token, and the tokens do not come back', async ({
  app,
  testApp,
  request,
  connection,
}) => {
  expect(findUndeclaredApiRoutes(app)).toEqual([]);
  expect((await request('/supportWhatsapp')).status).toBe(401);
  const w = await world(testApp, app);
  expect((await send(w.agent, 'GET', '/supportWhatsapp')).status).toBe(403);
  expect(
    (await send(w.agent, 'GET', '/supportWhatsapp/webhookSetup')).status,
  ).toBe(403);
  const view = await send(w.lead, 'GET', '/supportWhatsapp');
  expect(view.body.data).toMatchObject({
    configured: true,
    phoneNumberId: NUMBER,
    displayPhone: '+1 555 0100',
    displayName: 'Acme Support',
    locale: 'zh-CN',
  });
  expect(JSON.stringify(view.body)).not.toContain(TOKEN);
  // The number is support's row of `connections`, its secrets sealed there.
  const stored = await connection.query
    .selectFrom('connections')
    .select(['platform', 'secrets'])
    .where('id', '=', w.support.connectionId)
    .executeTakeFirstOrThrow();
  expect(stored.platform).toBe('whatsapp');
  expect(String(stored.secrets)).not.toContain(TOKEN);
  expect(String(stored.secrets)).not.toContain(SECRET);

  const refused = await send(w.lead, 'PUT', '/supportWhatsapp', {
    phoneNumberId: NUMBER,
    accessToken: 'bad-token',
    locale: 'zh-CN',
    enabled: true,
  });
  expect(refused.status).toBe(400);
  expect(refused.body.error).toMatchObject({
    reason: 'WHATSAPP_CREDENTIALS_REFUSED',
    metadata: { code: 'http_401' },
  });

  // Meta's check passes only with the token made here, and a delivery only with the app secret's signature.
  const setup = await send(w.lead, 'GET', '/supportWhatsapp/webhookSetup');
  expect(setup.headers.get('cache-control')).toBe('private, no-store');
  expect(setup.body.data.path).toContain('/webhooks/whatsapp');
  const check = (token: string) =>
    w.routes.request(
      `/webhooks/whatsapp?hub.mode=subscribe&hub.challenge=4242&hub.verify_token=${encodeURIComponent(token)}`,
    );
  const ok = await check(setup.body.data.verifyToken as string);
  expect(ok.status).toBe(200);
  expect(await ok.text()).toBe('4242');
  expect((await check('wrong')).status).toBe(403);

  const payload = delivery([textMessage(w.waId, '不该进来')]);
  expect((await w.deliver(payload, '')).status).toBe(401);
  expect((await w.deliver(payload, 'sha256=00')).status).toBe(401);
  expect(
    await connection.query
      .selectFrom('messagingInbound')
      .select('id')
      .where('chatId', '=', w.waId)
      .execute(),
  ).toEqual([]);

  // Disconnecting deletes the connection: the page asks for everything again, and only who may manage it does it.
  expect((await send(w.agent, 'DELETE', '/supportWhatsapp')).status).toBe(403);
  const channelAccount = () =>
    app.container.resolve(supportWhatsappToken).serviceUserId();
  const originalAccount = await channelAccount();
  expect(originalAccount).toBeTruthy();
  const disconnected = await send(w.lead, 'DELETE', '/supportWhatsapp');
  expect(disconnected.status).toBe(200);
  expect(disconnected.body.data).toMatchObject({
    configured: false,
    connection: { state: 'off' },
  });
  expect(
    (await send(w.lead, 'GET', '/supportWhatsapp')).body.data,
  ).toMatchObject({
    configured: false,
  });
  expect(await channelAccount()).toBe(originalAccount);
  expect(
    (
      await send(w.lead, 'PUT', '/supportWhatsapp', {
        phoneNumberId: NUMBER,
        accessToken: TOKEN,
        appSecret: SECRET,
        locale: 'zh-CN',
        enabled: true,
      })
    ).status,
  ).toBe(200);
  expect(await channelAccount()).toBe(originalAccount);
});

test('a known number opens a ticket for its contact, and what follows continues it, even in one delivery', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  const first = textMessage(w.waId, '打印机坏了');
  const second = textMessage(w.waId, '型号 X100');
  const before = sent.length;
  expect(
    (await w.deliver(delivery([first, second], { name: '王先生' }))).status,
  ).toBe(200);
  const { ticketId, state } = await messageRow(connection, first.id);
  expect(state).toBe('handled');
  const ticket = (await send(w.lead, 'GET', `/tickets/${ticketId}`)).body.data;
  expect(ticket).toMatchObject({
    title: '打印机坏了',
    description: '打印机坏了',
    source: 'whatsapp',
    company: { id: w.company.id },
    contact: { id: w.contact.id },
  });
  expect((await messageRow(connection, second.id)).ticketId).toBe(ticketId);
  // Told once, with the number, on their own number.
  expect(sent.length).toBe(before + 1);
  expect(sent.at(-1)!.to).toBe(w.waId);
  expect(sent.at(-1)!.text).toContain(`#${ticket.number as number}`);
  const groups = await send(w.lead, 'GET', '/supportWhatsapp/groups');
  expect(
    (groups.body.data as Body[]).find(({ chatId }) => chatId === w.waId),
  ).toMatchObject({
    name: `王先生 +${w.waId}`,
    company: { id: w.company.id },
    contact: { id: w.contact.id },
  });

  // A delivery repeated, as Meta does, changes nothing.
  await w.deliver(delivery([second]));
  const entries = (await send(w.lead, 'GET', `/tickets/${ticketId}/entries`))
    .body.data as Body[];
  expect(
    entries.filter((entry) => entry.type === 'customerMessage'),
  ).toHaveLength(1);

  // A reply goes out in WhatsApp's own markup; a note does not go at all.
  await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
    type: 'reply',
    content: '**请确认** [说明](https://example.test)',
  });
  await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
    type: 'note',
    content: '内部',
  });
  await w.service.drain();
  expect(sent.at(-1)).toEqual({
    to: w.waId,
    text: '*请确认* 说明 (https://example.test)',
  });
  expect(sent.length).toBe(before + 2);

  // Reactions say nothing to act on, and another number on the same Meta app is not ours.
  const reaction = {
    id: `wamid.in.${++messages}`,
    from: w.waId,
    timestamp: '1',
    type: 'reaction',
    reaction: { message_id: 'x', emoji: '👍' },
  };
  const elsewhere = textMessage(w.waId, '别的号码');
  await w.deliver(delivery([reaction]));
  await w.deliver(delivery([elsewhere], { number: '999' }));
  for (const id of [reaction.id, elsewhere.id])
    await expect(messageRow(connection, id)).rejects.toThrow();
});

test('an unknown number waits for a person, is told so, and is picked up when bound', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  const stranger = `4479${String(10000000 + ++messages)}`;
  const message = textMessage(stranger, 'Hello, the printer is down');
  const before = sent.length;
  await w.deliver(delivery([message], { name: 'Sam' }));
  expect(await messageRow(connection, message.id)).toMatchObject({
    state: 'waiting',
    reason: 'GROUP_NOT_BOUND',
    ticketId: null,
  });
  expect(sent.length).toBe(before + 1);
  expect(sent.at(-1)!.to).toBe(stranger);
  expect(sent.at(-1)!.text).not.toContain('群');
  const group = (
    (await send(w.lead, 'GET', '/supportWhatsapp/groups')).body.data as Body[]
  ).find(({ chatId }) => chatId === stranger)!;
  expect(group).toMatchObject({ name: `Sam +${stranger}`, waiting: 1 });

  const bound = await send(
    w.lead,
    'PUT',
    `/supportWhatsapp/groups/${group.id as string}/binding`,
    { companyId: w.company.id, contactId: w.contact.id },
  );
  expect(bound.status).toBe(200);
  await w.service.drain();
  const { ticketId } = await messageRow(connection, message.id);
  expect(ticketId).toBeTruthy();
  expect(sent.at(-1)!.text).toContain('Ticket #');

  // A number two contacts share is not guessed at.
  const shared = `1391111${String(1000 + worlds)}`;
  for (const name of ['甲', '乙'])
    await send(w.lead, 'POST', '/contacts', {
      name: `${name}${worlds}`,
      companyId: w.company.id,
      phone: shared,
    });
  const both = textMessage(`86${shared}`, '你好');
  await w.deliver(delivery([both]));
  expect((await messageRow(connection, both.id)).state).toBe('waiting');
});

test('writing again resumes, reopens within the period, and past it opens a new ticket', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  const first = textMessage(w.waId, '第一张');
  await w.deliver(delivery([first]));
  const { ticketId } = await messageRow(connection, first.id);
  await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
    type: 'reply',
    content: '请确认',
    then: { transition: 'pause' },
  });
  await w.deliver(delivery([textMessage(w.waId, '确认了')]));
  let state = (await send(w.lead, 'GET', `/tickets/${ticketId}`)).body.data;
  expect(state.status).toBe('open');

  const complete = async () => {
    state = (await send(w.lead, 'GET', `/tickets/${ticketId}`)).body.data;
    const done = await send(
      w.lead,
      'POST',
      `/lifecycles/tickets/${ticketId}/fire`,
      {
        transition: 'complete',
        requestId: randomUUID(),
        expectVersion: state.version,
      },
    );
    expect(done.status).toBe(200);
  };
  await complete();
  const again = textMessage(w.waId, '又坏了');
  await w.deliver(delivery([again]));
  expect((await messageRow(connection, again.id)).ticketId).toBe(ticketId);
  state = (await send(w.lead, 'GET', `/tickets/${ticketId}`)).body.data;
  expect(state.status).toBe('open');

  await complete();
  await connection.query
    .updateTable('tickets')
    .set({ completedAt: new Date(Date.now() - 365 * 86_400_000) })
    .where('id', '=', ticketId)
    .execute();
  const later = textMessage(w.waId, '一年后的新问题');
  await w.deliver(delivery([later]));
  const row = await messageRow(connection, later.id);
  expect(row.state).toBe('handled');
  expect(row.ticketId).not.toBe(ticketId);
  expect(
    (await send(w.lead, 'GET', `/tickets/${row.ticketId as string}`)).body.data
      .title,
  ).toBe('一年后的新问题');
});

test('a customer’s file is stored from Meta, as it may not be there later', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  const opening = {
    id: `wamid.in.${++messages}`,
    from: w.waId,
    timestamp: '1',
    type: 'image',
    image: {
      id: 'media-1',
      mime_type: 'image/png',
      sha256: createHash('sha256').update(PNG).digest('hex'),
      caption: '截图',
    },
  };
  await w.deliver(delivery([opening]));
  const { ticketId } = await messageRow(connection, opening.id);
  const ticket = (await send(w.lead, 'GET', `/tickets/${ticketId}`)).body.data;
  expect(ticket.description).toBe('截图');
  const onTicket = await connection.query
    .selectFrom('supportFiles')
    .select(['ownerType', 'mimeType', 'size'])
    .where('ownerId', '=', ticketId)
    .execute();
  expect(onTicket).toMatchObject([
    { ownerType: 'ticket', mimeType: 'image/png' },
  ]);

  // A file alone still says something, and goes on its message.
  const alone = {
    id: `wamid.in.${++messages}`,
    from: w.waId,
    timestamp: '1',
    type: 'document',
    document: {
      id: 'media-1',
      mime_type: 'image/png',
      filename: 'report.png',
    },
  };
  await w.deliver(delivery([alone]));
  const row = await messageRow(connection, alone.id);
  expect(row.state).toBe('handled');
  const files = await connection.query
    .selectFrom('supportFiles')
    .select('ownerType')
    .where('ownerId', '=', row.entryId as string)
    .execute();
  expect(files).toEqual([{ ownerType: 'ticketEntry' }]);

  // The type kept is the server's, from the name, never the one the message claims: a web page is kept as bytes to
  // download, not a page to render.
  const claimed = {
    id: `wamid.in.${++messages}`,
    from: w.waId,
    timestamp: '1',
    type: 'document',
    document: { id: 'media-1', mime_type: 'text/html', filename: 'page.html' },
  };
  await w.deliver(delivery([claimed]));
  const claimedRow = await messageRow(connection, claimed.id);
  expect(
    await connection.query
      .selectFrom('supportFiles')
      .select(['filename', 'mimeType'])
      .where('ownerId', '=', claimedRow.entryId as string)
      .execute(),
  ).toEqual([{ filename: 'page.html', mimeType: 'application/octet-stream' }]);

  // A file that does not match its checksum is not kept as if it did; the message is tried again.
  const corrupt = {
    id: `wamid.in.${++messages}`,
    from: w.waId,
    timestamp: '1',
    type: 'image',
    image: { id: 'media-1', mime_type: 'image/png', sha256: '0'.repeat(64) },
  };
  await w.deliver(delivery([corrupt]));
  expect(await messageRow(connection, corrupt.id)).toMatchObject({
    state: 'pending',
    reason: 'HANDLING_FAILED',
  });
});

test('a customer’s file past the limit is refused, and its message still reaches the ticket', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  const opening = {
    id: `wamid.in.${++messages}`,
    from: w.waId,
    timestamp: '1',
    type: 'document',
    document: {
      id: 'media-big',
      mime_type: 'application/pdf',
      filename: 'scan.pdf',
      caption: 'the printer manual, page 4',
    },
  };
  await w.deliver(delivery([opening]));
  const opened = await messageRow(connection, opening.id);
  expect(opened).toMatchObject({ state: 'handled', reason: null });
  const ticket = (await send(w.lead, 'GET', `/tickets/${opened.ticketId}`)).body
    .data;
  expect(ticket.description).toBe('the printer manual, page 4');
  // A JSON column: read back as the list it stores.
  const refusedOf = async (messageId: string) =>
    (
      await connection.query
        .selectFrom('messagingInbound')
        .select('refusedFiles')
        .where('messageId', '=', messageId)
        .executeTakeFirstOrThrow()
    ).refusedFiles;
  expect(await refusedOf(opening.id)).toEqual([
    { name: 'scan.pdf', reason: 'FILE_TOO_LARGE' },
  ]);

  // A file alone, refused, still goes on the ticket as the refusal rather than waiting to be tried again.
  const alone = {
    id: `wamid.in.${++messages}`,
    from: w.waId,
    timestamp: '1',
    type: 'document',
    document: { id: 'media-big', mime_type: 'application/pdf' },
  };
  await w.deliver(delivery([alone]));
  const row = await messageRow(connection, alone.id);
  expect(row).toMatchObject({
    state: 'handled',
    ticketId: opened.ticketId,
  });
  expect(row.entryId).toBeTruthy();
  expect(await refusedOf(alone.id)).toEqual([
    {
      name: expect.stringMatching(/^document-.+\.pdf$/u),
      reason: 'FILE_TOO_LARGE',
    },
  ]);
  expect(
    await connection.query
      .selectFrom('supportFiles')
      .select('id')
      .where('ownerId', 'in', [opened.ticketId, row.entryId])
      .execute(),
  ).toEqual([]);
});

test('past the 24-hour window a reply fails at once, the owner is told, and the ticket shows why', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  const opening = textMessage(w.waId, '窗口');
  await w.deliver(delivery([opening]));
  const { ticketId } = await messageRow(connection, opening.id);
  const version = (await send(w.lead, 'GET', `/tickets/${ticketId}`)).body.data
    .version as number;
  await send(w.lead, 'PATCH', `/tickets/${ticketId}`, {
    version,
    ownerId: w.lead.user.id,
  });
  const open = await send(w.lead, 'GET', `/tickets/${ticketId}/imThread`);
  expect(open.body.data.replyWindowOpen).toBe(true);
  expect(open.body.data.group.name).toContain(w.waId);

  await connection.query
    .updateTable('messagingInbound')
    .set({ createdAt: new Date(Date.now() - 25 * 3_600_000) })
    .where('messageId', '=', opening.id)
    .execute();
  sendError = { status: 400, code: 131047 };
  await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
    type: 'reply',
    content: '太晚了',
  });
  await w.service.drain();
  const row = await connection.query
    .selectFrom('messagingOutbound')
    .selectAll()
    .where('subjectId', '=', ticketId)
    .where('kind', '=', 'reply')
    .executeTakeFirstOrThrow();
  expect(row).toMatchObject({
    state: 'failed',
    attempts: 1,
    lastError: 'meta_131047',
  });
  expect(
    await connection.query
      .selectFrom('supportNotices')
      .select('type')
      .where('factKey', '=', `ticketReplyUndelivered:${row.id as string}`)
      .execute(),
  ).toEqual([{ type: 'ticketReplyUndelivered' }]);
  const closed = await send(w.lead, 'GET', `/tickets/${ticketId}/imThread`);
  expect(closed.body.data).toMatchObject({
    replyWindowOpen: false,
    // Beside the confirmation its creation was sent.
    deliveries: expect.arrayContaining([
      expect.objectContaining({
        kind: 'reply',
        state: 'failed',
        error: 'meta_131047',
      }),
    ]),
  });

  // A passing outage, though, is tried again.
  sendError = { status: 500, code: 1 };
  await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
    type: 'reply',
    content: '服务器出错',
  });
  await w.service.drain();
  const retrying = await connection.query
    .selectFrom('messagingOutbound')
    .select(['state', 'attempts'])
    .where('subjectId', '=', ticketId)
    .where('content', '=', '服务器出错')
    .executeTakeFirstOrThrow();
  expect(retrying).toMatchObject({ state: 'pending', attempts: 1 });
  sendError = null;

  // Meta can also take a message and fail it later, by a status delivery.
  await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
    type: 'reply',
    content: '之后失败',
  });
  await connection.query
    .updateTable('messagingOutbound')
    .set({ nextAttemptAt: new Date(Date.now() - 1000) })
    .where('subjectId', '=', ticketId)
    .where('state', '=', 'pending')
    .execute();
  await w.service.drain();
  const later = await connection.query
    .selectFrom('messagingOutbound')
    .select(['id', 'state', 'sentMessageId'])
    .where('subjectId', '=', ticketId)
    .where('content', '=', '之后失败')
    .executeTakeFirstOrThrow();
  expect(later.state).toBe('sent');
  await w.deliver({
    object: 'whatsapp_business_account',
    entry: [
      {
        changes: [
          {
            field: 'messages',
            value: {
              metadata: { phone_number_id: NUMBER },
              statuses: [
                {
                  id: later.sentMessageId,
                  status: 'failed',
                  timestamp: '1',
                  errors: [{ code: 131026 }],
                },
              ],
            },
          },
        ],
      },
    ],
  });
  const failed = await connection.query
    .selectFrom('messagingOutbound')
    .select(['state', 'lastError'])
    .where('id', '=', later.id as string)
    .executeTakeFirstOrThrow();
  expect(failed).toEqual({ state: 'failed', lastError: 'meta_131026' });
});

test('templates come from Meta; only approved utility ones go out from a ticket, past the window too', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  // Without the business account nothing can be read, and saying so is not an error for a save.
  const noWaba = await send(w.lead, 'POST', '/supportWhatsapp/templates/sync');
  expect(noWaba.body.error.reason).toBe('WHATSAPP_WABA_NOT_SET');

  const saved = await send(w.lead, 'PUT', '/supportWhatsapp', {
    phoneNumberId: NUMBER,
    wabaId: WABA,
    locale: 'zh-CN',
    enabled: true,
  });
  expect(saved.body.data).toMatchObject({
    wabaId: WABA,
    templatesSyncedAt: expect.any(String),
    templatesSyncError: null,
  });
  expect(
    (await send(w.agent, 'GET', '/supportWhatsapp/templates')).status,
  ).toBe(403);
  const listed = (await send(w.lead, 'GET', '/supportWhatsapp/templates')).body
    .data as Body[];
  const obstacle = (name: string) =>
    listed.find((item) => item.name === name)!.obstacle;
  expect(listed).toHaveLength(META_TEMPLATES.length);
  expect(obstacle('order_update')).toBeNull();
  expect(obstacle('promo')).toBe('NOT_UTILITY');
  expect(obstacle('waiting')).toBe('NOT_APPROVED');
  expect(obstacle('picture')).toBe('MEDIA_HEADER');
  expect(obstacle('tracked')).toBe('BUTTON_VARIABLE');

  const opening = textMessage(w.waId, '模板');
  await w.deliver(delivery([opening]));
  const { ticketId } = await messageRow(connection, opening.id);
  await connection.query
    .updateTable('messagingInbound')
    .set({ createdAt: new Date(Date.now() - 25 * 3_600_000) })
    .where('messageId', '=', opening.id)
    .execute();

  // A ticket offers only what it may send, and only to who may handle it.
  const offered = await send(
    w.agent,
    'GET',
    `/tickets/${ticketId}/imThread/templates`,
  );
  const leadOffered = await send(
    w.lead,
    'GET',
    `/tickets/${ticketId}/imThread/templates`,
  );
  expect(offered.status).toBeLessThan(500);
  expect(
    (leadOffered.body.data as Body[]).map(({ name }) => name).sort(),
  ).toEqual(['follow_up', 'order_update', 'plain']);

  const entry = (body: unknown) =>
    send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
      type: 'reply',
      ...(body as object),
    });
  const refused = await entry({
    whatsappTemplate: { templateId: 't-marketing', values: {} },
  });
  expect(refused.status).toBe(400);
  expect(refused.body.error.reason).toBe('TEMPLATE_UNAVAILABLE');
  const missing = await entry({
    whatsappTemplate: { templateId: 't-positional', values: { 1: 'Sam' } },
  });
  expect(missing.body.error.reason).toBe('TEMPLATE_VALUES_MISSING');

  // Numbered variables go by number, each once; what the timeline keeps is what the customer reads.
  const before = sentTemplates.length;
  const replied = await entry({
    content: 'ignored',
    whatsappTemplate: {
      templateId: 't-positional',
      values: { 2: 'T-9', 1: ' Sam \n  Lee ' },
    },
  });
  expect(replied.status).toBe(201);
  expect(replied.body.data.entries[0]).toMatchObject({
    type: 'reply',
    content: 'Update\n\nHi Sam Lee, ticket T-9 is T-9 ready\n\nAcme',
  });
  await w.service.drain();
  expect(sentTemplates.length).toBe(before + 1);
  expect(sentTemplates.at(-1)).toMatchObject({
    to: w.waId,
    type: 'template',
    template: {
      name: 'order_update',
      language: { code: 'en_US' },
      components: [
        {
          type: 'body',
          parameters: [
            { type: 'text', text: 'Sam Lee' },
            { type: 'text', text: 'T-9' },
          ],
        },
      ],
    },
  });

  // Named variables say their names; a template with none carries no components.
  await entry({
    whatsappTemplate: {
      templateId: 't-named',
      values: { first_name: '王' },
    },
  });
  await entry({ whatsappTemplate: { templateId: 't-plain', values: {} } });
  await w.service.drain();
  expect(sentTemplates.at(-2)!.template.components[0].parameters).toEqual([
    { type: 'text', parameter_name: 'first_name', text: '王' },
  ]);
  expect(sentTemplates.at(-1)!.template.components).toBeUndefined();

  // Paused at Meta since the last sync: no retries, the owner's to deal with; a rate limit, though, is tried again.
  sendError = { status: 400, code: 132015 };
  await entry({ whatsappTemplate: { templateId: 't-plain', values: {} } });
  await w.service.drain();
  sendError = { status: 400, code: 131056 };
  await entry({
    whatsappTemplate: {
      templateId: 't-named',
      values: { first_name: '李' },
    },
  });
  await w.service.drain();
  const rows = await connection.query
    .selectFrom('messagingOutbound')
    .select(['state', 'lastError', 'content'])
    .where('subjectId', '=', ticketId)
    .where('lastError', 'is not', null)
    .execute();
  expect(rows.map(({ state, lastError }) => [state, lastError]).sort()).toEqual(
    [
      ['failed', 'meta_132015'],
      ['pending', 'meta_131056'],
    ],
  );
  sendError = null;

  // Other channels' tickets take no template.
  const manual = await send(w.lead, 'POST', '/tickets', {
    title: '手动',
    companyId: w.company.id,
    contactId: w.contact.id,
    priority: 'normal',
  });
  const notHere = await send(
    w.lead,
    'POST',
    `/tickets/${manual.body.data.id as string}/entries`,
    {
      type: 'reply',
      whatsappTemplate: { templateId: 't-plain', values: {} },
    },
  );
  expect(notHere.body.error.reason).toBe('TEMPLATE_WHATSAPP_ONLY');
});

test('WhatsApp sends images and documents, reports refused and oversized files, and respects the reply window', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  const incoming = textMessage(w.waId, 'files please');
  await w.deliver(delivery([incoming]));
  const { ticketId } = await messageRow(connection, incoming.id);
  const image = await uploadSupportFile(w.lead, 'photo.png', PNG, 'image/png');
  const document = await uploadSupportFile(
    w.lead,
    'guide.txt',
    new TextEncoder().encode('instructions'),
    'text/plain',
  );
  const reply = (fileIds: string[]) =>
    send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
      type: 'reply',
      content: 'your files',
      fileIds,
    });
  expect((await reply([image, document])).status).toBe(201);
  const before = sentMedia.length;
  await w.service.drain();
  expect(sentMedia.slice(before).map(({ type }) => type)).toEqual([
    'image',
    'document',
  ]);
  expect(mediaUploads.at(-1)).toContain('guide.txt');
  mediaError = true;
  await reply([
    await uploadSupportFile(w.lead, 'refused.png', PNG, 'image/png'),
  ]);
  await w.service.drain();
  expect(sent.at(-1)?.text).toMatch(
    /1.*(?:not sent|未发出)|(?:not sent|未发出).*1/,
  );
  mediaError = false;
  const large = await uploadSupportFile(w.lead, 'large.png', PNG, 'image/png');
  await connection.query
    .updateTable('supportFiles')
    .set({ size: 101 * 1024 * 1024 })
    .where('id', '=', large)
    .execute();
  const uploadsBefore = mediaUploads.length;
  await reply([large]);
  await w.service.drain();
  expect(mediaUploads.length).toBe(uploadsBefore);
  expect(sent.at(-1)?.text).toContain('1');
  sendError = { status: 400, code: 131047 };
  await reply([
    await uploadSupportFile(
      w.lead,
      'late.txt',
      new TextEncoder().encode('late'),
      'text/plain',
    ),
  ]);
  await w.service.drain();
  const failed = await connection.query
    .selectFrom('messagingOutbound')
    .select(['state', 'lastError'])
    .where('subjectId', '=', ticketId)
    .where('kind', '=', 'reply')
    .orderBy('createdAt', 'desc')
    .executeTakeFirstOrThrow();
  expect(failed).toMatchObject({ state: 'failed', lastError: 'meta_131047' });
  expect(mediaUploads.length).toBe(uploadsBefore);
});

test('WhatsApp retries the second attachment without repeating confirmed text or the first attachment', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  const incoming = textMessage(w.waId, 'retry files');
  await w.deliver(delivery([incoming]));
  const { ticketId } = await messageRow(connection, incoming.id);
  const first = await uploadSupportFile(w.lead, 'first.png', PNG, 'image/png');
  const second = await uploadSupportFile(
    w.lead,
    'second.txt',
    new TextEncoder().encode('second'),
    'text/plain',
  );
  expect(
    (
      await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
        type: 'reply',
        content: 'confirmed body',
        fileIds: [first, second],
      })
    ).status,
  ).toBe(201);
  const textsBefore = sent.length;
  const mediaBefore = sentMedia.length;
  const uploadsBefore = mediaUploads.length;
  failMediaFilename = 'second.txt';
  await w.service.drain();
  const pending = await connection.query
    .selectFrom('messagingOutbound')
    .selectAll()
    .where('subjectId', '=', ticketId)
    .where('kind', '=', 'reply')
    .executeTakeFirstOrThrow();
  expect(pending).toMatchObject({
    state: 'pending',
    attempts: 1,
    lastError: 'meta_131000',
  });
  expect(pending.payload).toMatchObject({
    fileIds: [first, second],
    whatsappProgress: { textDone: true, done: [first], refused: [] },
  });
  expect(sent.length - textsBefore).toBe(1);
  expect(sentMedia.slice(mediaBefore).map(({ type }) => type)).toEqual([
    'image',
  ]);
  await connection.query
    .updateTable('messagingOutbound')
    .set({ nextAttemptAt: new Date(0) })
    .where('id', '=', pending.id as string)
    .execute();
  await w.service.drain();
  expect(sent.slice(textsBefore).map(({ text }) => text)).toEqual([
    'confirmed body',
  ]);
  expect(sentMedia.slice(mediaBefore).map(({ type }) => type)).toEqual([
    'image',
    'document',
  ]);
  expect(
    mediaUploads
      .slice(uploadsBefore)
      .filter((raw) => raw.includes('first.png')),
  ).toHaveLength(1);
  expect(
    mediaUploads
      .slice(uploadsBefore)
      .filter((raw) => raw.includes('second.txt')),
  ).toHaveLength(2);
  expect(
    await connection.query
      .selectFrom('messagingOutbound')
      .select(['state', 'attempts'])
      .where('id', '=', pending.id as string)
      .executeTakeFirstOrThrow(),
  ).toEqual({ state: 'sent', attempts: 2 });
});

test('secrets kept from before connections are resealed into the connection at start, once, and Meta is answered again', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  const connections = app.container.resolve(connectionsToken);
  const secrets = app.container.resolve(secretsServiceToken);
  const id = w.support.connectionId;
  const verifyToken = (await w.support.open())!.secrets.verifyToken!;
  await connections.remove(id);
  // As `202612010800_move_support_whatsapp_to_connections` leaves it: no secrets, the old sealed ones beside it.
  await connections.create({
    id,
    platform: 'whatsapp',
    name: 'Acme Support',
    enabled: true,
    settings: { phoneNumberId: NUMBER, wabaId: null },
  });
  const sealed = (value: string) =>
    secrets.seal(value, { purpose: 'support.whatsapp', aad: ['default'] });
  await connection.query
    .updateTable('supportWhatsappConnections')
    .set({
      legacyAccessToken: sealed(TOKEN),
      legacyAppSecret: sealed(SECRET),
      legacyVerifyToken: sealed(verifyToken),
    })
    .where('id', '=', id)
    .execute();
  // Before it is resealed, a delivery cannot be proved Meta's.
  const early = delivery([textMessage(w.waId, '早到的')]);
  expect((await w.deliver(early)).status).toBe(401);
  await w.support.reconcile();
  expect((await connections.open(id))?.secrets).toEqual({
    accessToken: TOKEN,
    appSecret: SECRET,
    verifyToken,
  });
  const row = await connection.query
    .selectFrom('supportWhatsappConnections')
    .select(['id', 'legacyAccessToken', 'legacyAppSecret', 'legacyVerifyToken'])
    .execute();
  expect(row).toEqual([
    {
      id,
      legacyAccessToken: null,
      legacyAppSecret: null,
      legacyVerifyToken: null,
    },
  ]);
  await w.support.reconcile();
  expect(w.support.connectionId).toBe(id);
  const check = await w.routes.request(
    `/webhooks/whatsapp?hub.mode=subscribe&hub.challenge=7&hub.verify_token=${encodeURIComponent(verifyToken)}`,
  );
  expect(await check.text()).toBe('7');
  const later = textMessage(w.waId, '重新连上了');
  expect((await w.deliver(delivery([later]))).status).toBe(200);
  expect((await messageRow(connection, later.id)).state).toBe('handled');
});

test('formatted phones follow contact edits and ambiguous full and local matches stay unbound', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  const path = '/contacts/' + w.contact.id;
  const edited = await send(w.lead, 'PATCH', path, {
    version: w.contact.version,
    phone: '+141555501-34',
  });
  expect(edited.status).toBe(200);
  expect(edited.body.data.phone).toBe('+141555501-34');
  expect(edited.body.data).not.toHaveProperty('phoneDigits');
  expect(await w.support.chatSubject(w.waId)).toBeNull();
  expect(await w.support.chatSubject('14155550134')).toMatchObject({
    data: { contactId: w.contact.id },
  });
  const other = await send(w.lead, 'POST', '/contacts', {
    name: 'Local',
    companyId: w.company.id,
    phone: '41555501-34',
  });
  expect(other.status).toBe(201);
  const client = await connection.client<Knex>();
  const queries: string[] = [];
  const capture = ({ sql }: { sql: string }) => {
    if (/phone_digits/iu.test(sql)) queries.push(sql.replace(/["`]/gu, ''));
  };
  client.on('query', capture);
  try {
    expect(await w.support.chatSubject('14155550134')).toBeNull();
  } finally {
    client.off('query', capture);
  }
  expect(queries).toEqual([
    expect.stringMatching(/order by (?:contacts\.)?id asc limit/iu),
  ]);
  const cleared = await send(w.lead, 'PATCH', path, {
    version: edited.body.data.version,
    phone: null,
  });
  expect(cleared.status).toBe(200);
  expect(await w.support.chatSubject('14155550134')).toMatchObject({
    data: { contactId: other.body.data.id },
  });
});

test('a direct chat follows two merges on its own connection after reconnecting', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  const first = textMessage(w.waId, 'Initial message');
  await w.deliver(delivery([first]));
  const { ticketId } = await messageRow(connection, first.id);
  const thread = await connection.query
    .selectFrom('messagingThreads')
    .select(['chatId', 'rootMessageId'])
    .where('subjectId', '=', ticketId)
    .executeTakeFirstOrThrow();
  const other = await app.container.resolve(connectionsToken).create({
    platform: 'whatsapp',
    name: 'Other number',
    enabled: false,
    settings: { phoneNumberId: '1000000099' },
  });
  const account = await w.support.serviceUserId();
  // Turned off, only what Meta signed is answered as taken; anyone else is refused as before.
  await app.container
    .resolve(connectionsToken)
    .update(w.support.connectionId, { enabled: false });
  expect((await w.deliver(delivery([first]))).status).toBe(200);
  expect((await w.deliver(delivery([first]), '')).status).toBe(401);
  expect(
    (await w.deliver(delivery([first]), `sha256=${'0'.repeat(64)}`)).status,
  ).toBe(401);
  expect((await send(w.lead, 'DELETE', '/supportWhatsapp')).status).toBe(200);
  expect(
    (
      await send(w.lead, 'PUT', '/supportWhatsapp', {
        phoneNumberId: NUMBER,
        accessToken: TOKEN,
        appSecret: SECRET,
        enabled: true,
      })
    ).status,
  ).toBe(200);
  expect(await w.support.serviceUserId()).toBe(account);
  expect(
    await app.container.resolve(connectionsToken).get(other.id),
  ).toMatchObject({ enabled: false, name: 'Other number' });
  let target = ticketId;
  for (const title of ['Related issue', 'Final destination']) {
    const created = await send(w.lead, 'POST', '/tickets', {
      companyId: w.company.id,
      contactId: w.contact.id,
      title,
      priority: 'normal',
    });
    expect(created.status).toBe(201);
    const targetId = created.body.data.id;
    expect(
      (await send(w.lead, 'POST', `/tickets/${target}/merge`, { targetId }))
        .status,
    ).toBe(200);
    target = targetId;
  }
  const next = textMessage(w.waId, 'Following up');
  expect(
    await w.support.threadRoot(String(thread.chatId), next.id, other.id),
  ).toBe(next.id);
  expect(await w.support.threadRoot(String(thread.chatId), next.id)).toBe(
    thread.rootMessageId,
  );
  await w.deliver(delivery([next]));
  expect(await messageRow(connection, next.id)).toMatchObject({
    state: 'handled',
    ticketId: target,
  });
  await app.container.resolve(connectionsToken).remove(other.id);
});
