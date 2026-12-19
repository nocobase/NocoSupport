import { randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import { WSClient, type EventDispatcher } from '@larksuiteoapi/node-sdk';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { findUndeclaredApiRoutes } from '@nocobase/app-server/router';
import { createAppTest } from '@nocobase/app-testing/server';
import { afterAll, beforeAll, beforeEach, expect, vi } from 'vitest';

import { createSupportTestServer } from '../helpers/support-test-server.js';
import { supportFeishuToken } from '../../server/providers/support-feishu.js';
import {
  FeishuGateway,
  type FeishuMessageEvent,
} from '@nocobase/app-plugin-feishu/server';

// Feishu is played by a local server, so the official SDK's real requests are what is tested; only the long connection,
// which needs Feishu itself, is left out and hands its events to `receive` directly.
const BOT = 'ou_bot';
const OWN_TENANT = 'tenant_ours';
const CUSTOMER_TENANT = 'tenant_customer';

let feishu: Server;
const PORT = 41000 + Math.floor(Math.random() * 9000);
const base = `http://127.0.0.1:${PORT}`;
interface Sent {
  readonly messageId: string;
  readonly body: Record<string, any>;
}
const sent: Sent[] = [];
let replyStatus = { code: 0, msg: 'ok' };
let threadsSupported = true;
/** What Feishu answers an upload with: refused, as it is without `im:resource`, when not zero. */
let uploadStatus = { code: 0, msg: 'ok' };
const uploads: { path: string; raw: string }[] = [];
/** The images and files messages hold, by key, as Feishu hands them over. */
const resources = new Map<
  string,
  { type: string; mimeType: string; bytes: Uint8Array }
>();
const PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44,
  0x52,
]);
const chats = new Map<
  string,
  { name: string; external: boolean; topic?: boolean }
>();

