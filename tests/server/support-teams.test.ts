import { uploadSupportFile } from '../helpers/support-upload.js';
import { randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { findUndeclaredApiRoutes } from '@nocobase/app-server/router';
import { createAppTest } from '@nocobase/app-testing/server';
import { unzipSync } from 'fflate';
import { exportJWK, generateKeyPair, SignJWT, type CryptoKey } from 'jose';
import { afterAll, beforeAll, beforeEach, expect } from 'vitest';

import type { Application } from '@nocobase/app-server/application';
import { createSupportTestServer } from '../helpers/support-test-server.js';
import { teamsWebhookRoutes } from '../../server/routes/support/teams.js';
import { drainConnectionWebhooks } from '../helpers/connection-webhooks.js';

// Microsoft is played by a local server, and each activity is signed with a key it publishes, so the real checks on the
// public address are what is tested.
const APP_ID = '11111111-1111-1111-1111-111111111111';
const TENANT = '22222222-2222-2222-2222-222222222222';
const OTHER_TENANT = '33333333-3333-3333-3333-333333333333';
const SECRET = 'teams-secret';
const BOT = `28:${APP_ID}`;
const CUSTOMER = '29:customer';
const COLLEAGUE = '29:colleague';
const GUEST = '29:guest';
const TEAM = '19:team@thread.tacv2';
const ISSUER = 'https://api.botframework.com';

const PORT = 51000 + Math.floor(Math.random() * 9000);
const origin = `http://127.0.0.1:${PORT}`;
const serviceUrl = `${origin}/smba/`;
let microsoft: Server;
let privateKey: CryptoKey;
let strangerKey: CryptoKey;
let publicJwk: Record<string, unknown>;

const posted: { conversation: string; text: string; body: any }[] = [];
let imagePostError: { status: number; code: string; name?: string } | null =
  null;
let postError: { status: number; code: string } | null = null;
const signIns: { url: string; body: URLSearchParams }[] = [];
let memberLookups = 0;
let outsideRequests = 0;
let teamName = 'Acme team';
const teamChannels = new Map<string, string>();

let graphRoles: string[] = [];
let graphTokenError = false;
let graphTokenNonJson = false;
let graphDownloadError = false;
let graphFailures = 0;
let graphDenied = false;
let sharesDenied = false;
let loseUploadReply = false;
let failLink = false;
let graphSize = 5;
let graphRedirect = '';
let graphDownloadCount = 0;
let graphTokenLeaks = 0;
let folderCalls = 0;
let graphCalls = 0;
const graphMessages = new Map<
  string,
  { contentType: string; contentUrl: string; name: string }[]
>();
const graphUploads = new Map<
  string,
  { id: string; name: string; webUrl: string; bytes: string }
>();
const uploadAttempts: string[] = [];
const GRAPH_TEAM = '44444444-4444-4444-4444-444444444444';
const graphToken = () =>
  `e30.${Buffer.from(JSON.stringify({ roles: graphRoles })).toString('base64url')}.signature`;

beforeAll(async () => {
  const pair = await generateKeyPair('RS256');
  privateKey = pair.privateKey;
  strangerKey = (await generateKeyPair('RS256')).privateKey;
  publicJwk = {
    ...(await exportJWK(pair.publicKey)),
    kid: 'test',
    alg: 'RS256',
    use: 'sig',
  };
  microsoft = createServer((request, response) => {
    let raw = '';
    request.on('data', (chunk) => {
      raw += String(chunk);
    });
    request.on('end', () => {
      const url = decodeURIComponent((request.url ?? '').split('?')[0]);
      const answer = (value: unknown, status = 200) => {
        response.statusCode = status;
        response.setHeader('content-type', 'application/json');
        response.end(JSON.stringify(value));
      };
      if (url === '/outside') {
        outsideRequests++;
        response.setHeader('content-type', 'image/png');
        response.end(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
        return;
      }
      if (url === '/keys') {
        answer({ keys: [publicJwk] });
        return;
      }
      if (url.endsWith('/oauth2/v2.0/token')) {
        const body = new URLSearchParams(raw);
        signIns.push({ url, body });
        if (body.get('client_secret') !== SECRET) {
          answer({ error: 'invalid_client', error_codes: [7000215] }, 401);
          return;
        }
        if (
          graphTokenError &&
          body.get('scope') === 'https://graph.microsoft.com/.default'
        ) {
          graphFailures++;
          if (graphTokenNonJson) {
            response.statusCode = 503;
            response.end('Service unavailable');
            return;
          }
          answer({ error: 'temporarily_unavailable' }, 503);
          return;
        }
        answer({
          access_token:
            body.get('scope') === 'https://graph.microsoft.com/.default'
              ? graphToken()
              : 'bot-token',
          expires_in: 3600,
        });
        return;
      }
      if (url.startsWith('/download/')) {
        graphDownloadCount++;
        if (request.headers.authorization) graphTokenLeaks++;
        if (url.endsWith('/again')) {
          response.writeHead(302, { location: `${origin}/outside` });
          response.end();
          return;
        }
        response.setHeader('content-type', 'text/plain');
        response.end('hello');
        return;
      }
      if (url.startsWith('/graph/')) {
        graphCalls++;
        if (request.headers.authorization !== `Bearer ${graphToken()}`) {
          answer({ error: { code: 'InvalidToken' } }, 401);
          return;
        }
        if (graphDenied) {
          answer({ error: { code: 'accessDenied' } }, 403);
          return;
        }
        const api = url.slice('/graph'.length);
        if (api.endsWith('/filesFolder')) {
          folderCalls++;
          answer({
            id: 'folder',
            webUrl: `${origin}/sites/support/files`,
            parentReference: { driveId: 'drive' },
          });
          return;
        }
        if (api.includes('/messages/')) {
          answer({
            attachments: graphMessages.get(api.split('/').at(-1)!) ?? [],
          });
          return;
        }
        const metadata = {
          id: 'doc',
          name: 'customer.txt',
          size: graphSize,
          webUrl: `${origin}/sites/support/files/customer.txt`,
          file: { mimeType: 'text/plain' },
          parentReference: { driveId: 'drive' },
        };
        if (api.startsWith('/shares/')) {
          if (sharesDenied) answer({ error: { code: 'accessDenied' } }, 403);
          else answer(metadata);
          return;
        }
        if (api === '/drives/drive/items/doc/content') {
          if (graphDownloadError) {
            graphFailures++;
            answer({ error: { code: 'ServiceUnavailable' } }, 503);
            return;
          }
          response.writeHead(302, {
            location: graphRedirect || `${origin}/download/doc`,
          });
          response.end();
          return;
        }
        const filePath =
          /^\/drives\/drive\/items\/folder:\/(.+?)(:\/content)?$/.exec(api);
        if (filePath) {
          const name = filePath[1]!;
          if (name === 'customer.txt' && !filePath[2]) {
            answer(metadata);
            return;
          }
          if (filePath[2] && request.method === 'PUT') {
            uploadAttempts.push(name);
            graphUploads.set(name, {
              id: name,
              name,
              webUrl: `${origin}/sites/support/files/${name}`,
              bytes: raw,
            });
            if (loseUploadReply) {
              loseUploadReply = false;
              answer({ error: { code: 'ServiceUnavailable' } }, 503);
              return;
            }
            answer(graphUploads.get(name), 201);
            return;
          }
          const item = graphUploads.get(name);
          if (item) answer(item);
          else answer({ error: { code: 'itemNotFound' } }, 404);
          return;
        }
        answer({ error: { code: 'notFound' } }, 404);
        return;
      }
      if (request.headers.authorization !== 'Bearer bot-token') {
        answer({ error: { code: 'Unauthorized' } }, 401);
        return;
      }
      if (url.startsWith('/smba/images/')) {
        if (url.endsWith('gone.png')) {
          answer({ error: 'gone' }, 404);
          return;
        }
        if (url.endsWith('large.png')) {
          response.setHeader('content-length', String(30 * 1024 * 1024));
          response.end();
          return;
        }
        if (url.endsWith('redirect.png')) {
          response.writeHead(302, { location: `${origin}/outside` });
          response.end();
          return;
        }
        response.setHeader('content-type', 'image/png');
        response.end(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
        return;
      }
      const api = url.replace(/^\/smba\/v3\//, '');
      const member = /^conversations\/(.+)\/members\/(.+)$/.exec(api);
      if (member) {
        memberLookups++;
        const [, scope, id] = member;
        // Someone from outside is on the channel's list, not the team's.
        if (id === CUSTOMER && scope === TEAM) {
          answer({ error: { code: 'MemberNotFoundInConversation' } }, 404);
          return;
        }
        answer({
          id,
          name: `name-${id.slice(3)}`,
          tenantId: id === CUSTOMER ? OTHER_TENANT : TENANT,
          userRole: id === GUEST ? 'guest' : 'user',
        });
        return;
      }
      const teams = /^teams\/([^/]+)(\/conversations)?$/.exec(api);
      if (teams) {
        answer(
          teams[2]
            ? {
                conversations: [...teamChannels].map(([id, name]) => ({
                  id,
                  name,
                })),
              }
            : { id: teams[1], name: teamName, aadGroupId: GRAPH_TEAM },
        );
        return;
      }
      const activities = /^conversations\/(.+)\/activities$/.exec(api);
      if (activities && request.method === 'POST') {
        if (postError) {
          answer({ error: { code: postError.code } }, postError.status);
          return;
        }
        const body = JSON.parse(raw) as {
          text: string;
          attachments?: { name: string }[];
        };
        if (failLink && body.text?.includes('/sites/support/files/')) {
          failLink = false;
          answer({ error: { code: 'ServiceUnavailable' } }, 503);
          return;
        }
        if (
          body.attachments?.length &&
          imagePostError &&
          (!imagePostError.name ||
            body.attachments[0]?.name === imagePostError.name)
        ) {
          const error = imagePostError;
          imagePostError = null;
          answer({ error: { code: error.code } }, error.status);
          return;
        }
        posted.push({ conversation: activities[1], text: body.text, body });
        answer({ id: `${Date.now()}` }, 201);
        return;
      }
      answer({ error: { code: 'NotFound' } }, 404);
    });
  });
  await new Promise<void>((resolve) => {
    microsoft.listen(PORT, '127.0.0.1', resolve);
  });
});
afterAll(async () => {
  microsoft.closeAllConnections();
  await new Promise((resolve) => microsoft.close(resolve));
});
beforeEach(() => {
  postError = null;
  imagePostError = null;
  teamName = 'Acme team';
  teamChannels.clear();
  graphRoles = [];
  graphTokenError = false;
  graphTokenNonJson = false;
  graphDownloadError = false;
  graphDenied = false;
  sharesDenied = false;
  loseUploadReply = false;
  failLink = false;
  graphSize = 5;
  graphRedirect = '';
  graphMessages.clear();
  graphUploads.clear();
  uploadAttempts.length = 0;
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
    discord: { gateway: false },
    teams: {
      loginUrl: origin,
      keysUrl: `${origin}/keys`,
      graphUrl: `${origin}/graph`,
    },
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
): Promise<{ status: number; body: Body; raw: Response }> {
  const response = await session.fetch(path, {
    method,
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost',
      'Idempotency-Key': `${Date.now()}.${randomUUID()}`,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const clone = response.clone();
  const text = await response.text();
  let parsed: Body = {};
  try {
    parsed = (text ? JSON.parse(text) : {}) as Body;
  } catch {
    // A file, not JSON.
  }
  return { status: response.status, body: parsed, raw: clone };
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

const sign = (
  claims: Record<string, unknown> = {},
  options: {
    key?: CryptoKey;
    issuer?: string;
    audience?: string;
    expires?: string;
  } = {},
) =>
  new SignJWT({ serviceurl: serviceUrl, ...claims })
    .setProtectedHeader({ alg: 'RS256', kid: 'test' })
    .setIssuer(options.issuer ?? ISSUER)
    .setAudience(options.audience ?? APP_ID)
    .setIssuedAt()
    .setExpirationTime(options.expires ?? '5m')
    .sign(options.key ?? privateKey);

let worlds = 0;
let activityId = 1700000000000;

async function world(testApp: TestApp, app: { container: any }, teamId = TEAM) {
  const n = ++worlds;
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const lead = await person(testApp, admin, `tmlead${n}`, [
    'support-supervisor',
  ]);
  const agent = await person(testApp, admin, `tmagent${n}`, ['support-agent']);
  const company = (
    await send(lead, 'POST', '/companies', {
      name: `Teams 客户${n}`,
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
  const saved = await send(lead, 'PUT', '/supportTeams', {
    appId: APP_ID,
    appSecret: SECRET,
    tenantId: TENANT,
    multiTenant: false,
    enabled: true,
  });
  expect(saved.status).toBe(200);
  const channel = `19:ch${n}@thread.tacv2`;
  teamChannels.set(channel, 'support');
  const routes = await teamsWebhookRoutes.createRouter(
    app as unknown as Application,
  );
  // The address keeps what it proves in the connection's inbox; the inbox hands it on at once here.
  const deliver = async (activity: Body, token?: string | null) => {
    const good = await sign();
    const response = (await routes.request('/webhooks/teams', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(token === null ? {} : { authorization: `Bearer ${token ?? good}` }),
      },
      body: JSON.stringify(activity),
    })) as Response;
    await drainConnectionWebhooks(app as unknown as Application);
    return response;
  };
  const service = () => {
    const { supportTeamsToken } = tokens;
    return app.container.resolve(supportTeamsToken).channel();
  };
  const say = async (text: string, options: Body = {}) => {
    const id = options.id ?? String(++activityId);
    const delivered = await deliver({
      type: 'message',
      id,
      channelId: 'msteams',
      serviceUrl,
      text,
      from: { id: CUSTOMER, name: 'Sam' },
      recipient: { id: BOT },
      conversation: { id: `${channel};messageid=${options.thread ?? id}` },
      channelData: {
        team: { id: teamId },
        channel: { id: channel },
        tenant: { id: TENANT },
      },
      entities: [],
      ...options,
    });
    expect(delivered.status).toBe(200);
    await service().drain();
    return id as string;
  };
  const mention = {
    entities: [
      { type: 'mention', text: '<at>Bot</at>', mentioned: { id: BOT } },
    ],
  };
  const group = async (): Promise<Body> =>
    (
      (await send(lead, 'GET', '/supportTeams/groups')).body.data as Body[]
    ).find(({ chatId }) => chatId === channel) as Body;
  const bind = async () => {
    const found = await group();
    const bound = await send(
      lead,
      'PUT',
      `/supportTeams/groups/${found.id as string}/binding`,
      { companyId: company.id, contactId: contact.id },
    );
    expect(bound.status).toBe(200);
    await service().drain();
  };
  const open = async () => {
    await say('<at>Bot</at> set up', mention);
    await bind();
    return say('<at>Bot</at> the printer is down', mention);
  };
  const row = async (connection: any, thread: string, id: string) =>
    (await connection.query
      .selectFrom('messagingInbound')
      .select([
        'platform as provider',
        'subjectId as ticketId',
        'state',
        'reason',
        'chatId',
      ])
      .where('messageId', '=', `${channel};messageid=${thread}|${id}`)
      .executeTakeFirstOrThrow()) as Body;
  return {
    lead,
    agent,
    company,
    contact,
    channel,
    mention,
    deliver,
    say,
    group,
    bind,
    open,
    row,
    service,
  };
}

const tokens = await import('../../server/providers/support-teams.js');

test('only who may manage it connects Teams; the sign-in is checked and the secret never comes back', async ({
  app,
  testApp,
  request,
  connection,
}) => {
  expect(findUndeclaredApiRoutes(app)).toEqual([]);
  for (const path of ['/supportTeams', '/supportTeams/groups'])
    expect((await request(path)).status).toBe(401);
  const w = await world(testApp, app);
  expect((await send(w.agent, 'GET', '/supportTeams')).status).toBe(403);
  const view = await send(w.lead, 'GET', '/supportTeams');
  expect(view.body.data).toMatchObject({
    configured: true,
    appId: APP_ID,
    tenantId: TENANT,
    multiTenant: false,
  });
  expect(view.body.data.messagingPath).toMatch(/\/webhooks\/teams$/);
  expect(JSON.stringify(view.body)).not.toContain(SECRET);
  const stored = await connection.query
    .selectFrom('connections')
    .select(['secrets', 'settings'])
    .where('platform', '=', 'teams')
    .executeTakeFirstOrThrow();
  expect(String(stored.secrets)).not.toContain(SECRET);
  expect(stored.settings).toMatchObject({ appId: APP_ID });

  // A single-tenant bot signs in through its own tenant, a multi-tenant one through Microsoft's.
  expect(signIns.at(-1)?.url).toBe(`/${TENANT}/oauth2/v2.0/token`);
  const botSignIns = () =>
    signIns.filter(
      ({ body }) =>
        body.get('scope') === 'https://api.botframework.com/.default',
    );
  expect(botSignIns().at(-1)?.body.get('scope')).toBe(
    'https://api.botframework.com/.default',
  );
  const input = { appId: APP_ID, tenantId: TENANT, enabled: true };
  const multi = await send(w.lead, 'PUT', '/supportTeams', {
    ...input,
    multiTenant: true,
  });
  expect(multi.status).toBe(200);
  expect(botSignIns().at(-1)?.url).toBe('/botframework.com/oauth2/v2.0/token');

  const bad = await send(w.lead, 'PUT', '/supportTeams', {
    ...input,
    multiTenant: false,
    appSecret: 'wrong',
  });
  expect(bad.status).toBe(400);
  expect(bad.body.error).toMatchObject({
    reason: 'TEAMS_CREDENTIALS_REFUSED',
    metadata: { code: 'AADSTS7000215' },
  });
  const notGuid = await send(w.lead, 'PUT', '/supportTeams', {
    ...input,
    multiTenant: false,
    tenantId: 'contoso',
  });
  expect(notGuid.status).toBe(400);
  // Left out, the saved one stays, and still works.
  expect(
    (
      await send(w.lead, 'PUT', '/supportTeams', {
        ...input,
        multiTenant: false,
      })
    ).status,
  ).toBe(200);

  // The package is for whoever may read the settings, and names this bot.
  expect((await send(w.agent, 'GET', '/supportTeams/appPackage')).status).toBe(
    403,
  );
  const pack = await send(w.lead, 'GET', '/supportTeams/appPackage');
  expect(pack.status).toBe(200);
  expect(pack.raw.headers.get('content-type')).toBe('application/zip');
  const files = unzipSync(new Uint8Array(await pack.raw.arrayBuffer()));
  expect(
    (
      JSON.parse(new TextDecoder().decode(files['manifest.json'])) as {
        bots: { botId: string }[];
      }
    ).bots[0].botId,
  ).toBe(APP_ID);

  const manifest = JSON.parse(new TextDecoder().decode(files['manifest.json']));
  expect(manifest.version).toBe('1.1.0');
  expect(manifest.authorization.permissions.resourceSpecific).toEqual([
    { name: 'ChannelMessage.Read.Group', type: 'Application' },
    { name: 'File.Read.Group', type: 'Application' },
  ]);

  // Disconnecting deletes the connection: the page asks for everything again, and only who may manage it does it.
  expect((await send(w.agent, 'DELETE', '/supportTeams')).status).toBe(403);
  const channelAccount = () =>
    app.container.resolve(tokens.supportTeamsToken).serviceUserId();
  const originalAccount = await channelAccount();
  expect(originalAccount).toBeTruthy();
  const disconnected = await send(w.lead, 'DELETE', '/supportTeams');
  expect(disconnected.status).toBe(200);
  expect(disconnected.body.data).toMatchObject({
    configured: false,
    connection: { state: 'off' },
  });
  expect((await send(w.lead, 'GET', '/supportTeams')).body.data).toMatchObject({
    configured: false,
  });
  expect(await channelAccount()).toBe(originalAccount);
  expect(
    (
      await send(w.lead, 'PUT', '/supportTeams', {
        appId: APP_ID,
        appSecret: SECRET,
        tenantId: TENANT,
        multiTenant: false,
        enabled: true,
      })
    ).status,
  ).toBe(200);
  expect(await channelAccount()).toBe(originalAccount);
});

test('the public address keeps nothing without Microsoft’s token for this bot and this service address', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  const activity = {
    type: 'message',
    id: 'forged',
    channelId: 'msteams',
    serviceUrl,
    text: '<at>Bot</at> forged',
    from: { id: CUSTOMER },
    recipient: { id: BOT },
    conversation: { id: `${w.channel};messageid=forged` },
    channelData: { team: { id: TEAM }, channel: { id: w.channel } },
    entities: w.mention.entities,
  };
  const forgeries: (string | null)[] = [
    null,
    'not-a-token',
    await sign({}, { key: strangerKey }),
    await sign({}, { issuer: 'https://evil.example' }),
    await sign({}, { audience: '99999999-9999-9999-9999-999999999999' }),
    await sign({}, { expires: '-1h' }),
    await sign({ serviceurl: 'https://evil.example/' }),
  ];
  for (const token of forgeries)
    expect((await w.deliver(activity, token)).status).toBe(401);
  // A token for the real address does not vouch for another one in the body.
  expect(
    (await w.deliver({ ...activity, serviceUrl: 'https://evil.example/' }))
      .status,
  ).toBe(401);
  const stored = await connection.query
    .selectFrom('messagingInbound')
    .select('id')
    .where('chatId', '=', w.channel)
    .execute();
  expect(stored).toEqual([]);
  expect(
    await connection.query
      .selectFrom('teamsChannels')
      .select('chatId')
      .where('chatId', '=', w.channel)
      .execute(),
  ).toEqual([]);
  // The genuine one is kept.
  expect((await w.deliver(activity)).status).toBe(200);
  expect(
    (await send(w.lead, 'GET', '/supportTeams')).body.data.lastActivityAt,
  ).not.toBeNull();
});

test('a mention waits for a binding, then opens a ticket in its thread; chatter and chats are not stored', async ({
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
  await w.say('<at>Bot</at> a card', { ...w.mention, type: 'invoke' });
  await w.say('<at>Bot</at> in a chat', { ...w.mention, channelData: {} });
  await w.say('<at>Bot</at> from myself', {
    ...w.mention,
    from: { id: BOT },
  });
  expect(await stored()).toEqual([]);

  // Before the binding it is kept, and they are told in that message's thread.
  const before = posted.length;
  const first = await w.say('<at>Bot</at> the printer is down', w.mention);
  expect(await w.row(connection, first, first)).toMatchObject({
    provider: 'teams',
    state: 'waiting',
    reason: 'GROUP_NOT_BOUND',
    chatId: w.channel,
  });
  // Nothing is said in the group: whoever may bind it is told once, in their inbox, that it waits.
  expect(
    await connection.query
      .selectFrom('supportNotices')
      .select(['userId', 'targetPath'])
      .where('type', '=', 'channelGroupUnbound')
      .where('userId', '=', w.lead.user.id)
      .execute(),
  ).toEqual([{ userId: w.lead.user.id, targetPath: '/channel-groups/teams' }]);
  expect(posted.length).toBe(before);
  expect(await w.group()).toMatchObject({
    name: 'Acme team / support',
    waiting: 1,
  });

  // Microsoft retries what took long: the same activity is one row.
  await w.say('<at>Bot</at> the printer is down', {
    ...w.mention,
    id: first,
  });
  expect(await stored()).toHaveLength(1);

  await w.bind();
  const { ticketId, state } = await w.row(connection, first, first);
  expect(state).toBe('handled');
  const ticket = (await send(w.lead, 'GET', `/tickets/${ticketId}`)).body.data;
  expect(ticket).toMatchObject({
    title: 'the printer is down',
    source: 'teams',
    company: { id: w.company.id },
    // Under whoever asked, made a contact of the company by the name the channel gives them, not the group's default.
    contact: { name: 'name-customer' },
  });
  expect(ticket.contact.id).not.toBe(w.contact.id);
  // The ticket is theirs, so their words need no signature.
  expect(ticket.description).toBe('the printer is down');
  expect(posted.at(-1)?.conversation).toBe(`${w.channel};messageid=${first}`);
  expect(posted.at(-1)?.text).toContain(`#${ticket.number as number}`);
});

test('a thread continues its ticket both ways, and our own people who are not guests are not the customer', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  const root = await w.open();
  const { ticketId } = await w.row(connection, root, root);
  const entries = async () =>
    (await send(w.lead, 'GET', `/tickets/${ticketId}/entries`)).body
      .data as Body[];

  // No mention needed in the ticket's thread; the text is read, not shown raw.
  await w.say('see <at>Pat</at>&nbsp;&amp; this<br/>too', {
    thread: root,
    attachments: [
      { contentType: 'text/html', content: '<p>the words</p>' },
      { contentType: 'image/png', contentUrl: 'https://example.test/a.png' },
    ],
  });
  const customer = (await entries()).find(
    (entry) => entry.type === 'customerMessage',
  )!;
  // The ticket's own contact, so unsigned.
  expect(customer.content).toMatch(/^see @Pat & this\ntoo/u);
  expect(
    (await send(w.lead, 'GET', `/tickets/${ticketId}/imThread`)).body.data
      .refusedFiles,
  ).toContainEqual({
    entryId: customer.id,
    files: [
      { name: expect.stringMatching(/^image-/), reason: 'FILE_NOT_FETCHED' },
    ],
  });

  // A reply goes into the thread, in Markdown, mentioning nobody; a note stays here.
  const before = posted.length;
  await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
    type: 'reply',
    content: '**please check**',
    then: { transition: 'pause' },
  });
  await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
    type: 'note',
    content: 'secret',
  });
  await w.service().drain();
  expect(posted.length).toBe(before + 1);
  expect(posted.at(-1)).toMatchObject({
    conversation: `${w.channel};messageid=${root}`,
    text: '**please check**',
  });
  expect(posted.at(-1)?.body).toMatchObject({ textFormat: 'markdown' });
  expect(posted.at(-1)?.body.entities).toBeUndefined();

  // Someone of ours is an internal note; a guest of ours is still the customer.
  await w.say('checking this now', {
    thread: root,
    from: { id: COLLEAGUE },
  });
  const note = (await entries()).find((entry) =>
    String(entry.content).includes('checking this now'),
  )!;
  // The customer read it in their group: the reply it is, not sent there again.
  expect(note).toMatchObject({ type: 'reply', customerVisible: true });
  await w.say('a guest here', { thread: root, from: { id: GUEST } });
  expect(
    (await entries()).find((entry) =>
      String(entry.content).includes('a guest here'),
    ),
  ).toMatchObject({ type: 'customerMessage' });
  expect(memberLookups).toBeGreaterThan(0);
});

test('what Microsoft asks to retry is retried, and the rest tells a person at once', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  const root = await w.open();
  const { ticketId } = await w.row(connection, root, root);
  const delivery = async () =>
    (await connection.query
      .selectFrom('messagingOutbound')
      .select(['id', 'state', 'attempts', 'lastError'])
      .where('subjectId', '=', ticketId)
      .where('kind', '=', 'reply')
      .orderBy('createdAt', 'desc')
      .executeTakeFirstOrThrow()) as Body;

  postError = { status: 429, code: 'Throttled' };
  await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
    type: 'reply',
    content: 'second',
  });
  await w.service().drain();
  expect(await delivery()).toMatchObject({
    state: 'pending',
    attempts: 1,
    lastError: 'Throttled',
  });

  postError = { status: 403, code: 'BotNotInConversationRoster' };
  await connection.query
    .updateTable('messagingOutbound')
    .set({ nextAttemptAt: new Date() })
    .where('subjectId', '=', ticketId)
    .where('state', '=', 'pending')
    .execute();
  await w.service().drain();
  const failed = await delivery();
  expect(failed).toMatchObject({
    state: 'failed',
    lastError: 'BotNotInConversationRoster',
  });

  postError = null;
  const retried = await send(
    w.lead,
    'POST',
    `/tickets/${ticketId}/imThread/deliveries/${failed.id as string}/retry`,
  );
  expect(retried.status).toBe(204);
  await w.service().drain();
  expect((await delivery()).state).toBe('sent');
});

test('signed lifecycle events rename channels and teams, and channel deletion preserves tickets', async ({
  app,
  testApp,
  connection,
}) => {
  const teamId = randomUUID();
  const w = await world(testApp, app, teamId);
  const root = await w.open();
  const { ticketId } = await w.row(connection, root, root);
  const event = (eventType: string, channel = w.channel) => ({
    type: 'conversationUpdate',
    channelId: 'msteams',
    serviceUrl,
    channelData: { eventType, team: { id: teamId }, channel: { id: channel } },
  });
  teamName = 'Renamed team';
  expect((await w.deliver(event('teamRenamed'))).status).toBe(200);
  expect((await w.group()).name).toBe('Renamed team / support');
  teamChannels.set(w.channel, 'new-channel');
  await w.deliver(event('channelRenamed'));
  expect((await w.group()).name).toBe('Renamed team / new-channel');
  await w.deliver(event('channelDeleted', 'unknown'));
  expect(await w.group()).toBeDefined();
  expect((await w.deliver(event('channelDeleted'), null)).status).toBe(401);
  expect(await w.group()).toBeDefined();
  expect((await w.deliver(event('channelDeleted'))).status).toBe(200);
  expect(await w.group()).toBeUndefined();
  expect((await send(w.lead, 'GET', `/tickets/${ticketId}`)).status).toBe(200);
  const before = posted.length;
  const reply = await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
    type: 'reply',
    content: 'hello',
  });
  expect(reply.status).toBe(400);
  expect(reply.body.error.reason).toBe('IM_GROUP_REMOVED');
  await w.service().drain();
  expect(posted.length).toBe(before);
});