beforeAll(async () => {
  feishu = createServer((request, response) => {
    let raw = '';
    request.on('data', (chunk) => {
      raw += String(chunk);
    });
    request.on('end', () => {
      const url = new URL(request.url ?? '/', 'http://x');
      const answer = (body: unknown) => {
        response.setHeader('content-type', 'application/json');
        response.end(JSON.stringify(body));
      };
      if (url.pathname.endsWith('/tenant_access_token/internal')) {
        const { app_secret: secret } = JSON.parse(raw) as {
          app_secret: string;
        };
        if (secret !== 'good-secret') {
          answer({ code: 10014, msg: 'app secret invalid' });
          return;
        }
        answer({ code: 0, tenant_access_token: 't-token', expire: 7200 });
        return;
      }
      if (request.headers.authorization !== 'Bearer t-token') {
        response.statusCode = 400;
        answer({ code: 99991663, msg: 'token invalid' });
        return;
      }
      if (url.pathname === '/open-apis/bot/v3/info') {
        answer({ code: 0, bot: { open_id: BOT, app_name: 'Support Bot' } });
        return;
      }
      if (
        url.pathname === '/open-apis/im/v1/images' ||
        url.pathname === '/open-apis/im/v1/files'
      ) {
        if (uploadStatus.code) {
          answer(uploadStatus);
          return;
        }
        uploads.push({ path: url.pathname, raw });
        answer({
          code: 0,
          data: url.pathname.endsWith('/images')
            ? { image_key: `img_up_${uploads.length}` }
            : { file_key: `file_up_${uploads.length}` },
        });
        return;
      }
      const resource = /\/im\/v1\/messages\/[^/]+\/resources\/([^/]+)$/.exec(
        url.pathname,
      );
      if (resource) {
        const found = resources.get(decodeURIComponent(resource[1]));
        if (!found || url.searchParams.get('type') !== found.type) {
          response.statusCode = 400;
          answer({ code: 234009, msg: 'external chat not supported' });
          return;
        }
        response.setHeader('content-type', found.mimeType);
        response.end(Buffer.from(found.bytes));
        return;
      }
      const reply = /\/im\/v1\/messages\/([^/]+)\/reply$/.exec(url.pathname);
      if (reply) {
        const body = JSON.parse(raw) as Record<string, any>;
        if (replyStatus.code) {
          answer(replyStatus);
          return;
        }
        if (body.reply_in_thread && !threadsSupported) {
          answer({ code: 230071, msg: 'no threads here' });
          return;
        }
        sent.push({ messageId: decodeURIComponent(reply[1]), body });
        answer({ code: 0, data: { message_id: `om_sent_${sent.length}` } });
        return;
      }
      const members = /\/im\/v1\/chats\/([^/]+)\/members$/.exec(url.pathname);
      if (members) {
        answer({
          code: 0,
          data: {
            items: [
              { member_id: 'ou_named', name: '张三' },
              // Another person of the same name.
              { member_id: 'ou_namesake', name: '张三' },
            ],
            has_more: false,
          },
        });
        return;
      }
      const chat = /\/im\/v1\/chats\/([^/]+)$/.exec(url.pathname);
      if (chat) {
        const found = chats.get(decodeURIComponent(chat[1]));
        answer({
          code: 0,
          data: {
            name: found?.name,
            external: found?.external ?? false,
            chat_mode: found?.topic ? 'topic' : 'group',
          },
        });
        return;
      }
      response.statusCode = 404;
      answer({ code: 404, msg: 'not found' });
    });
  });
  await new Promise<void>((resolve) => {
    feishu.listen(PORT, '127.0.0.1', resolve);
  });
});
afterAll(async () => {
  await new Promise((resolve) => feishu.close(resolve));
});
beforeEach(() => {
  replyStatus = { code: 0, msg: 'ok' };
  threadsSupported = true;
  uploadStatus = { code: 0, msg: 'ok' };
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
    feishu: { longConnection: false, baseUrl: base },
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

async function upload(
  session: Session,
  name: string,
  content: Uint8Array,
  type: string,
): Promise<string> {
  const form = new FormData();
  form.append('file', new File([content], name, { type }));
  const response = await session.fetch('/supportFiles/uploadOne', {
    method: 'POST',
    headers: { origin: 'http://localhost' },
    body: form,
  });
  expect(response.status).toBe(201);
  return ((await response.json()) as Body).data.record.id as string;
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

async function world(testApp: TestApp, app: { container: any }) {
  const n = ++worlds;
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const lead = await person(testApp, admin, `fslead${n}`, [
    'support-supervisor',
  ]);
  const agent = await person(testApp, admin, `fsagent${n}`, ['support-agent']);
  const company = (
    await send(lead, 'POST', '/companies', {
      name: `飞书客户${n}`,
      ownerId: lead.user.id,
    })
  ).body.data as Body;
  const contact = (
    await send(lead, 'POST', '/contacts', {
      name: `Fay${n}`,
      companyId: company.id,
      email: `fay${n}@customer.test`,
    })
  ).body.data as Body;
  const saved = await send(lead, 'PUT', '/supportFeishu', {
    appId: 'cli_test',
    appSecret: 'good-secret',
    domain: 'feishu',
    enabled: true,
  });
  expect(saved.status).toBe(200);
  const service = app.container.resolve(supportFeishuToken).channel();
  const chatId = `oc_${n}`;
  chats.set(chatId, { name: `群${n}`, external: false });
  const say = async (
    words: string,
    options: {
      mention?: boolean;
      rootId?: string;
      senderTenantKey?: string;
      senderOpenId?: string;
      id?: string;
      chat?: string;
      messageType?: string;
      content?: string;
      senderType?: string;
    } = {},
  ): Promise<string> => {
    const messageId = options.id ?? `om_${++messages}`;
    const mention = options.mention ?? false;
    const event: FeishuMessageEvent = {
      tenantKey: OWN_TENANT,
      senderType: options.senderType ?? 'user',
      senderOpenId: options.senderOpenId ?? 'ou_customer',
      senderTenantKey: options.senderTenantKey ?? CUSTOMER_TENANT,
      messageId,
      rootId: options.rootId ?? null,
      chatId: options.chat ?? chatId,
      chatType: 'group',
      messageType: options.messageType ?? 'text',
      content:
        options.content ??
        JSON.stringify({ text: mention ? `@_user_1 ${words}` : words }),
      mentions: mention
        ? [{ key: '@_user_1', openId: BOT, name: 'Support Bot' }]
        : [],
    };
    await service.receive(event);
    await service.drain();
    return messageId;
  };
  const groupOf = async (chat = chatId): Promise<Body> => {
    const groups = await send(lead, 'GET', '/supportFeishu/groups');
    return (groups.body.data as Body[]).find(
      ({ chatId: id }) => id === chat,
    ) as Body;
  };
  const bind = async (chat = chatId) => {
    const group = await groupOf(chat);
    const bound = await send(
      lead,
      'PUT',
      `/supportFeishu/groups/${group.id as string}/binding`,
      { companyId: company.id, contactId: contact.id },
    );
    expect(bound.status).toBe(200);
    await service.drain();
  };
  /** Opens a bound group with its first ticket. */
  const open = async (words = '打印机坏了') => {
    await say('先开通', { mention: true });
    await bind();
    const root = await say(words, { mention: true });
    await service.drain();
    return root;
  };
  return {
    admin,
    lead,
    agent,
    company,
    contact,
    service,
    chatId,
    say,
    groupOf,
    bind,
    open,
  };
}

const ticketOfMessage = async (connection: any, messageId: string) => {
  const row = await connection.query
    .selectFrom('messagingInbound')
    .select(['subjectId as ticketId', 'state', 'reason'])
    .where('messageId', '=', messageId)
    .executeTakeFirstOrThrow();
  return row as { ticketId: string; state: string; reason: string | null };
};

test('only who may manage it connects Feishu; credentials are checked and the secret never comes back', async ({
  app,
  testApp,
  request,
  connection,
}) => {
  expect(findUndeclaredApiRoutes(app)).toEqual([]);
  for (const path of ['/supportFeishu', '/supportFeishu/groups'])
    expect((await request(path)).status).toBe(401);
  const w = await world(testApp, app);
  expect((await send(w.agent, 'GET', '/supportFeishu')).status).toBe(403);
  expect(
    (
      await send(w.agent, 'PUT', '/supportFeishu', {
        appId: 'x',
        appSecret: 'y',
        domain: 'feishu',
        enabled: true,
      })
    ).status,
  ).toBe(403);

  const view = await send(w.lead, 'GET', '/supportFeishu');
  expect(view.body.data).toMatchObject({
    configured: true,
    appId: 'cli_test',
    botName: 'Support Bot',
  });
  expect(JSON.stringify(view.body)).not.toContain('good-secret');
  // The connection is a row of `connections`, its secret sealed there.
  const stored = await connection.query
    .selectFrom('connections')
    .select(['secrets', 'settings'])
    .where('platform', '=', 'feishu')
    .executeTakeFirstOrThrow();
  expect(String(stored.secrets)).not.toContain('good-secret');
  expect(stored.settings).toMatchObject({ appId: 'cli_test' });

  // A wrong secret is refused and changes nothing; leaving it out keeps the saved one.
  const refused = await send(w.lead, 'PUT', '/supportFeishu', {
    appId: 'cli_test',
    appSecret: 'bad-secret',
    domain: 'feishu',
    enabled: true,
  });
  expect(refused.status).toBe(400);
  expect(refused.body.error.reason).toBe('FEISHU_CREDENTIALS_REFUSED');
  expect(refused.body.error.metadata.code).toBe('10014');
  expect(
    (
      await send(w.lead, 'PUT', '/supportFeishu', {
        appId: 'cli_test',
        domain: 'feishu',
        enabled: true,
      })
    ).status,
  ).toBe(200);
  const after = await connection.query
    .selectFrom('connections')
    .select('secrets')
    .where('platform', '=', 'feishu')
    .executeTakeFirstOrThrow();
  expect(after.secrets).toBe(stored.secrets);

  // Disconnecting clears the connection: connecting again asks for the App ID and the secret.
  expect((await send(w.agent, 'DELETE', '/supportFeishu')).status).toBe(403);
  const channelAccount = () =>
    app.container.resolve(supportFeishuToken).serviceUserId();
  const originalAccount = await channelAccount();
  expect(originalAccount).toBeTruthy();
  const disconnected = await send(w.lead, 'DELETE', '/supportFeishu');
  expect(disconnected.status).toBe(200);
  expect(disconnected.body.data).toMatchObject({
    configured: false,
    appId: null,
    domain: 'feishu',
    enabled: false,
    botName: null,
    connection: { state: 'off' },
  });
  await expect(
    connection.query
      .selectFrom('connections')
      .select('id')
      .where('platform', '=', 'feishu')
      .execute(),
  ).resolves.toEqual([]);
  // The channel's account stays, for the next connection to create tickets as.
  const cleared = await connection.query
    .selectFrom('supportFeishuConnections')
    .select('serviceUserId')
    .executeTakeFirstOrThrow();
  expect(cleared.serviceUserId).toBeTruthy();
  const withoutSecret = await send(w.lead, 'PUT', '/supportFeishu', {
    appId: 'cli_test',
    domain: 'feishu',
    enabled: true,
  });
  expect(withoutSecret.status).toBe(400);
  expect(
    (
      await send(w.lead, 'PUT', '/supportFeishu', {
        appId: 'cli_test',
        appSecret: 'good-secret',
        domain: 'feishu',
        enabled: true,
      })
    ).body.data,
  ).toMatchObject({ configured: true, enabled: true });
  expect(await channelAccount()).toBe(originalAccount);
});

test('what is not about a ticket is not stored, and a message from before the binding is kept and picked up', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  const stored = () =>
    connection.query
      .selectFrom('messagingInbound')
      .select('messageId')
      .where('chatId', '=', w.chatId)
      .execute();
  // Chatter, a bot, and a reply in a thread that is no ticket: gone without a trace.
  await w.say('今天天气不错');
  await w.say('机器人说话', { mention: true, senderType: 'bot' });
  await w.say('别的话题', { rootId: 'om_unrelated' });
  expect(await stored()).toEqual([]);

  const sentBefore = sent.length;
  const first = await w.say('打印机坏了', { mention: true });
  const waiting = await ticketOfMessage(connection, first);
  expect(waiting).toMatchObject({
    state: 'waiting',
    reason: 'GROUP_NOT_BOUND',
    ticketId: null,
  });
  // Nothing is said in the group: whoever may bind it is told once, in their inbox, that it waits.
  expect(
    await connection.query
      .selectFrom('supportNotices')
      .select(['userId', 'targetPath'])
      .where('type', '=', 'channelGroupUnbound')
      .where('userId', '=', w.lead.user.id)
      .execute(),
  ).toEqual([{ userId: w.lead.user.id, targetPath: '/channel-groups/feishu' }]);
  expect(sent.length).toBe(sentBefore);
  const group = await w.groupOf();
  expect(group).toMatchObject({
    name: expect.stringContaining('群'),
    company: null,
    waiting: 1,
    external: false,
  });

  // Feishu sending it again changes nothing.
  await w.say('打印机坏了', { mention: true, id: first });
  expect(await stored()).toHaveLength(1);

  await w.bind();
  const done = await ticketOfMessage(connection, first);
  expect(done.state).toBe('handled');
  expect(done.ticketId).toBeTruthy();
  const ticket = await send(w.lead, 'GET', `/tickets/${done.ticketId}`);
  expect(ticket.body.data).toMatchObject({
    title: '打印机坏了',
    source: 'feishu',
    company: { id: w.company.id },
    contact: { id: w.contact.id },
  });
  // Nothing waits now, and the group counts the ticket it opened, not yet done.
  expect(await w.groupOf()).toMatchObject({
    waiting: 0,
    tickets: 1,
    openTickets: 1,
  });
  // The ticket list narrows to the group, naming it for the filter; a group not known narrows to nothing.
  const groupId = String((await w.groupOf()).id);
  const ofGroup = await send(w.lead, 'GET', `/tickets?imGroupId=${groupId}`);
  expect(ofGroup.body.data.map((row: Body) => row.id)).toEqual([done.ticketId]);
  // Each row says where in its channel it came from, the group, for its mark to name on hover.
  expect(ofGroup.body.data[0].channelPlace).toEqual(
    expect.stringContaining('群'),
  );
  expect(ofGroup.body.meta.imGroup).toEqual({
    id: groupId,
    name: expect.stringContaining('群'),
    provider: 'feishu',
  });
  expect(
    (await send(w.lead, 'GET', '/tickets?imGroupId=no-such-group')).body.data,
  ).toEqual([]);
  // The ticket filter offers the group under its channel, as it opened a ticket.
  expect(
    (await send(w.lead, 'GET', '/ticketOptions/imGroups')).body.data,
  ).toContainEqual({
    id: groupId,
    provider: 'feishu',
    name: expect.stringContaining('群'),
  });
  // The ticket lists the confirmation it was sent, beside its replies, for its timeline to show.
  const thread = await send(
    w.lead,
    'GET',
    `/tickets/${done.ticketId}/imThread`,
  );
  expect(
    (thread.body.data.deliveries as Body[]).map((delivery) => delivery.kind),
  ).toContain('ack');
  const ack = sent.at(-1)!;
  expect(ack.messageId).toBe(first);
  expect(ack.body.content).toContain(`#${ticket.body.data.number as number}`);
});

test("each writer's tickets go under the contact they are: made when missing, found again, matched by name; the default is only for the unnamed", async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  await w.say('先开通', { mention: true, senderOpenId: 'ou_named' });
  // Bound with no default contact: a group needs none.
  const group = await w.groupOf();
  const bound = await send(
    w.lead,
    'PUT',
    `/supportFeishu/groups/${group.id as string}/binding`,
    { companyId: w.company.id, contactId: null },
  );
  expect(bound.status).toBe(200);
  await w.service.drain();
  const contactOf = async (messageId: string) => {
    const { ticketId } = await ticketOfMessage(connection, messageId);
    return (await send(w.lead, 'GET', `/tickets/${ticketId}`)).body.data
      .contact as Body;
  };
  const people = () =>
    connection.query
      .selectFrom('supportImPeople')
      .select(['senderId', 'contactId', 'name'])
      .where('provider', '=', 'feishu')
      .execute();

  // No contact by their name: one is made, and they are remembered.
  const first = await w.say('打印机坏了', {
    mention: true,
    senderOpenId: 'ou_named',
  });
  await w.service.drain();
  const zhang = await contactOf(first);
  expect(zhang).toMatchObject({ name: '张三' });
  expect(zhang.id).not.toBe(w.contact.id);
  expect(await people()).toEqual([
    { senderId: 'ou_named', contactId: zhang.id, name: '张三' },
  ]);
  const { ticketId } = await ticketOfMessage(connection, first);
  // The ticket is theirs: no signature on what they asked.
  expect(
    (await send(w.lead, 'GET', `/tickets/${ticketId}`)).body.data.description,
  ).toBe('打印机坏了');
  // And the timeline says they created it, not the channel's service account.
  expect(
    await connection.query
      .selectFrom('ticketEntries')
      .select(['actorType'])
      .where('ticketId', '=', ticketId)
      .where('action', '=', 'created')
      .execute(),
  ).toEqual([{ actorType: 'customer' }]);

  // In their ticket's thread they write unsigned: they are its contact.
  await w.say('型号 X100', { rootId: first, senderOpenId: 'ou_named' });
  await w.service.drain();
  const thread = (await send(w.lead, 'GET', `/tickets/${ticketId}/entries`))
    .body.data as Body[];
  expect(
    thread.find((entry) => entry.type === 'customerMessage')?.content,
  ).toBe('型号 X100');

  // Writing again, they are the same contact.
  const second = await w.say('扫描仪也坏了', {
    mention: true,
    senderOpenId: 'ou_named',
  });
  await w.service.drain();
  expect((await contactOf(second)).id).toBe(zhang.id);

  // Another 张三 is another person: not the contact the first is, but one of their own.
  const namesake = await w.say('我这边也登不上', {
    mention: true,
    senderOpenId: 'ou_namesake',
  });
  await w.service.drain();
  const namesakeContact = await contactOf(namesake);
  expect(namesakeContact).toMatchObject({ name: '张三' });
  expect(namesakeContact.id).not.toBe(zhang.id);

  // Someone Feishu cannot name, with no default contact: a contact under a placeholder, remembered too.
  const unnamed = await w.say('网络断了', {
    mention: true,
    senderOpenId: 'ou_stranger123456',
  });
  await w.service.drain();
  const stranger = await contactOf(unnamed);
  expect(stranger.name).toBe('群成员 123456');

  // The contact's page says who they are in the group, and lets the match go.
  const detail = (await send(w.lead, 'GET', `/contacts/${zhang.id as string}`))
    .body.data;
  expect(detail.channelPeople).toEqual([
    expect.objectContaining({ provider: 'feishu', name: '张三' }),
  ]);
  expect(
    (
      await send(
        w.lead,
        'DELETE',
        `/contacts/${zhang.id as string}/channelPeople/${detail.channelPeople[0].id as string}`,
      )
    ).status,
  ).toBe(204);
  expect(
    (await people()).filter((person) => person.senderId === 'ou_named'),
  ).toEqual([]);

  // Let go, they are found again by name: the one contact of the company called 张三.
  const third = await w.say('还是坏的', {
    mention: true,
    senderOpenId: 'ou_named',
  });
  await w.service.drain();
  expect((await contactOf(third)).id).toBe(zhang.id);
  // Matched by hand: another contact's page offers who wrote in the company's groups, saying whom each is now, and
  // takes one, letting their old match go.
  const other = await send(
    w.lead,
    'GET',
    `/contacts/${w.contact.id as string}`,
  );
  expect(other.body.data.channelsOn).toEqual(['feishu']);
  const candidates = (
    await send(
      w.lead,
      'GET',
      `/contacts/${w.contact.id as string}/channelCandidates/feishu?q=张`,
    )
  ).body.data as Body[];
  // Two of one name, told apart by the group each last wrote in.
  const groupName = (await w.groupOf()).name;
  expect(candidates).toEqual(
    expect.arrayContaining([
      {
        id: 'ou_named',
        name: '张三',
        group: groupName,
        contact: { id: zhang.id, name: '张三' },
      },
      {
        id: 'ou_namesake',
        name: '张三',
        group: groupName,
        contact: { id: namesakeContact.id, name: '张三' },
      },
    ]),
  );
  expect(candidates).toHaveLength(2);
  const matched = await send(
    w.lead,
    'POST',
    `/contacts/${w.contact.id as string}/channelPeople`,
    { provider: 'feishu', senderId: 'ou_named' },
  );
  expect(matched.body.data).toMatchObject({ provider: 'feishu', name: '张三' });
  expect(
    (await people()).filter((person) => person.senderId === 'ou_named'),
  ).toEqual([{ senderId: 'ou_named', contactId: w.contact.id, name: '张三' }]);
  // Someone who never wrote in the company's groups cannot be matched.
  expect(
    (
      await send(
        w.lead,
        'POST',
        `/contacts/${w.contact.id as string}/channelPeople`,
        { provider: 'feishu', senderId: 'ou_nobody' },
      )
    ).status,
  ).toBe(404);
  const fourth = await w.say('又坏了', {
    mention: true,
    senderOpenId: 'ou_named',
  });
  await w.service.drain();
  expect((await contactOf(fourth)).id).toBe(w.contact.id);
});

test('a thread continues its ticket both ways, and a finished ticket reopens whenever it is written in', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  const root = await w.open();
  const { ticketId } = await ticketOfMessage(connection, root);

  // A customer writing in the thread, with no mention, joins the ticket; it is signed when Feishu gives a name.
  await w.say('型号 X100', { rootId: root, senderOpenId: 'ou_named' });
  const entries = async () =>
    (await send(w.lead, 'GET', `/tickets/${ticketId}/entries`)).body
      .data as Body[];
  const customer = (await entries()).find(
    (entry) => entry.type === 'customerMessage',
  )!;
  expect(customer.content).toBe('张三：型号 X100');

  // A reply goes back into the thread, as the same one under a repeat.
  const before = sent.length;
  const replied = await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
    type: 'reply',
    content: '**请确认**',
    then: { transition: 'pause' },
  });
  expect(replied.status).toBe(201);
  await w.service.drain();
  expect(sent.length).toBe(before + 1);
  const reply = sent.at(-1)!;
  expect(reply.messageId).toBe(root);
  // The ticket says beside the reply that it went into the group, and from which bot.
  const replyEntry = (replied.body.data.entries as Body[]).find(
    (entry) => entry.type === 'reply',
  )!;
  const thread = (await send(w.lead, 'GET', `/tickets/${ticketId}/imThread`))
    .body.data;
  expect(thread.bot).toBe('Support Bot');
  expect(thread.deliveries).toContainEqual(
    expect.objectContaining({
      kind: 'reply',
      entryId: replyEntry.id,
      state: 'sent',
    }),
  );
  expect(reply.body.reply_in_thread).toBe(true);
  expect(reply.body.msg_type).toBe('post');
  // The bot posts it unsigned: no title over the words.
  expect(JSON.parse(reply.body.content as string)).toEqual({
    zh_cn: { content: [[{ tag: 'md', text: '**请确认**' }]] },
  });
  expect(reply.body.uuid).toBeTruthy();

  // A note stays here.
  await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
    type: 'note',
    content: '内部',
  });
  await w.service.drain();
  expect(sent.length).toBe(before + 1);

  // The customer's answer resumes it.
  await w.say('好的', { rootId: root });
  let state = (await send(w.lead, 'GET', `/tickets/${ticketId}`)).body.data;
  expect(state.status).toBe('open');

  // Finished: a message within the period reopens it.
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
  await w.say('还是不行', { rootId: root });
  state = (await send(w.lead, 'GET', `/tickets/${ticketId}`)).body.data;
  expect(state.status).toBe('open');

  // Long past the period, a chat thread still cannot be closed: what is written there reopens the ticket, as it is, with
  // nothing said back.
  state = (await send(w.lead, 'GET', `/tickets/${ticketId}`)).body.data;
  await send(w.lead, 'POST', `/lifecycles/tickets/${ticketId}/fire`, {
    transition: 'complete',
    requestId: randomUUID(),
    expectVersion: state.version,
  });
  await connection.query
    .updateTable('tickets')
    .set({ completedAt: new Date(Date.now() - 365 * 86_400_000) })
    .where('id', '=', ticketId)
    .execute();
  const quiet = sent.length;
  const late = await w.say('一年后', { rootId: root });
  expect(await ticketOfMessage(connection, late)).toMatchObject({
    state: 'handled',
    ticketId,
  });
  state = (await send(w.lead, 'GET', `/tickets/${ticketId}`)).body.data;
  expect(state.status).toBe('open');
  await w.service.drain();
  expect(sent.length).toBe(quiet);
});

test('a renamed group takes its new name, from the event or as its ticket is opened', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  await w.open();
  const before = (await w.groupOf()).name as string;

  // Feishu says the name changed.
  await w.service.chatUpdated(w.chatId, '改名后的群');
  expect((await w.groupOf()).name).toBe('改名后的群');
  // Another change of its settings, without the name: read from Feishu.
  chats.set(w.chatId, { name: '又改了', external: false });
  await w.service.chatUpdated(w.chatId, null);
  expect((await w.groupOf()).name).toBe('又改了');
  expect(before).not.toBe('又改了');

  // Renamed again without a word from Feishu: opening a ticket of the group reads its name, once ten minutes are past.
  const { ticketId } = await ticketOfMessage(connection, await w.open());
  chats.set(w.chatId, { name: '第三个名字', external: false });
  const later = Date.now() + 11 * 60_000;
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(later);
  try {
    await send(w.lead, 'GET', `/tickets/${ticketId}/imThread`);
  } finally {
    vi.useRealTimers();
  }
  expect((await w.groupOf()).name).toBe('第三个名字');
});

test('a topic closed in Feishu takes no reply until the customer writes there again', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  const root = await w.open();
  const { ticketId } = await ticketOfMessage(connection, root);
  const thread = async () =>
    (await send(w.lead, 'GET', `/tickets/${ticketId}/imThread`)).body.data;
  expect((await thread()).closed).toBe(false);

  // Closed in Feishu: the reply is refused there, once, and not tried again.
  replyStatus = { code: 230019, msg: 'topic closed' };
  await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
    type: 'reply',
    content: '还在吗',
  });
  await w.service.drain();
  const refusedThere = await thread();
  expect(refusedThere.closed).toBe(true);
  expect(refusedThere.deliveries[0]).toMatchObject({
    kind: 'reply',
    state: 'failed',
    attempts: 1,
    error: 'TOPIC_CLOSED',
  });

  // Meanwhile a reply has nowhere to go and is refused here; a note is not.
  const refused = await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
    type: 'reply',
    content: '再试一次',
  });
  expect(refused.status).toBe(400);
  expect(refused.body.error.reason).toBe('IM_THREAD_CLOSED');
  expect(
    (
      await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
        type: 'note',
        content: '话题被关了',
      })
    ).status,
  ).toBe(201);

  // Opened again in Feishu, the customer writes there: replies go again.
  replyStatus = { code: 0, msg: 'ok' };
  await w.say('我又来了', { rootId: root });
  expect((await thread()).closed).toBe(false);
  expect(
    (
      await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
        type: 'reply',
        content: '收到',
      })
    ).status,
  ).toBe(201);
});