for (const action of [
  'teamDeleted',
  'teamArchived',
  'botRemoved',
  'uninstalled',
]) {
  test(`${action} removes only the affected team's registered channels`, async ({
    app,
    testApp,
    connection,
  }) => {
    const teamId = randomUUID();
    const w = await world(testApp, app, teamId);
    await w.open();
    const other = `${w.channel}-other`;
    await w.say('hello', {
      ...w.mention,
      conversation: { id: other },
      channelData: { team: { id: 'other-team' }, channel: { id: other } },
    });
    const sameTeam = `${w.channel}-same-team`;
    await w.say('hello', {
      ...w.mention,
      conversation: { id: sameTeam },
      channelData: { team: { id: teamId }, channel: { id: sameTeam } },
    });
    const beforeGroups = (await send(w.lead, 'GET', '/supportTeams/groups'))
      .body.data as Body[];
    const activity = {
      type: 'conversationUpdate',
      channelId: 'msteams',
      serviceUrl,
      recipient: { id: BOT },
      channelData: { team: { id: teamId }, eventType: action },
      membersRemoved: [{ id: CUSTOMER }],
    };
    await w.deliver(activity);
    if (action === 'botRemoved' || action === 'uninstalled') {
      expect(await w.group()).toBeDefined();
      await w.deliver({
        ...activity,
        ...(action === 'botRemoved'
          ? { membersRemoved: [{ id: BOT }] }
          : { type: 'installationUpdate', action: 'remove' }),
      });
    }
    expect(await w.group()).toBeUndefined();
    const groups = (await send(w.lead, 'GET', '/supportTeams/groups')).body
      .data as Body[];
    expect(groups).toEqual(
      beforeGroups.filter(
        ({ chatId }) => chatId !== w.channel && chatId !== sameTeam,
      ),
    );
    expect(
      await connection.query
        .selectFrom('messagingThreads')
        .select('subjectId as ticketId')
        .where('platform', '=', 'teams')
        .where('chatId', '=', w.channel)
        .execute(),
    ).toEqual([]);
  });
}

test('Teams stores authenticated inline images, applies upload limits and never leaks its token outside serviceUrl', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  const root = await w.open();
  const beforeOutside = outsideRequests;
  const attachments = [
    {
      contentType: 'image/png',
      contentUrl: `${serviceUrl}images/photo.png`,
      name: 'photo.png',
    },
    {
      contentType: 'image/png',
      contentUrl: `${origin}/outside`,
      name: 'outside.png',
    },
    {
      contentType: 'image/png',
      contentUrl: `${serviceUrl}images/redirect.png`,
      name: 'redirect.png',
    },
    {
      contentType: 'image/png',
      contentUrl: `${serviceUrl}images/gone.png`,
      name: 'gone.png',
    },
    {
      contentType: 'image/png',
      contentUrl: `${serviceUrl}images/large.png`,
      name: 'large.png',
    },
    {
      contentType: 'application/vnd.microsoft.teams.file.download.info',
      contentUrl: 'https://example.test/file',
      name: 'document.docx',
    },
  ];
  const id = await w.say('pictures', { thread: root, attachments });
  const message = await connection.query
    .selectFrom('messagingInbound')
    .select(['resultId as entryId', 'refusedFiles'])
    .where('messageId', '=', `${w.channel};messageid=${root}|${id}`)
    .executeTakeFirstOrThrow();
  expect(
    await connection.query
      .selectFrom('supportFiles')
      .select('filename')
      .where('ownerId', '=', message.entryId)
      .execute(),
  ).toEqual([{ filename: 'photo.png' }]);
  expect(message.refusedFiles).toEqual([
    { name: 'outside.png', reason: 'FILE_NOT_FETCHED' },
    { name: 'redirect.png', reason: 'FILE_NOT_FETCHED' },
    { name: 'gone.png', reason: 'FILE_NOT_FETCHED' },
    { name: 'large.png', reason: 'FILE_TOO_LARGE' },
  ]);
  expect(outsideRequests).toBe(beforeOutside);
  const entry = await connection.query
    .selectFrom('ticketEntries')
    .select('content')
    .where('id', '=', message.entryId)
    .executeTakeFirstOrThrow();
  expect(String(entry.content)).toMatch(/Attachment not synced|附件未同步/);
});