test('with Feishu turned off its tickets take no reply, saying so, and notes still', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  const root = await w.open();
  const { ticketId } = await ticketOfMessage(connection, root);
  const detail = async () =>
    (await send(w.lead, 'GET', `/tickets/${ticketId}`)).body.data;
  expect((await detail()).replyChannelOff).toBeNull();

  const off = await send(w.lead, 'PUT', '/supportFeishu', {
    appId: 'cli_test',
    domain: 'feishu',
    enabled: false,
  });
  expect(off.status).toBe(200);
  expect((await detail()).replyChannelOff).toBe('feishu');
  const refused = await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
    type: 'reply',
    content: '还在吗',
  });
  expect(refused.status).toBe(400);
  expect(refused.body.error.reason).toBe('CHANNEL_OFF');
  expect(
    (
      await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
        type: 'note',
        content: '飞书停用了',
      })
    ).status,
  ).toBe(201);

  // On again, replies go again.
  await send(w.lead, 'PUT', '/supportFeishu', {
    appId: 'cli_test',
    domain: 'feishu',
    enabled: true,
  });
  expect((await detail()).replyChannelOff).toBeNull();
  expect(
    (
      await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
        type: 'reply',
        content: '收到',
      })
    ).status,
  ).toBe(201);
});

test('in an external group our own colleagues are not the customer', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  chats.set(w.chatId, { name: '外部群', external: true });
  const root = await w.open();
  const { ticketId } = await ticketOfMessage(connection, root);
  expect((await w.groupOf()).external).toBe(true);
  const sentBefore = sent.length;
  await w.say('我们看一下', {
    rootId: root,
    senderTenantKey: OWN_TENANT,
    senderOpenId: 'ou_named',
  });
  await w.service.drain();
  const entries = (await send(w.lead, 'GET', `/tickets/${ticketId}/entries`))
    .body.data as Body[];
  const note = entries.find((entry) => entry.content === '我们看一下')!;
  // The customer read it in their group: the reply it is, not sent there again.
  expect(note).toMatchObject({ type: 'reply', customerVisible: true });
  // Its words as written; who said it is the name Feishu gives them, which the ticket shows as its author.
  const thread = (await send(w.lead, 'GET', `/tickets/${ticketId}/imThread`))
    .body.data;
  expect(thread.colleagues).toEqual([{ entryId: note.id, name: '张三' }]);
  expect(entries.some((entry) => entry.type === 'customerMessage')).toBe(false);
  // Nothing is posted back: it is in the group already.
  expect(sent.length).toBe(sentBefore);

  // A colleague asking in the group for the customer opens the ticket under the group's default contact, and is
  // never made one of the customer's contacts.
  const asked = await w.say('客户的打印机坏了', {
    mention: true,
    senderTenantKey: OWN_TENANT,
    senderOpenId: 'ou_colleague',
  });
  await w.service.drain();
  const opened = await ticketOfMessage(connection, asked);
  expect(
    (await send(w.lead, 'GET', `/tickets/${opened.ticketId}`)).body.data
      .contact,
  ).toMatchObject({ id: w.contact.id });
  expect(
    await connection.query
      .selectFrom('supportImPeople')
      .select('id')
      .where('senderId', '=', 'ou_colleague')
      .execute(),
  ).toEqual([]);
});