test('installation registers only the selected team channel before a message and preserves an existing binding', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  const install = {
    type: 'installationUpdate',
    action: 'add',
    channelId: 'msteams',
    serviceUrl,
    conversation: { id: w.channel },
    // This may identify General instead of the selected channel.
    channelData: { team: { id: TEAM }, channel: { id: TEAM } },
  };
  expect((await w.deliver(install, null)).status).toBe(401);
  expect(await w.group()).toBeUndefined();
  const before = posted.length;
  await w.deliver({ ...install, channelData: {} }); // Personal/group installs are outside this integration.
  expect(await w.group()).toBeUndefined();
  await w.deliver({ ...install, conversation: {} });
  expect(await w.group()).toBeUndefined();
  expect((await w.deliver(install)).status).toBe(200);
  const group = await w.group();
  expect(group).toMatchObject({ name: 'Acme team / support', company: null });
  expect(
    await connection.query
      .selectFrom('teamsChannels')
      .select(['teamId', 'serviceUrl'])
      .where('chatId', '=', w.channel)
      .executeTakeFirstOrThrow(),
  ).toEqual({ teamId: TEAM, serviceUrl });
  expect(
    await connection.query
      .selectFrom('messagingChats')
      .select('id')
      .where('platform', '=', 'teams')
      .where('chatId', '=', TEAM)
      .execute(),
  ).toEqual([]);
  expect(posted.length).toBe(before);
  await w.bind();
  await w.deliver(install);
  expect(await w.group()).toMatchObject({
    id: group.id,
    company: { id: w.company.id },
  });
  const root = await w.say('<at>Bot</at> ready', w.mention);
  expect((await w.row(connection, root, root)).state).toBe('handled');
  // Disabled apps acknowledge but do not register installations.
  expect(
    (
      await send(w.lead, 'PUT', '/supportTeams', {
        appId: APP_ID,
        tenantId: TENANT,
        multiTenant: false,
        enabled: false,
      })
    ).status,
  ).toBe(200);
  await w.deliver({ ...install, conversation: { id: '19:disabled' } });
  expect(
    await connection.query
      .selectFrom('teamsChannels')
      .select('chatId')
      .where('chatId', '=', '19:disabled')
      .execute(),
  ).toEqual([]);
});

const REPLY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aFYkAAAAASUVORK5CYII=',
  'base64',
);

test('Teams sends inline reply images in the ticket thread and reports unsupported, oversized and rejected files', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  const root = await w.open();
  const { ticketId } = await w.row(connection, root, root);
  const image = await uploadSupportFile(
    w.lead,
    'reply.png',
    REPLY_PNG,
    'image/png',
  );
  const document = await uploadSupportFile(
    w.lead,
    'guide.txt',
    new TextEncoder().encode('guide'),
    'text/plain',
  );
  const oversized = await uploadSupportFile(
    w.lead,
    'large.png',
    REPLY_PNG,
    'image/png',
  );
  await connection.query
    .updateTable('supportFiles')
    // Just past what a message holds once base64-encoded.
    .set({ size: 250 * 1024 * 1024 + 1 })
    .where('id', '=', oversized)
    .execute();
  const reply = async (fileIds: string[], content = 'your images') => {
    expect(
      (
        await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
          type: 'reply',
          content,
          fileIds,
        })
      ).status,
    ).toBe(201);
    await w.service().drain();
  };
  const before = posted.length;
  await reply([image, document, oversized]);
  const messages = posted.slice(before);
  expect(
    messages.every(
      ({ conversation }) => conversation === `${w.channel};messageid=${root}`,
    ),
  ).toBe(true);
  expect(messages[0]!.text).toContain('your images');
  expect(messages.filter(({ body }) => body.attachments?.length)).toHaveLength(
    1,
  );
  expect(messages[1]!.body.attachments).toEqual([
    {
      name: 'reply.png',
      contentType: 'image/png',
      contentUrl: `data:image/png;base64,${REPLY_PNG.toString('base64')}`,
    },
  ]);
  // The document and the oversized image are told once, together, after the image.
  expect(messages).toHaveLength(3);
  expect(messages[0]!.text).not.toMatch(/not sent|未发出/);
  expect(messages.at(-1)!.text).toMatch(
    /2.*(?:not sent|未发出)|(?:not sent|未发出).*2/,
  );
  // With no image to send, the words carry the count, as before.
  const wordsBefore = posted.length;
  await reply(
    [
      await uploadSupportFile(
        w.lead,
        'notes.txt',
        new TextEncoder().encode('notes'),
        'text/plain',
      ),
    ],
    'just words',
  );
  expect(posted.slice(wordsBefore).map(({ text }) => text)).toEqual([
    'just words',
    expect.stringMatching(/1.*(?:not sent|未发出)|(?:not sent|未发出).*1/),
  ]);
  // A permanent media refusal preserves the body and reports the attachment.
  imagePostError = { status: 403, code: 'Forbidden' };
  const refusedBefore = posted.length;
  await reply(
    [await uploadSupportFile(w.lead, 'denied.png', REPLY_PNG, 'image/png')],
    'body kept',
  );
  expect(posted.slice(refusedBefore).map(({ text }) => text)).toEqual([
    'body kept',
    expect.stringMatching(/1.*(?:not sent|未发出)|(?:not sent|未发出).*1/),
  ]);
  // File-only replies must not emit an empty text activity.
  const onlyBefore = posted.length;
  await reply(
    [await uploadSupportFile(w.lead, 'only.png', REPLY_PNG, 'image/png')],
    '',
  );
  expect(posted.slice(onlyBefore)).toHaveLength(1);
  expect(posted.at(-1)!.body.attachments[0].name).toBe('only.png');
});