test('a reply that cannot be sent is retried, then tells the owner and can be sent again', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  const root = await w.open();
  const { ticketId } = await ticketOfMessage(connection, root);
  const version = (await send(w.lead, 'GET', `/tickets/${ticketId}`)).body.data
    .version as number;
  const owned = await send(w.lead, 'PATCH', `/tickets/${ticketId}`, {
    version,
    ownerId: w.lead.user.id,
  });
  expect(owned.status).toBe(200);
  replyStatus = { code: 230002, msg: 'bot not in chat' };
  await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
    type: 'reply',
    content: '发不出去',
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
    state: 'pending',
    attempts: 1,
    lastError: '230002',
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

  const notices = await connection.query
    .selectFrom('supportNotices')
    .select('type')
    .where('factKey', '=', `ticketReplyUndelivered:${delivery.id as string}`)
    .execute();
  expect(notices).toEqual([{ type: 'ticketReplyUndelivered' }]);

  const panel = await send(w.agent, 'GET', `/tickets/${ticketId}/imThread`);
  expect(panel.status).toBe(200);
  const leadPanel = await send(w.lead, 'GET', `/tickets/${ticketId}/imThread`);
  expect(leadPanel.body.data.deliveries[0]).toMatchObject({
    state: 'failed',
    error: '230002',
  });

  replyStatus = { code: 0, msg: 'ok' };
  const before = sent.length;
  const retried = await send(
    w.lead,
    'POST',
    `/tickets/${ticketId}/imThread/deliveries/${delivery.id as string}/retry`,
  );
  expect(retried.status).toBe(204);
  await w.service.drain();
  expect(sent.length).toBe(before + 1);
  expect((await row()).state).toBe('sent');
  const again = await send(
    w.lead,
    'POST',
    `/tickets/${ticketId}/imThread/deliveries/${delivery.id as string}/retry`,
  );
  expect(again.status).toBe(409);
});

test('a group without threads is answered plainly, rich text and files read sensibly, and binding is checked', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  threadsSupported = false;
  const root = await w.open();
  expect(sent.at(-1)!.messageId).toBe(root);
  expect(sent.at(-1)!.body.reply_in_thread).toBe(false);
  threadsSupported = true;

  const post = await w.say('', {
    mention: true,
    messageType: 'post',
    content: JSON.stringify({
      title: '标题',
      content: [
        [
          { tag: 'at', user_id: BOT, user_name: 'Support Bot' },
          { tag: 'text', text: '正文' },
        ],
        [{ tag: 'img', image_key: 'img_1' }],
      ],
    }),
  });
  const postTicket = (await ticketOfMessage(connection, post)).ticketId;
  const posted = (await send(w.lead, 'GET', `/tickets/${postTicket}`)).body
    .data;
  expect(posted.title).toBe('标题');
  expect(posted.description).toBe('标题\n正文');
  // The image Feishu did not hand over is listed under the message with why, not said in its words.
  const refusedOf = async (ticketId: string) =>
    (await send(w.lead, 'GET', `/tickets/${ticketId}/imThread`)).body.data
      .refusedFiles;
  expect(await refusedOf(postTicket)).toEqual([
    {
      entryId: null,
      files: [
        {
          name: expect.stringMatching(/^image-.+-1$/u),
          reason: 'FILE_NOT_FETCHED',
        },
      ],
    },
  ]);

  const image = await w.say('', {
    mention: true,
    messageType: 'image',
    content: JSON.stringify({ image_key: 'img_2' }),
  });
  // Neither image is handed over (as an external group's are not): a ticket of only an image opens named for it, with
  // no words, and lists it as left out.
  const imageTicket = (await ticketOfMessage(connection, image)).ticketId;
  const imaged = (await send(w.lead, 'GET', `/tickets/${imageTicket}`)).body
    .data;
  expect(imaged.description).toBe('');
  expect(imaged.title).toMatch(/^image-.+-1$/u);
  expect(await refusedOf(imageTicket)).toMatchObject([
    { entryId: null, files: [{ reason: 'FILE_NOT_FETCHED' }] },
  ]);

  // Only a mention says nothing: no ticket from it.
  const empty = await w.say('', { mention: true });
  expect(await ticketOfMessage(connection, empty)).toMatchObject({
    state: 'ignored',
    reason: 'EMPTY',
    ticketId: null,
  });

  const group = await w.groupOf();
  const otherCompany = (
    await send(w.lead, 'POST', '/companies', {
      name: `别家${randomUUID()}`,
      ownerId: w.lead.user.id,
    })
  ).body.data as Body;
  const wrong = await send(
    w.lead,
    'PUT',
    `/supportFeishu/groups/${group.id as string}/binding`,
    {
      companyId: otherCompany.id,
      contactId: w.contact.id,
    },
  );
  expect(wrong.status).toBe(400);
  expect(wrong.body.error.reason).toBe('IM_BINDING_INVALID');
  expect(
    (
      await send(
        w.agent,
        'DELETE',
        `/supportFeishu/groups/${group.id as string}/binding`,
      )
    ).status,
  ).toBe(403);

  // A company with a bound group cannot go; unbound, new messages wait again and the old tickets stand.
  await connection.query
    .updateTable('messagingChats')
    .set({ subjectType: 'company', subjectId: otherCompany.id as string })
    .where('id', '=', group.id as string)
    .execute();
  const inUse = await send(w.lead, 'DELETE', `/companies/${otherCompany.id}`);
  expect(inUse.status).toBe(400);
  expect(inUse.body.error.reason).toBe('COMPANY_IN_USE');
  expect(
    (
      await send(
        w.lead,
        'DELETE',
        `/supportFeishu/groups/${group.id as string}/binding`,
      )
    ).status,
  ).toBe(204);
  const later = await w.say('解绑后', { mention: true });
  expect((await ticketOfMessage(connection, later)).state).toBe('waiting');
});