test('Teams retries a later image without repeating confirmed body or earlier image', async ({
  app,
  testApp,
  connection,
}) => {
  const w = await world(testApp, app);
  const root = await w.open();
  const { ticketId } = await w.row(connection, root, root);
  const images = await Promise.all(
    ['first.png', 'second.png'].map((name) =>
      uploadSupportFile(w.lead, name, REPLY_PNG, 'image/png'),
    ),
  );
  expect(
    (
      await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
        type: 'reply',
        content: 'retry body',
        fileIds: images,
      })
    ).status,
  ).toBe(201);
  const before = posted.length;
  imagePostError = {
    status: 503,
    code: 'ServiceUnavailable',
    name: 'second.png',
  };
  await w.service().drain();
  const pending = await connection.query
    .selectFrom('messagingOutbound')
    .selectAll()
    .where('subjectId', '=', ticketId)
    .where('kind', '=', 'reply')
    .executeTakeFirstOrThrow();
  expect(pending).toMatchObject({ state: 'pending', attempts: 1 });
  await connection.query
    .updateTable('messagingOutbound')
    .set({ nextAttemptAt: new Date(0) })
    .where('id', '=', pending.id as string)
    .execute();
  await w.service().drain();
  expect(
    posted
      .slice(before)
      .map(({ body }) => body.attachments?.[0]?.name ?? body.text),
  ).toEqual(['retry body', 'first.png', 'second.png']);
  expect(
    await connection.query
      .selectFrom('messagingOutbound')
      .select(['state', 'attempts'])
      .where('id', '=', pending.id as string)
      .executeTakeFirstOrThrow(),
  ).toEqual({ state: 'sent', attempts: 2 });
});

const reference = {
  contentType: 'reference',
  contentUrl: `${origin}/sites/support/files/customer.txt`,
  name: 'customer.txt',
};

test('Teams receives channel documents with selected-site access and rejects inaccessible or oversized content', async ({
  app,
  testApp,
  connection,
}) => {
  graphRoles = ['Sites.Selected'];
  const w = await world(testApp, app);
  const root = await w.open();
  const receive = async (suffix: string) => {
    const id = `file-${suffix}-${++activityId}`;
    graphMessages.set(id, [reference]);
    await w.say('a document', { id, thread: root, attachments: [reference] });
    const row = await connection.query
      .selectFrom('messagingInbound')
      .selectAll()
      .where('messageId', '=', `${w.channel};messageid=${root}|${id}`)
      .executeTakeFirstOrThrow();
    expect(row).toMatchObject({ state: 'handled' });
    return row;
  };
  const beforeLeaks = graphTokenLeaks;
  const row = await receive('ok');
  expect(row.state).toBe('handled');
  expect(
    await connection.query
      .selectFrom('supportFiles')
      .select(['filename', 'mimeType'])
      .where('ownerId', '=', row.resultId)
      .execute(),
  ).toEqual([{ filename: 'customer.txt', mimeType: 'text/plain' }]);
  expect(graphTokenLeaks).toBe(beforeLeaks);
  // Selected scopes may deny shares resolution; use only the authorized channel folder as a fallback.
  sharesDenied = true;
  expect((await receive('fallback')).state).toBe('handled');
  sharesDenied = false;
  graphDenied = true;
  expect((await receive('denied')).refusedFiles).toEqual([
    { name: 'customer.txt', reason: 'FILE_NOT_FETCHED' },
  ]);
  graphDenied = false;
  graphSize = 1024 * 1024 * 1024;
  const downloadsBefore = graphDownloadCount;
  expect((await receive('large')).refusedFiles).toEqual([
    { name: 'customer.txt', reason: 'FILE_TOO_LARGE' },
  ]);
  expect(graphDownloadCount).toBe(downloadsBefore);
  graphSize = 5;
  graphRedirect = 'https://untrusted.example.test/file';
  expect((await receive('redirect')).refusedFiles).toEqual([
    { name: 'customer.txt', reason: 'FILE_NOT_FETCHED' },
  ]);
  graphRedirect = `${origin}/download/again`;
  const outsideBefore = outsideRequests;
  expect((await receive('second-redirect')).refusedFiles).toEqual([
    { name: 'customer.txt', reason: 'FILE_NOT_FETCHED' },
  ]);
  expect(outsideRequests).toBe(outsideBefore);
});

test('Teams sends documents to the selected channel folder without broadening access and reports site refusal', async ({
  app,
  testApp,
  connection,
}) => {
  graphRoles = ['Sites.Selected'];
  const w = await world(testApp, app);
  const root = await w.open();
  const { ticketId } = await w.row(connection, root, root);
  const reply = async (name: string) => {
    const fileId = await uploadSupportFile(
      w.lead,
      name,
      new TextEncoder().encode('instructions'),
      'text/plain',
    );
    expect(
      (
        await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
          type: 'reply',
          content: 'your document',
          fileIds: [fileId],
        })
      ).status,
    ).toBe(201);
    await w.service().drain();
    return fileId;
  };
  const before = posted.length;
  const first = await reply('guide.txt');
  expect(graphUploads.size).toBe(1);
  const [name, item] = [...graphUploads][0]!;
  expect(name).toContain(first);
  expect(item.bytes).toBe('instructions');
  expect(posted.slice(before).map(({ text }) => text)).toEqual([
    'your document',
    `[guide.txt](${item.webUrl})`,
  ]);
  expect(posted.at(-1)!.conversation).toBe(`${w.channel};messageid=${root}`);
  const folderBefore = folderCalls;
  await reply('second.txt');
  expect(folderCalls).toBe(folderBefore); // The folder is cached, not its authorization outcome.
  graphDenied = true;
  const refusedBefore = posted.length;
  const putsBefore = uploadAttempts.length;
  await reply('refused.txt');
  expect(uploadAttempts.length).toBe(putsBefore);
  expect(posted.slice(refusedBefore).map(({ text }) => text)).toEqual([
    'your document',
    expect.stringMatching(/1.*(?:not sent|未发出)|(?:not sent|未发出).*1/),
  ]);
  const state = (await send(w.lead, 'GET', '/supportTeams')).body.data;
  expect(state.fileConsent).toBe('consented'); // Not a statement that this site's revoked grant works.
});

for (const stage of ['upload-response', 'link']) {
  test(`Teams resumes a document after a failed ${stage} without another upload`, async ({
    app,
    testApp,
    connection,
  }) => {
    graphRoles = ['Sites.Selected'];
    const w = await world(testApp, app);
    const root = await w.open();
    const { ticketId } = await w.row(connection, root, root);
    const fileId = await uploadSupportFile(
      w.lead,
      'retry.txt',
      new TextEncoder().encode('retry'),
      'text/plain',
    );
    await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
      type: 'reply',
      content: 'confirmed body',
      fileIds: [fileId],
    });
    const before = posted.length;
    loseUploadReply = stage === 'upload-response';
    failLink = stage === 'link';
    await w.service().drain();
    const pending = await connection.query
      .selectFrom('messagingOutbound')
      .selectAll()
      .where('subjectId', '=', ticketId)
      .where('kind', '=', 'reply')
      .executeTakeFirstOrThrow();
    expect(pending).toMatchObject({ state: 'pending', attempts: 1 });
    expect(pending.payload).toMatchObject({
      fileIds: [fileId],
      teamsProgress: { textDone: true, done: [] },
    });
    if (stage === 'link')
      expect(pending.payload).toMatchObject({
        teamsProgress: {
          uploaded: {
            [fileId]: expect.stringContaining(
              '/sites/support/files/NocoSupport-',
            ),
          },
        },
      });
    expect(graphUploads.size).toBe(1);
    expect(uploadAttempts).toHaveLength(1);
    const callsBefore = graphCalls;
    await connection.query
      .updateTable('messagingOutbound')
      .set({ nextAttemptAt: new Date(0) })
      .where('id', '=', pending.id)
      .execute();
    await w.service().drain();
    expect(uploadAttempts).toHaveLength(1);
    expect(graphUploads.size).toBe(1);
    if (stage === 'link') expect(graphCalls).toBe(callsBefore);
    expect(posted.slice(before).map(({ text }) => text)).toEqual([
      'confirmed body',
      expect.stringContaining('[retry.txt]('),
    ]);
    expect(
      await connection.query
        .selectFrom('messagingOutbound')
        .select(['state', 'attempts'])
        .where('id', '=', pending.id)
        .executeTakeFirstOrThrow(),
    ).toEqual({ state: 'sent', attempts: 2 });
  });
}

test('Teams without Selected consent makes no Graph data calls and reports channel documents as unsent', async ({
  app,
  testApp,
  connection,
}) => {
  // Having a token, or unrelated/broader roles, is not this integration's configured Selected consent.
  graphRoles = ['Files.ReadWrite.All'];
  const w = await world(testApp, app);
  const root = await w.open();
  const { ticketId } = await w.row(connection, root, root);
  const before = graphCalls;
  const fileId = await uploadSupportFile(
    w.lead,
    'not-granted.txt',
    new TextEncoder().encode('file'),
    'text/plain',
  );
  await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
    type: 'reply',
    content: 'body',
    fileIds: [fileId],
  });
  await w.service().drain();
  expect(graphCalls).toBe(before);
  expect(posted.at(-1)!.text).toMatch(
    /1.*(?:not sent|未发出)|(?:not sent|未发出).*1/,
  );
  expect(
    (await send(w.lead, 'GET', '/supportTeams')).body.data.fileConsent,
  ).toBe('notGranted');
  expect(
    signIns.some(
      ({ body }) =>
        body.get('scope') === 'https://graph.microsoft.com/.default',
    ),
  ).toBe(true);
});