test('files cross both ways: what the thread posts is kept, a reply’s follow its words, and what cannot is said', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  const root = await w.open();
  const { ticketId } = await ticketOfMessage(connection, root);
  resources.set('img_ok', { type: 'image', mimeType: 'image/png', bytes: PNG });
  resources.set('file_ok', {
    type: 'file',
    mimeType: 'application/octet-stream',
    bytes: new TextEncoder().encode('paper jam at 10:02'),
  });
  // A web page: kept as bytes to download whatever it claims, never as a page to render.
  resources.set('file_claims_html', {
    type: 'file',
    mimeType: 'text/html',
    bytes: new TextEncoder().encode('<script>alert(1)</script>'),
  });
  resources.set('file_exe', {
    type: 'file',
    mimeType: 'application/octet-stream',
    bytes: new TextEncoder().encode('MZ'),
  });

  // An image, a named file, a program, and a post whose image Feishu does not hand over.
  const image = await w.say('', {
    rootId: root,
    messageType: 'image',
    content: JSON.stringify({ image_key: 'img_ok' }),
  });
  const file = await w.say('', {
    rootId: root,
    messageType: 'file',
    content: JSON.stringify({ file_key: 'file_ok', file_name: 'printer.log' }),
  });
  const claimed = await w.say('', {
    rootId: root,
    messageType: 'file',
    content: JSON.stringify({
      file_key: 'file_claims_html',
      file_name: 'page.html',
    }),
  });
  const program = await w.say('', {
    rootId: root,
    messageType: 'file',
    content: JSON.stringify({ file_key: 'file_exe', file_name: 'setup.exe' }),
  });
  const post = await w.say('', {
    rootId: root,
    messageType: 'post',
    content: JSON.stringify({
      content: [
        [{ tag: 'text', text: '截图' }],
        [{ tag: 'img', image_key: 'img_gone' }],
      ],
    }),
  });
  const entryOf = async (messageId: string) =>
    (
      (await connection.query
        .selectFrom('messagingInbound')
        .select(['resultId as entryId', 'state'])
        .where('messageId', '=', messageId)
        .executeTakeFirstOrThrow()) as { entryId: string; state: string }
    ).entryId;
  const contentOf = async (messageId: string) =>
    (
      (await connection.query
        .selectFrom('ticketEntries')
        .select('content')
        .where('id', '=', await entryOf(messageId))
        .executeTakeFirstOrThrow()) as { content: string }
    ).content;
  const filesOf = async (messageId: string) =>
    (await connection.query
      .selectFrom('supportFiles')
      .select(['filename', 'mimeType'])
      .where('ownerType', '=', 'ticketEntry')
      .where('ownerId', '=', await entryOf(messageId))
      .execute()) as { filename: string; mimeType: string }[];
  // Files alone carry no words standing in for them.
  expect(await contentOf(image)).toBe('');
  expect(await filesOf(image)).toEqual([
    {
      filename: expect.stringMatching(/^image-.+\.png$/u),
      mimeType: 'image/png',
    },
  ]);
  expect(await contentOf(file)).toBe('');
  expect(await filesOf(file)).toEqual([
    { filename: 'printer.log', mimeType: 'text/plain' },
  ]);
  expect(await filesOf(claimed)).toEqual([
    { filename: 'page.html', mimeType: 'application/octet-stream' },
  ]);
  expect(await contentOf(post)).toMatch(/截图$/u);
  expect(await filesOf(post)).toEqual([]);
  // An image between two lines of rich text stays where it was written.
  const between = await w.say('', {
    rootId: root,
    messageType: 'post',
    content: JSON.stringify({
      content: [
        [{ tag: 'text', text: '报错如下' }],
        [{ tag: 'img', image_key: 'img_ok' }],
        [{ tag: 'text', text: '图片看得到吗？' }],
      ],
    }),
  });
  const [placed] = (await connection.query
    .selectFrom('supportFiles')
    .select('id')
    .where('ownerType', '=', 'ticketEntry')
    .where('ownerId', '=', await entryOf(between))
    .execute()) as { id: string }[];
  expect(await contentOf(between)).toMatch(
    new RegExp(
      `^报错如下\\n\\n!\\[image-[^\\]]+\\.png\\]\\(attachment://${placed!.id}\\)\\n\\n图片看得到吗？$`,
      'u',
    ),
  );
  const left = (await send(w.lead, 'GET', `/tickets/${ticketId}/imThread`)).body
    .data.refusedFiles;
  expect(left).toEqual([
    {
      entryId: await entryOf(program),
      files: [{ name: 'setup.exe', reason: 'FILE_TYPE_BLOCKED' }],
    },
    {
      entryId: await entryOf(post),
      files: [
        {
          name: expect.stringMatching(/^image-.+-1$/u),
          reason: 'FILE_NOT_FETCHED',
        },
      ],
    },
  ]);

  // Words, images and other files go in one reply: the words with the images after them as one rich text, then each
  // other file as a message of its own.
  const shot = await upload(w.lead, 'shot.png', PNG, 'image/png');
  const notes = await upload(
    w.lead,
    'notes.txt',
    new TextEncoder().encode('steps'),
    'text/plain',
  );
  const before = sent.length;
  const replied = await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
    type: 'reply',
    content: '请看附件',
    fileIds: [shot, notes],
  });
  expect(replied.status).toBe(201);
  await w.service.drain();
  const out = sent.slice(before);
  expect(out.map((message) => message.body.msg_type)).toEqual(['post', 'file']);
  expect(
    out.every(
      (message) => message.messageId === root && message.body.reply_in_thread,
    ),
  ).toBe(true);
  expect(JSON.parse(out[0].body.content as string)).toEqual({
    zh_cn: {
      content: [
        [{ tag: 'md', text: '请看附件' }],
        [{ tag: 'img', image_key: expect.stringMatching(/^img_up_/u) }],
      ],
    },
  });
  expect(JSON.parse(out[1].body.content as string)).toEqual({
    file_key: expect.stringMatching(/^file_up_/u),
  });
  expect(uploads.at(-1)!.raw).toContain('notes.txt');
  expect(uploads.at(-1)!.raw).toContain('stream');

  // A reply whose text still names an image, as one written before files were listed under the text, keeps it where it
  // was written.
  const inline = await upload(w.lead, 'inline.png', PNG, 'image/png');
  const old = sent.length;
  await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
    type: 'reply',
    content: `请看附件\n\n![inline.png](attachment://${inline})\n\n日志稍后发`,
    fileIds: [inline],
  });
  await w.service.drain();
  const written = sent.slice(old);
  expect(written.map((message) => message.body.msg_type)).toEqual(['post']);
  expect(JSON.parse(written[0].body.content as string)).toEqual({
    zh_cn: {
      content: [
        [{ tag: 'md', text: '请看附件' }],
        [{ tag: 'img', image_key: expect.stringMatching(/^img_up_/u) }],
        [{ tag: 'md', text: '日志稍后发' }],
      ],
    },
  });

  // An image attached rather than written in comes after the words, in the same rich text.
  const attached = await upload(w.lead, 'after.png', PNG, 'image/png');
  const third = sent.length;
  await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
    type: 'reply',
    content: '截图在下面',
    fileIds: [attached],
  });
  await w.service.drain();
  const together = sent.slice(third);
  expect(together.map((message) => message.body.msg_type)).toEqual(['post']);
  expect(JSON.parse(together[0].body.content as string)).toEqual({
    zh_cn: {
      content: [
        [{ tag: 'md', text: '截图在下面' }],
        [{ tag: 'img', image_key: expect.stringMatching(/^img_up_/u) }],
      ],
    },
  });

  // Refused uploads (no `im:resource`) are not tried again: the words go, then how many files did not.
  uploadStatus = { code: 99991672, msg: 'Access denied' };
  const more = await upload(w.lead, 'more.png', PNG, 'image/png');
  const second = sent.length;
  await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
    type: 'reply',
    content: '再看这张',
    fileIds: [more],
  });
  await w.service.drain();
  const refused = sent.slice(second);
  expect(refused.map((message) => message.body.msg_type)).toEqual([
    'post',
    'post',
  ]);
  expect(refused[1].body.content).toContain('1 个附件未随消息发送');
  const delivery = (await connection.query
    .selectFrom('messagingOutbound')
    .select(['state', 'content'])
    .where('subjectId', '=', ticketId)
    .where('kind', '=', 'reply')
    .orderBy('createdAt', 'desc')
    .limit(1)
    .executeTakeFirstOrThrow()) as { state: string; content: string };
  expect(delivery).toEqual({ state: 'sent', content: '再看这张' });
});