test('Teams retries a temporary Graph sign-in failure instead of counting the document as refused', async ({
  app,
  testApp,
  connection,
}) => {
  graphRoles = ['Sites.Selected'];
  graphTokenError = true;
  const w = await world(testApp, app);
  expect(
    (await send(w.lead, 'GET', '/supportTeams')).body.data.fileConsent,
  ).toBe('unavailable');
  const root = await w.open();
  const { ticketId } = await w.row(connection, root, root);
  const fileId = await uploadSupportFile(
    w.lead,
    'token-retry.txt',
    new TextEncoder().encode('retry'),
    'text/plain',
  );
  await send(w.lead, 'POST', `/tickets/${ticketId}/entries`, {
    type: 'reply',
    content: 'token retry body',
    fileIds: [fileId],
  });
  const before = posted.length;
  await w.service().drain();
  const pending = await connection.query
    .selectFrom('messagingOutbound')
    .selectAll()
    .where('subjectId', '=', ticketId)
    .where('kind', '=', 'reply')
    .executeTakeFirstOrThrow();
  expect(pending).toMatchObject({
    state: 'pending',
    lastError: 'GRAPH_SIGN_IN_FAILED',
  });
  expect(pending.payload).toMatchObject({ teamsProgress: { refused: [] } });
  graphTokenError = false;
  await connection.query
    .updateTable('messagingOutbound')
    .set({ nextAttemptAt: new Date(0) })
    .where('id', '=', pending.id)
    .execute();
  await w.service().drain();
  expect(posted.slice(before).map(({ text }) => text)).toEqual([
    'token retry body',
    expect.stringContaining('[token-retry.txt]('),
  ]);
  expect(uploadAttempts).toHaveLength(1);
});

for (const failure of ['sign-in 503', 'non-JSON sign-in 503', 'download 503']) {
  test(`Teams preserves customer text when Graph keeps returning ${failure}`, async ({
    app,
    testApp,
    connection,
  }) => {
    graphRoles = ['Sites.Selected'];
    graphTokenError = failure !== 'download 503';
    graphTokenNonJson = failure === 'non-JSON sign-in 503';
    graphDownloadError = failure === 'download 503';
    const w = await world(testApp, app);
    const root = await w.open();
    const { ticketId } = await w.row(connection, root, root);
    const failuresBefore = graphFailures;
    const entries: string[] = [];
    // Keep the upstream failure active for successive customer messages, with no timer or retry escape.
    for (let index = 0; index < 3; index++) {
      const id = String(++activityId);
      const body = `Customer message during ${failure}: ${index}`;
      graphMessages.set(id, [reference]);
      const markerOnly = graphTokenNonJson;
      await w.say(body, {
        id,
        thread: root,
        attachments: markerOnly
          ? [
              {
                contentType: 'text/html',
                content: '<attachment id="document"></attachment>',
              },
            ]
          : [reference],
      });
      const message = await connection.query
        .selectFrom('messagingInbound')
        .selectAll()
        .where('messageId', '=', `${w.channel};messageid=${root}|${id}`)
        .executeTakeFirstOrThrow();
      expect(message).toMatchObject({
        state: 'handled',
        subjectId: ticketId,
        reason: null,
      });
      expect(message.resultId).toBeTruthy();
      entries.push(String(message.resultId));
      expect(message.refusedFiles).toEqual([
        {
          name: markerOnly ? 'file' : 'customer.txt',
          reason: 'FILE_NOT_FETCHED',
        },
      ]);
      expect(
        await connection.query
          .selectFrom('ticketEntries')
          .select(['type', 'content'])
          .where('id', '=', message.resultId)
          .executeTakeFirstOrThrow(),
      ).toEqual({ type: 'customerMessage', content: body });
      expect(
        await connection.query
          .selectFrom('supportFiles')
          .select('id')
          .where('ownerId', '=', message.resultId)
          .execute(),
      ).toEqual([]);
    }
    expect(graphFailures).toBeGreaterThan(failuresBefore);
    await w.service().drain();
    expect(
      await connection.query
        .selectFrom('ticketEntries')
        .select('id')
        .where('id', 'in', entries)
        .execute(),
    ).toHaveLength(3);
  });
}

test('Teams recognizes document markers in HTML attachments without querying Graph for ordinary HTML', async ({
  app,
  testApp,
  connection,
}) => {
  graphRoles = ['Sites.Selected'];
  const w = await world(testApp, app);
  const root = await w.open();
  const before = graphCalls;
  await w.say('Plain customer text', {
    thread: root,
    attachments: [
      { contentType: 'TEXT/HTML', content: '<p>Plain customer text</p>' },
    ],
  });
  await w.say('Malformed HTML content', {
    thread: root,
    attachments: [
      {
        contentType: 'text/html',
        content: { html: '<attachment id="document"></attachment>' },
      },
    ],
  });
  expect(graphCalls).toBe(before);
  const id = String(++activityId);
  graphMessages.set(id, [reference]);
  await w.say('The document marker is only in HTML', {
    id,
    thread: root,
    attachments: [
      {
        contentType: 'TEXT/HTML',
        content: '<p>Attached file</p><ATTACHMENT id="document"></ATTACHMENT>',
      },
    ],
  });
  const message = await connection.query
    .selectFrom('messagingInbound')
    .selectAll()
    .where('messageId', '=', `${w.channel};messageid=${root}|${id}`)
    .executeTakeFirstOrThrow();
  expect(message).toMatchObject({ state: 'handled', refusedFiles: null });
  expect(
    await connection.query
      .selectFrom('supportFiles')
      .select('filename')
      .where('ownerId', '=', message.resultId)
      .execute(),
  ).toEqual([{ filename: 'customer.txt' }]);
  expect(
    (
      await connection.query
        .selectFrom('ticketEntries')
        .select('content')
        .where('id', '=', message.resultId)
        .executeTakeFirstOrThrow()
    ).content,
  ).toBe('The document marker is only in HTML');
});

test('Teams opens a new ticket from customer text even when Graph sign-in is unavailable', async ({
  app,
  testApp,
  connection,
}) => {
  graphRoles = ['Sites.Selected'];
  graphTokenError = true;
  const w = await world(testApp, app);
  const earlier = await w.open();
  const previous = await w.row(connection, earlier, earlier);
  const body = 'A new customer issue with a document during a Graph outage';
  const id = await w.say(body, { ...w.mention, attachments: [reference] });
  const message = await connection.query
    .selectFrom('messagingInbound')
    .selectAll()
    .where('messageId', '=', `${w.channel};messageid=${id}|${id}`)
    .executeTakeFirstOrThrow();
  expect(message.state).toBe('handled');
  expect(message.subjectId).toBeTruthy();
  expect(message.subjectId).not.toBe(previous.ticketId);
  expect(message.refusedFiles).toEqual([
    { name: 'customer.txt', reason: 'FILE_NOT_FETCHED' },
  ]);
  const ticket = (await send(w.lead, 'GET', `/tickets/${message.subjectId}`))
    .body.data;
  expect(ticket.description).toBe(body);
});