test('in a bound topic group a customer’s new topic opens a ticket without a mention; elsewhere a mention is still needed', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  chats.set(w.chatId, { name: '话题群', external: true, topic: true });
  const ticketsOf = async (ids: string[]) =>
    Promise.all(
      ids.map(async (id) =>
        connection.query
          .selectFrom('messagingInbound')
          .select('subjectId as ticketId')
          .where('messageId', '=', id)
          .executeTakeFirst(),
      ),
    );

  // In a group the bot does not know yet, a new topic without a mention is not kept.
  const early = await w.say('绑定前的话题');
  expect(await ticketsOf([early])).toEqual([undefined]);
  await w.say('先开通', { mention: true });
  await w.bind();

  const topic = await w.say('新话题：打印机坏了');
  const [opened] = await ticketsOf([topic]);
  expect(opened?.ticketId).toBeTruthy();
  // A reply in its thread joins it, still without a mention.
  const reply = await w.say('型号 X100', { rootId: topic });
  expect((await ticketsOf([reply]))[0]?.ticketId).toBe(opened?.ticketId);

  // Our own colleague's new topic in an external group is not a customer asking.
  const ours = await w.say('公告', { senderTenantKey: OWN_TENANT });
  expect(await ticketsOf([ours])).toEqual([undefined]);

  // An ordinary group still needs a mention.
  const plain = 'oc_plain_group';
  chats.set(plain, { name: '普通群', external: false });
  await w.say('先开通', { mention: true, chat: plain });
  await w.bind(plain);
  const chatter = await w.say('闲聊', { chat: plain });
  expect(await ticketsOf([chatter])).toEqual([undefined]);
});

test('a group the bot is added to appears at once, and as a topic group needs no mention from first to last', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  chats.set(w.chatId, { name: '新话题群', external: true, topic: true });
  await w.service.addChat(w.chatId);
  await w.service.addChat(w.chatId);
  const groups = (await send(w.lead, 'GET', '/supportFeishu/groups')).body
    .data as Body[];
  expect(groups.filter(({ chatId }) => chatId === w.chatId)).toEqual([
    expect.objectContaining({ name: '新话题群', company: null, waiting: 0 }),
  ]);

  // A topic before the binding waits, counted on the group, and becomes a ticket once it is bound.
  const topic = await w.say('一上来就是一大段问题描述');
  expect(await w.groupOf()).toMatchObject({ company: null, waiting: 1 });
  await w.bind();
  const row = await connection.query
    .selectFrom('messagingInbound')
    .select('subjectId as ticketId')
    .where('messageId', '=', topic)
    .executeTakeFirst();
  expect(row?.ticketId).toBeTruthy();
});

test('what the bot says by itself is set per channel, in the customer’s language, and the acknowledgement can be turned off', async ({
  app,
  testApp,
  request,
}) => {
  const w = await world(testApp, app);
  expect((await request('/supportFeishu/autoReplies')).status).toBe(401);
  expect(
    (await send(w.agent, 'GET', '/supportFeishu/autoReplies')).status,
  ).toBe(403);
  expect(
    (
      await send(w.agent, 'PUT', '/supportFeishu/autoReplies', {
        ackEnabled: false,
        texts: {},
      })
    ).status,
  ).toBe(403);
  const shipped = (await send(w.lead, 'GET', '/supportFeishu/autoReplies')).body
    .data as Body;
  expect(shipped.ackEnabled).toBe(true);
  expect((shipped.texts as any).ack['ja-JP']).toContain('#{{number}}');

  // Changed in one language; the others stay as shipped.
  const saved = await send(w.lead, 'PUT', '/supportFeishu/autoReplies', {
    ackEnabled: true,
    texts: { ack: { 'zh-CN': '收到啦，单号 #{{number}}' } },
  });
  expect(saved.status).toBe(200);
  expect((saved.body.data as any).texts.ack['zh-CN']).toBe(
    '收到啦，单号 #{{number}}',
  );
  expect((saved.body.data as any).texts.ack['en-US']).toContain('Received');

  // A Chinese question is acknowledged in Chinese, as changed; an English one in English.
  await w.open('打印机坏了');
  expect(JSON.stringify(sent.at(-1)!.body)).toContain('收到啦，单号 #');
  await w.say('The printer is broken', { mention: true });
  expect(JSON.stringify(sent.at(-1)!.body)).toContain('Received. Ticket #');

  // Turned off, a new ticket is not acknowledged.
  await send(w.lead, 'PUT', '/supportFeishu/autoReplies', {
    ackEnabled: false,
    texts: {},
  });
  const before = sent.length;
  await w.say('又坏了', { mention: true });
  expect(sent.length).toBe(before);
});

test('a group that is gone is removed by hand or when Feishu says it was disbanded; its tickets stay and stop replying there', async ({
  app,
  testApp,
  request,
  connection,
}) => {
  const w = await world(testApp, app);
  const root = await w.open();
  const { ticketId } = await ticketOfMessage(connection, root);
  const group = await w.groupOf();
  const path = `/supportFeishu/groups/${group.id as string}`;

  expect((await request(path, { method: 'DELETE' })).status).toBe(401);
  expect((await send(w.agent, 'DELETE', path)).status).toBe(403);
  expect(
    (await send(w.lead, 'DELETE', '/supportFeishu/groups/missing')).status,
  ).toBe(404);

  // A reply that has not gone yet is dropped with the group.
  await connection.query
    .insertInto('messagingOutbound')
    .values({
      id: randomUUID(),
      key: randomUUID(),
      platform: 'feishu',
      connectionId: w.service.connectionId,
      subjectType: 'ticket',
      subjectId: ticketId,
      resultId: null,
      kind: 'reply',
      chatId: w.chatId,
      targetMessageId: root,
      content: '未发出',
      state: 'failed',
      attempts: 4,
      createdAt: new Date(),
    })
    .execute();
  expect((await send(w.lead, 'DELETE', path)).status).toBe(204);
  expect(await w.groupOf()).toBeUndefined();
  const left = await connection.query
    .selectFrom('messagingOutbound')
    .select('state')
    .where('chatId', '=', w.chatId)
    .execute();
  expect(left.map(({ state }: { state: string }) => state)).not.toContain(
    'failed',
  );

  // The ticket stays, and says it has no group any more. A reply has nowhere to reach the customer, so it is refused
  // and nothing is written; a note still is.
  expect((await send(w.lead, 'GET', `/tickets/${ticketId}`)).status).toBe(200);
  expect(
    (await send(w.lead, 'GET', `/tickets/${ticketId}/imThread`)).body.data
      .group,
  ).toBeNull();
  const before = sent.length;
  const refused = await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
    type: 'reply',
    content: '还在吗',
  });
  expect(refused.status).toBe(400);
  expect(refused.body.error.reason).toBe('IM_GROUP_REMOVED');
  expect(
    (
      await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
        type: 'note',
        content: '群没了',
      })
    ).status,
  ).toBe(201);
  await w.service.drain();
  expect(sent.length).toBe(before);
  await w.say('补充', { rootId: root });
  const entries = (await send(w.lead, 'GET', `/tickets/${ticketId}/entries`))
    .body.data as Body[];
  expect(entries.some((entry) => entry.content === '补充')).toBe(false);

  // Mentioned again, it comes back unbound.
  await w.say('又来了', { mention: true });
  expect(await w.groupOf()).toMatchObject({ company: null, waiting: 1 });

  // Feishu saying it was disbanded removes it the same way; another group stays.
  const other = 'oc_still_here';
  chats.set(other, { name: '另一个群', external: false });
  await w.say('在吗', { mention: true, chat: other });
  await w.service.disbanded(w.chatId);
  expect(await w.groupOf()).toBeUndefined();
  expect(await w.groupOf(other)).toBeDefined();
});

test('handled messages go after a month; what still needs a person stays', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  const waiting = await w.say('等绑定', { mention: true });
  await w.service.prune(new Date(Date.now() + 40 * 86_400_000));
  expect((await ticketOfMessage(connection, waiting)).state).toBe('waiting');
  await w.bind();
  await w.service.prune(new Date(Date.now() + 40 * 86_400_000));
  expect(
    await connection.query
      .selectFrom('messagingInbound')
      .select('id')
      .where('messageId', '=', waiting)
      .execute(),
  ).toEqual([]);
});

test('the group chats item manages every chat channel’s groups, a person channel’s customers too, without the connection', async ({
  app,
  testApp,
}) => {
  const w = await world(testApp, app);
  await w.open();
  const group = await w.groupOf();
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const created = await send(admin, 'POST', '/authorization/permissionSets', {
    key: 'group-keeper',
    title: 'Group keeper',
    grants: [
      {
        resource: { type: 'settings', id: 'support.imGroups' },
        actions: [{ action: 'read' }, { action: 'update' }],
      },
    ],
  });
  expect(created.status).toBe(201);
  const keeper = await person(testApp, admin, 'fskeeper', ['group-keeper']);
  expect((await send(keeper, 'GET', '/supportFeishu')).status).toBe(403);
  expect((await send(keeper, 'GET', '/supportFeishu/autoReplies')).status).toBe(
    403,
  );
  const list = await send(keeper, 'GET', '/supportFeishu/groups');
  expect(list.status).toBe(200);
  expect((list.body.data as Body[]).map(({ id }) => id)).toContain(group.id);
  expect(
    (
      await send(
        keeper,
        'DELETE',
        `/supportFeishu/groups/${group.id as string}/binding`,
      )
    ).status,
  ).toBe(204);
  // A person channel's customers are bound on its page under Support > Channels too, without its connection.
  expect((await send(keeper, 'GET', '/supportWhatsapp/groups')).status).toBe(
    200,
  );
  expect((await send(keeper, 'GET', '/supportWhatsapp')).status).toBe(403);
  const after = (await send(keeper, 'GET', '/supportFeishu/groups')).body
    .data as Body[];
  // The sidebar's entries: which group channels are in use, for whoever may read the groups.
  expect((await send(w.agent, 'GET', '/supportImGroups/channels')).status).toBe(
    403,
  );
  const channels = await send(keeper, 'GET', '/supportImGroups/channels');
  expect(channels.status).toBe(200);
  expect(
    (channels.body.data as Body[]).map(({ provider }) => provider),
  ).toEqual(['discord', 'slack', 'teams', 'whatsapp', 'feishu', 'wechat']);
  expect(
    (channels.body.data as Body[]).find(
      ({ provider }) => provider === 'feishu',
    ),
  ).toMatchObject({
    connected: true,
    groups: after.length,
    // A group counts once when it needs someone: unbound (as the one just unbound is), or with messages waiting or
    // failed.
    pending: after.filter(
      (row) =>
        !row.company || Number(row.waiting) > 0 || Number(row.failed) > 0,
    ).length,
  });
  expect(after.find(({ id }) => id === group.id)?.company).toBeNull();
});

test('removing the bot forgets its group, keeps tickets, and cancels queued replies', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  const root = await w.open();
  const { ticketId } = await ticketOfMessage(connection, root);
  const other = 'oc_other_group';
  chats.set(other, { name: 'Other group', external: true });
  await w.say('hello', { mention: true, chat: other });
  await connection.query
    .insertInto('messagingOutbound')
    .values({
      id: randomUUID(),
      key: randomUUID(),
      platform: 'feishu',
      connectionId: w.service.connectionId,
      subjectType: 'ticket',
      subjectId: ticketId,
      kind: 'reply',
      chatId: w.chatId,
      targetMessageId: root,
      content: 'queued',
      state: 'pending',
      attempts: 0,
      createdAt: new Date(),
    })
    .execute();
  await w.service.botRemoved(w.chatId);
  await w.service.botRemoved(w.chatId);
  expect(await w.groupOf()).toBeUndefined();
  expect(await w.groupOf(other)).toBeDefined();
  expect((await send(w.lead, 'GET', `/tickets/${ticketId}`)).status).toBe(200);
  const before = sent.length;
  const reply = await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
    type: 'reply',
    content: 'hello',
  });
  expect(reply.status).toBe(400);
  expect(reply.body.error.reason).toBe('IM_GROUP_REMOVED');
  await w.service.drain();
  expect(sent.length).toBe(before);
  expect(
    await connection.query
      .selectFrom('messagingOutbound')
      .select('id')
      .where('chatId', '=', w.chatId)
      .where('state', '!=', 'sent')
      .execute(),
  ).toEqual([]);
});

test('the official event dispatcher routes bot removal to group cleanup', async ({
  app,
  testApp,
}) => {
  const w = await world(testApp, app);
  await w.open();
  let dispatcher: EventDispatcher | undefined;
  const start = vi
    .spyOn(WSClient.prototype, 'start')
    .mockImplementation((options) => {
      dispatcher = options.eventDispatcher;
      return Promise.resolve();
    });
  const closeSocket = vi
    .spyOn(WSClient.prototype, 'close')
    .mockImplementation(() => undefined);
  const close = new FeishuGateway(
    { appId: 'test', appSecret: 'test', domain: 'feishu' },
    base,
  ).connect({
    onMessage: () => Promise.resolve(),
    onBotAdded: () => Promise.resolve(),
    onDisbanded: () => Promise.resolve(),
    onChatUpdated: () => Promise.resolve(),
    onBotRemoved: (chatId) => w.service.botRemoved(chatId),
    onReady: () => undefined,
    onError: (error) => {
      throw error;
    },
  });
  try {
    await dispatcher!.invoke(
      {
        schema: '2.0',
        header: {
          event_type: 'im.chat.member.bot.deleted_v1',
          event_id: randomUUID(),
        },
        event: { chat_id: w.chatId },
      },
      { needCheck: false },
    );
    expect(await w.groupOf()).toBeUndefined();
  } finally {
    close();
    start.mockRestore();
    closeSocket.mockRestore();
  }
});
