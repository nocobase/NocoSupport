import { SUPPORT_CHANNEL_CONNECTIONS } from '../../server/support/channel-connection.js';
import { randomUUID } from 'node:crypto';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import {
  apiDocsToken,
  findApiDocumentSchemaProblems,
  findUndeclaredApiRoutes,
} from '@nocobase/app-server/router';
import { createAppTest } from '@nocobase/app-testing/server';
import { databaseManagerToken } from '@nocobase/db';
import { afterAll, beforeAll, expect, vi } from 'vitest';

import { agentsToken } from '@nocobase/app-plugin-agents/server/tokens';
import { knowledgeToken } from '@nocobase/app-plugin-knowledge/server/tokens';

import { supportDemoToken } from '../../server/providers/demo.js';
import { supportInboxToken } from '../../server/providers/inbox.js';
import { supportFeishuToken } from '../../server/providers/support-feishu.js';
import { supportMailToken } from '../../server/providers/support-mail.js';
import { knowledgeSourcesRuntime } from '../../server/providers/support-knowledge-sources.js';
import { FetchRefused } from '../../server/support/knowledge-sources/fetch.js';
import { createStandaloneServer } from '../../server/standalone.js';
import zhCN from '../../server/support/demo/content/zh-CN.js';
import type { DemoGrouping } from '../../server/support/demo/content/types.js';
import {
  HELP_SPACE,
  INTERNAL_SPACE,
} from '../../server/support/knowledge-spaces.js';
import { DEMO_LOGOS } from '../../server/support/demo/logos.js';
import { demoAgentBackground } from '../../server/support/demo/content/agent-background/index.js';

// Without sample data: the dataset brings the services it needs and must not rely on the example catalog.
// The import writes a whole dataset through the application: it takes longer than the default while other test
// files run beside it.
vi.setConfig({ testTimeout: 120_000 });

// Only the setup import for the account reactivation test needs a smaller story.
// The concurrent import and the reimport after removal both use the full dataset.
const story = vi.hoisted(() => ({ accountsOnly: false }));
vi.mock('../../server/support/demo/content/index.js', async (original) => {
  const actual =
    await original<
      typeof import('../../server/support/demo/content/index.js')
    >();
  const { accountStory } = await import('./fixtures/demo-account-story.js');
  return {
    ...actual,
    demoContent: {
      ...actual.demoContent,
      get 'zh-CN'() {
        const content = actual.demoContent['zh-CN'];
        return story.accountsOnly ? accountStory(content) : content;
      },
    },
  };
});

const test = createAppTest({
  createServer: createStandaloneServer,
  config: {
    app: { publicOrigin: 'http://localhost' },
    auth: { secret: 'test-auth-secret-at-least-32-characters' },
    users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
    // Master keys, so the demo's GitHub connection can be sealed as a real one is.
    secrets: {
      keys: [
        {
          version: 1,
          key: 'c9f1a7e24b6d08f35e12ab7c4d9036e1f8a2c5b7d3e60f19a4c8b2e7d1f05a36',
        },
      ],
    },
  },
});

// The dataset adds the vendor's documentation as a document source and starts syncing it: here no site is read, the
// sync failing at once rather than reaching the network.
beforeAll(() => {
  knowledgeSourcesRuntime.fetcher = {
    text: () => Promise.reject(new FetchRefused('FETCH_FAILED')),
  };
  knowledgeSourcesRuntime.pauseMs = 0;
});
afterAll(() => {
  knowledgeSourcesRuntime.fetcher = null;
  knowledgeSourcesRuntime.pauseMs = null;
});

type Session = Awaited<ReturnType<typeof signIn>>;
type Body = Record<string, any>;

async function send(
  session: Session,
  method: string,
  path: string,
  body?: unknown,
  key: string = `${Date.now()}.${randomUUID()}`,
) {
  const response = await session.fetch(path, {
    method,
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost',
      'Idempotency-Key': key,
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
  testApp: Parameters<typeof signIn>[0],
  admin: Session,
  username: string,
  sets: string[],
): Promise<Session> {
  const password = 'Support-test-123!';
  const created = await send(admin, 'POST', '/users', {
    name: username,
    username,
    email: `${username}@example.test`,
    password,
    roleScopes: { app: sets },
  });
  expect(created.status).toBe(201);
  return signIn(testApp, { username, password });
}

test('no two demo tickets came in at the same moment, so Newest created lists them in their numbers’ order', () => {
  const moments = zhCN.tickets.map((ticket) => ticket.createdHoursAgo);
  expect(new Set(moments).size).toBe(moments.length);
});

test('imports the demo dataset and removes exactly it, leaving real records alone', async ({
  app,
  testApp,
  request,
}) => {
  expect(findUndeclaredApiRoutes(app)).toEqual([]);
  expect(
    findApiDocumentSchemaProblems(
      await testApp.application.container.resolve(apiDocsToken).getDocument(),
    ),
  ).toEqual([]);

  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const lead = await person(testApp, admin, 'lead', ['support-supervisor']);
  const agent = await person(testApp, admin, 'agent', ['support-agent']);
  const demo = app.container.resolve(supportDemoToken);
  const query = () =>
    app.container.resolve(databaseManagerToken).connection().query;

  // Real records from before the import.
  const service = await send(lead, 'POST', '/services', {
    name: 'Real support',
    sort: 1,
    enabled: true,
    isDefault: true,
    hoursMode: 'always',
    workDays: null,
    dayStart: null,
    dayEnd: null,
    timezone: null,
    warnBefore: {
      urgent: { firstResponse: 10, nextResponse: null, resolution: null },
      high: { firstResponse: null, nextResponse: null, resolution: null },
      normal: { firstResponse: null, nextResponse: null, resolution: null },
      low: { firstResponse: null, nextResponse: null, resolution: null },
    },
    targets: {
      urgent: { firstResponse: 60, nextResponse: 120, resolution: 1440 },
      high: { firstResponse: 120, nextResponse: 240, resolution: 2880 },
      normal: { firstResponse: 240, nextResponse: 480, resolution: 4320 },
      low: { firstResponse: 1440, nextResponse: 2880, resolution: 7200 },
    },
  });
  expect(service.status).toBe(201);
  const company = (
    await send(lead, 'POST', '/companies', {
      name: 'Real company',
      ownerId: lead.user.id,
    })
  ).body.data;
  const contact = (
    await send(lead, 'POST', '/contacts', {
      name: 'Real contact',
      companyId: company.id,
    })
  ).body.data;
  const realTicket = await send(lead, 'POST', '/tickets', {
    title: 'A real problem',
    companyId: company.id,
    contactId: contact.id,
  });
  expect(realTicket.status).toBe(201);

  expect(await demo.status(true)).toMatchObject({
    status: 'none',
    languages: ['zh-CN', 'en-US'],
    counts: { companies: 0, tickets: 0 },
    accounts: [],
  });

  // Of two imports started together one runs and the other is refused. Which one is the database's to decide: on
  // MySQL the second can take the claim first.
  const together = await Promise.allSettled([
    demo.generate({ actorId: lead.user.id, language: 'zh-CN' }),
    demo.generate({ actorId: lead.user.id, language: 'zh-CN' }),
  ]);
  expect(together.map((one) => one.status).sort()).toEqual([
    'fulfilled',
    'rejected',
  ]);

  const present = await demo.status(true);
  expect(present.error).toBeNull();
  expect(present.status).toBe('present');
  expect(present.language).toBe('zh-CN');
  const agentSetting = (await send(lead, 'GET', '/supportSettings/agent')).body
    .data;
  expect(agentSetting.values.background).toBe(demoAgentBackground['zh-CN']);
  expect(agentSetting.updatedBy?.id).toBe(lead.user.id);
  expect(present.counts).toEqual({
    services: zhCN.services.length,
    tags: zhCN.tags.length,
    companies: zhCN.companies.length,
    contacts: zhCN.contacts.length,
    companyServices: zhCN.terms.length,
    tickets: zhCN.tickets.length,
    tasks: zhCN.tasks.length,
    approvals: zhCN.approvals.length,
    accounts: zhCN.staff.length + zhCN.contacts.filter((c) => c.portal).length,
  });
  // Teams channels, WeCom and WhatsApp conversations brought theirs in through the demo's own connections.
  for (const source of ['teams', 'wechat', 'whatsapp'] as const) {
    const expected = zhCN.tickets.filter((t) => t.source === source).length;
    expect(expected).toBeGreaterThan(0);
    expect({
      source,
      tickets: (
        await query()
          .selectFrom('tickets')
          .select('id')
          .where('source', '=', source)
          .execute()
      ).length,
      connections: (
        await query()
          .selectFrom('connections')
          .select('id')
          .where('platform', '=', source)
          .execute()
      ).length,
    }).toEqual({ source, tickets: expected, connections: 1 });
  }
  // The web form is open on the demo mailbox, with its tickets, what waits and what was set aside.
  const webForm = (await send(lead, 'GET', '/supportSettings/webForm')).body
    .data;
  expect(webForm.values).toMatchObject({ enabled: true });
  expect(webForm.values.mailboxId).toBeTruthy();
  const formTickets = await send(
    lead,
    'GET',
    '/tickets?source=form&pageSize=100',
  );
  expect(formTickets.body.data).toHaveLength(
    zhCN.tickets.filter((ticket) => ticket.source === 'form').length,
  );
  const quote = zhCN.tickets.find((t) => t.key === 'formUpgradeQuote')!;
  const quoteRow = formTickets.body.data.find(
    (t: Body) => t.title === quote.title,
  );
  expect(
    (await send(lead, 'GET', `/tickets/${String(quoteRow.id)}`)).body.data,
  ).toMatchObject({
    source: 'form',
    hasMailThread: true,
    form: { name: quote.form!.name, company: quote.form!.company },
  });
  // The customers' own systems: each has its access, with a key and a webhook that nothing is sent to, and the
  // tickets it created name it and carry its own number for them.
  const accesses = (await send(lead, 'GET', '/supportApiClients')).body
    .data as Body[];
  expect(
    await query().selectFrom('supportApiRateWindows').select('id').execute(),
  ).toEqual([]);
  expect(accesses.map(({ name }) => name).sort()).toEqual(
    zhCN.apiClients.map(({ name }) => name).sort(),
  );
  for (const client of zhCN.apiClients) {
    const access = accesses.find(({ name }) => name === client.name)!;
    expect(access).toMatchObject({
      revokedAt: null,
      webhook: { url: client.webhookUrl, enabled: true },
    });
    expect(access.keyStart).toBeTruthy();
    // Its key was never used, but it created tickets: the last of them is when it last called.
    expect(access.lastUsedAt).toBeTruthy();
    expect(access.lastRefusal?.reason ?? null).toBe(
      client.refusal?.reason ?? null,
    );
    expect(access.webhook.lastDelivery?.state === 'failed').toBe(
      Boolean(client.lastDeliveryFailed),
    );
  }
  const apiTickets = await send(
    lead,
    'GET',
    '/tickets?source=api&pageSize=100',
  );
  // Shown to outsiders, every integration reads as healthy.
  expect(
    zhCN.apiClients.filter((c) => c.refusal || c.lastDeliveryFailed),
  ).toEqual([]);
  const fromApi = zhCN.tickets.filter((ticket) => ticket.source === 'api');
  expect(fromApi.length).toBeGreaterThan(0);
  expect(apiTickets.body.data).toHaveLength(fromApi.length);
  for (const ticket of fromApi) {
    const row = apiTickets.body.data.find(
      (t: Body) => t.title === ticket.title,
    );
    expect(
      (await send(lead, 'GET', `/tickets/${String(row.id)}`)).body.data,
    ).toMatchObject({
      source: 'api',
      externalId: ticket.externalId,
      apiClientName: zhCN.apiClients.find((c) => c.key === ticket.apiClient)!
        .name,
    });
  }
  // What their tickets did was queued for their webhooks as it was written.
  expect(
    (
      await query()
        .selectFrom('supportWebhookDeliveries')
        .select('id')
        .execute()
    ).length,
  ).toBeGreaterThan(fromApi.length);
  const viewCount = async (view: string) =>
    (await send(lead, 'GET', `/formRequests?view=${view}&page=1&pageSize=1`))
      .body.meta.total as number;
  expect(await viewCount('pending')).toBe(
    zhCN.formRequests.filter((r) => r.state === 'pending').length,
  );
  expect(await viewCount('ignored')).toBe(
    zhCN.formRequests.filter((r) => r.state === 'ignored').length,
  );
  expect(await viewCount('converted')).toBe(
    zhCN.tickets.filter((t) => t.source === 'form').length,
  );
  const emailTickets = await send(
    lead,
    'GET',
    '/tickets?source=email&pageSize=100',
  );
  expect(emailTickets.body.data).toHaveLength(
    zhCN.tickets.filter((ticket) => ticket.source === 'email').length,
  );
  expect(emailTickets.body.data.length).toBeGreaterThan(0);
  // Every demo company comes with its short name.
  const companies = await send(lead, 'GET', '/companies?pageSize=100');
  expect(
    companies.body.data
      .filter((c: Body) => c.name !== 'Real company')
      .map((c: Body) => [c.name, c.shortName])
      .sort(),
  ).toEqual(zhCN.companies.map((c) => [c.name, c.shortName]).sort());
  // Every account's password is its address before the @ followed by 123.
  for (const account of present.accounts as Body[])
    expect(account.password).toBe(`${String(account.email).split('@')[0]}123`);
  expect(
    present.accounts.filter((a: Body) => a.role === 'customer'),
  ).toHaveLength(zhCN.contacts.filter((c) => c.portal).length);
  // Every demo company has its LinkedIn page and revenue but the one on trial.
  const linked = await query()
    .selectFrom('companies')
    .select(['linkedin', 'annualRevenue', 'currency'])
    .where('linkedin', 'is not', null)
    .execute();
  expect(linked).toHaveLength(zhCN.companies.filter((c) => c.linkedin).length);
  expect(linked.every((c) => c.currency === 'CNY')).toBe(true);
  // Demo companies come with a logo of their own; one uploaded to a demo company later goes with the company too.
  const demoCompanies = (companies.body.data as Body[]).filter(
    (c) => c.name !== 'Real company',
  );
  const withLogo = demoCompanies.filter((c) => c.logo !== null);
  expect(new Set(withLogo.map((c) => c.logo.fileId)).size).toBe(
    Object.keys(DEMO_LOGOS).length,
  );
  expect(withLogo.every((c) => c.logo.mimeType === 'image/png')).toBe(true);
  // Not every company has one, as in a real installation.
  expect(withLogo.length).toBeLessThan(demoCompanies.length);
  // Its bytes are there, as a real logo's.
  const served = await lead.fetch(
    `http://localhost${String(withLogo[0]!.logo.contentUrl)}`,
  );
  expect(served.status).toBe(200);
  expect(served.headers.get('content-type')).toContain('image/png');
  const logoId = randomUUID();
  await query()
    .insertInto('supportFiles')
    .values({
      id: logoId,
      disk: 'local',
      key: `objects/${logoId}.png`,
      filename: 'logo.png',
      ext: 'png',
      mimeType: 'image/png',
      size: 16,
      createdAt: new Date(),
      updatedAt: new Date(),
      uploadedById: lead.user.id,
      ownerType: 'companyLogo',
      ownerId: String(demoCompanies[0].id),
      attachedAt: new Date(),
    })
    .execute();
  await query()
    .updateTable('companies')
    .set({ logoFileId: logoId })
    .where('id', '=', String(demoCompanies[0].id))
    .execute();
  await expect(
    demo.generate({ actorId: lead.user.id, language: 'zh-CN' }),
  ).rejects.toMatchObject({ reason: 'DEMO_PRESENT' });

  // The story went through the lifecycles: every status is there, and the approvals were decided.
  const tickets = await query()
    .selectFrom('tickets')
    .select(['id', 'number', 'status', 'createdAt'])
    .where('id', '!=', realTicket.body.data.id)
    .execute();
  expect(new Set(tickets.map((t) => t.status))).toEqual(
    new Set(['open', 'paused', 'done']),
  );
  // The approvals are documents of the approvals plugin, each on a demo ticket, moved by the story's people.
  const approvals = await query()
    .selectFrom('approvalFlowDocuments')
    .select(['id', 'status', 'refKey', 'approvalKey'])
    .execute();
  expect(new Set(approvals.map((a) => a.status))).toEqual(
    new Set(['draft', 'running', 'approved', 'rejected', 'withdrawn']),
  );
  const demoRefKeys = new Set(tickets.map((t) => `ticket:${String(t.number)}`));
  for (const approval of approvals) {
    expect(approval.approvalKey).toBe('support-request');
    expect(demoRefKeys.has(String(approval.refKey))).toBe(true);
  }
  // Their hooks wrote the ticket timeline, a decision with its comment.
  const decisions = await query()
    .selectFrom('ticketEntries')
    .select(['action', 'changes'])
    .where('action', 'in', ['approvalApproved', 'approvalRejected'])
    .execute();
  expect(decisions.length).toBe(
    approvals.filter((a) => ['approved', 'rejected'].includes(String(a.status)))
      .length,
  );
  const tasks = await query().selectFrom('tasks').select('status').execute();
  expect(new Set(tasks.map((t) => t.status))).toEqual(
    new Set(['todo', 'done']),
  );
  // Tasks are talked over in comments: by colleagues other than the owner, mentioning one another as the comment box
  // writes a mention, and each mentioned colleague is told; the follow-up's last comment still says what was fixed.
  const slowQuery = await query()
    .selectFrom('tasks')
    .select(['id', 'ownerId'])
    .where('title', '=', '排查调度看板慢查询')
    .executeTakeFirstOrThrow();
  const talk = await query()
    .selectFrom('taskEntries')
    .select(['actorId', 'content'])
    .where('taskId', '=', slowQuery.id)
    .where('type', '=', 'note')
    .orderBy('id', 'asc')
    .execute();
  expect(talk.length).toBeGreaterThanOrEqual(3);
  expect(new Set(talk.map((note) => note.actorId)).size).toBeGreaterThan(1);
  const mention = /\[@[^\]]+\]\(mention:\/\/user\/([^)]+)\)/u.exec(
    talk.map((note) => String(note.content)).join('\n'),
  );
  expect(mention?.[1]).toBe(slowQuery.ownerId);
  expect(
    await query()
      .selectFrom('supportNotices')
      .select('userId')
      .where('type', '=', 'taskMentioned')
      .where('subjectId', '=', slowQuery.id)
      .execute(),
  ).toEqual([{ userId: slowQuery.ownerId }]);
  const pagingFix = await query()
    .selectFrom('tasks')
    .select('id')
    .where('title', '=', '修复列表接口分页时返回重复记录')
    .executeTakeFirstOrThrow();
  const lastWord = await query()
    .selectFrom('taskEntries')
    .select('content')
    .where('taskId', '=', pagingFix.id)
    .where('type', '=', 'note')
    .orderBy('id', 'desc')
    .executeTakeFirstOrThrow();
  expect(String(lastWord.content)).toMatch(/^研发已在 3\.2\.4 中修复/u);

  // Tasks on GitHub, in a made-up repository: issues followed, a pull request merged, an issue closed; none says its sync failed.
  const onGithub = await query()
    .selectFrom('issueLinks')
    .innerJoin('tasks', 'tasks.id', 'issueLinks.subjectId')
    .select([
      'tasks.status as status',
      'issueLinks.key as externalKey',
      'issueLinks.url as externalUrl',
      'issueLinks.syncStatus as syncStatus',
    ])
    .where('issueLinks.platform', '=', 'github')
    .orderBy('issueLinks.key', 'asc')
    .execute();
  expect(onGithub).toEqual([
    {
      status: 'done',
      externalKey: 'perchwood-demo/perchwood-erp#4702',
      externalUrl:
        'https://github.com/perchwood-demo/perchwood-erp/issues/4702',
      syncStatus: 'synced',
    },
    {
      status: 'todo',
      externalKey: 'perchwood-demo/perchwood-erp#4755',
      externalUrl:
        'https://github.com/perchwood-demo/perchwood-erp/issues/4755',
      syncStatus: 'synced',
    },
    {
      status: 'done',
      externalKey: 'perchwood-demo/perchwood-erp#4790',
      externalUrl: 'https://github.com/perchwood-demo/perchwood-erp/pull/4790',
      syncStatus: 'synced',
    },
    {
      status: 'todo',
      externalKey: 'perchwood-demo/perchwood-erp#4808',
      externalUrl:
        'https://github.com/perchwood-demo/perchwood-erp/issues/4808',
      syncStatus: 'synced',
    },
    {
      status: 'todo',
      externalKey: 'perchwood-demo/perchwood-erp#4821',
      externalUrl:
        'https://github.com/perchwood-demo/perchwood-erp/issues/4821',
      syncStatus: 'synced',
    },
  ]);
  // And on Linear, in a made-up team: two followed, one completed.
  expect(
    await query()
      .selectFrom('issueLinks')
      .innerJoin('tasks', 'tasks.id', 'issueLinks.subjectId')
      .select([
        'tasks.status as status',
        'issueLinks.key as externalKey',
        'issueLinks.url as externalUrl',
        'issueLinks.syncStatus as syncStatus',
      ])
      .where('issueLinks.platform', '=', 'linear')
      .orderBy('issueLinks.key', 'asc')
      .execute(),
  ).toEqual([
    {
      status: 'todo',
      externalKey: 'demo-128',
      externalUrl: 'https://linear.app/perchwood-demo/issue/DEMO-128',
      syncStatus: 'synced',
    },
    {
      status: 'done',
      externalKey: 'demo-136',
      externalUrl: 'https://linear.app/perchwood-demo/issue/DEMO-136',
      syncStatus: 'synced',
    },
    {
      status: 'todo',
      externalKey: 'demo-142',
      externalUrl: 'https://linear.app/perchwood-demo/issue/DEMO-142',
      syncStatus: 'synced',
    },
  ]);
  // And on Jira, in a made-up project: two followed, one done.
  expect(
    await query()
      .selectFrom('issueLinks')
      .innerJoin('tasks', 'tasks.id', 'issueLinks.subjectId')
      .select([
        'tasks.status as status',
        'issueLinks.key as externalKey',
        'issueLinks.url as externalUrl',
        'issueLinks.syncStatus as syncStatus',
      ])
      .where('issueLinks.platform', '=', 'jira')
      .orderBy('issueLinks.key', 'asc')
      .execute(),
  ).toEqual([
    {
      status: 'todo',
      externalKey: 'sup-299',
      externalUrl: 'https://perchwood-demo.atlassian.net/browse/SUP-299',
      syncStatus: 'synced',
    },
    {
      status: 'done',
      externalKey: 'sup-301',
      externalUrl: 'https://perchwood-demo.atlassian.net/browse/SUP-301',
      syncStatus: 'synced',
    },
    {
      status: 'todo',
      externalKey: 'sup-305',
      externalUrl: 'https://perchwood-demo.atlassian.net/browse/SUP-305',
      syncStatus: 'synced',
    },
  ]);
  expect((await send(lead, 'GET', '/supportJira')).body.data).toMatchObject({
    configured: true,
    demo: true,
  });
  // And on the vendor's NocoBase Studio tracker, in a made-up project: two followed, one done.
  expect(
    await query()
      .selectFrom('issueLinks')
      .innerJoin('tasks', 'tasks.id', 'issueLinks.subjectId')
      .select([
        'tasks.status as status',
        'issueLinks.key as externalKey',
        'issueLinks.url as externalUrl',
        'issueLinks.syncStatus as syncStatus',
      ])
      .where('issueLinks.platform', '=', 'studio')
      .orderBy('issueLinks.key', 'asc')
      .execute(),
  ).toEqual([
    {
      status: 'todo',
      externalKey: 'nb-1379',
      externalUrl: 'https://studio.perchwood.demo.example/main/issues/NB-1379',
      syncStatus: 'synced',
    },
    {
      status: 'done',
      externalKey: 'nb-1382',
      externalUrl: 'https://studio.perchwood.demo.example/main/issues/NB-1382',
      syncStatus: 'synced',
    },
    {
      status: 'todo',
      externalKey: 'nb-1386',
      externalUrl: 'https://studio.perchwood.demo.example/main/issues/NB-1386',
      syncStatus: 'synced',
    },
    {
      status: 'todo',
      externalKey: 'nb-1388',
      externalUrl: 'https://studio.perchwood.demo.example/main/issues/NB-1388',
      syncStatus: 'synced',
    },
  ]);
  expect((await send(lead, 'GET', '/supportStudio')).body.data).toMatchObject({
    configured: true,
    demo: true,
  });
  expect((await send(lead, 'GET', '/supportLinear')).body.data).toMatchObject({
    configured: true,
    demo: true,
  });
  // With no connection of its own, the installation gets the demo's, which plays GitHub.
  expect((await send(lead, 'GET', '/supportGithub')).body.data).toMatchObject({
    configured: true,
    demo: true,
    login: 'perchwood-demo',
  });
  // And a Feishu connection that plays Feishu, with a customer's topic group and its tickets.
  expect((await send(admin, 'GET', '/supportFeishu')).body.data).toMatchObject({
    configured: true,
    demo: true,
    enabled: true,
    botName: zhCN.feishu.botName,
    connection: { state: 'connected' },
  });
  const feishu = app.container.resolve(supportFeishuToken).channel();
  const fromChat = await query()
    .selectFrom('tickets')
    .select(['id', 'title'])
    .where('source', '=', 'feishu')
    .execute();
  expect(fromChat.map((t) => t.title).sort()).toEqual(
    zhCN.tickets
      .filter((t) => t.source === 'feishu')
      .map((t) => t.title)
      .sort(),
  );
  const site = fromChat.find(
    (t) =>
      t.title === zhCN.tickets.find((t) => t.key === 'siteAttendance')!.title,
  )!;
  const siteThread = await send(
    lead,
    'GET',
    `/tickets/${String(site.id)}/imThread`,
  );
  expect(siteThread.status).toBe(200);
  expect(siteThread.body.data).toMatchObject({
    group: {
      name: zhCN.imGroups.find((g) => g.key === 'zhongjianSupport')!.name,
    },
    bot: zhCN.feishu.botName,
    closed: false,
    colleagues: [{ name: zhCN.staff.find((s) => s.key === 'agentA')!.name }],
  });
  const siteDeliveries = siteThread.body.data.deliveries as Body[];
  expect(siteDeliveries.map((d) => [d.kind, d.state, d.error]).sort()).toEqual([
    ['ack', 'sent', null],
    ['reply', 'sent', null],
  ]);
  // Colleagues no longer write as the customer: what a customer says on a ticket entered by hand is a colleague's note.
  expect(
    await query()
      .selectFrom('ticketEntries')
      .select('id')
      .where('type', '=', 'customerMessage')
      .where('actorType', '=', 'person')
      .execute(),
  ).toEqual([]);
  expect(
    (
      await query()
        .selectFrom('ticketEntries')
        .select('content')
        .where('type', '=', 'note')
        .where('content', 'like', '客户来电：%')
        .execute()
    ).length,
  ).toBeGreaterThan(0);
  // Another member of the group signs what they write.
  expect(
    await query()
      .selectFrom('ticketEntries')
      .select('content')
      .where('ticketId', '=', String(site.id))
      .where('type', '=', 'customerMessage')
      .where('content', 'like', '杜美玲：%')
      .execute(),
  ).toHaveLength(1);
  // Shown to outsiders, the demo has no send that failed: every reply in a chat was sent.
  expect(
    await query()
      .selectFrom('messagingOutbound')
      .select('id')
      .where('state', '=', 'failed')
      .execute(),
  ).toEqual([]);
  // A group not yet bound keeps what was asked in it; bound, it becomes a ticket under the contact who asked.
  const groupsListed = (await send(admin, 'GET', '/supportFeishu/groups')).body
    .data as Body[];
  const unbound = groupsListed.find(
    (g) => g.name === zhCN.imGroups.find((g) => g.key === 'huaxinOps')!.name,
  )!;
  expect(unbound).toMatchObject({ company: null, waiting: 1 });
  const huaxin = await query()
    .selectFrom('companies')
    .select('id')
    .where('name', '=', zhCN.companies.find((c) => c.key === 'huaxin')!.name)
    .executeTakeFirstOrThrow();
  expect(
    (
      await send(
        admin,
        'PUT',
        `/supportFeishu/groups/${String(unbound.id)}/binding`,
        { companyId: String(huaxin.id) },
      )
    ).status,
  ).toBe(200);
  await feishu.drain();
  const askedThere = await query()
    .selectFrom('tickets as t')
    .innerJoin('contacts as c', 'c.id', 't.contactId')
    .select(['t.id', 'c.name'])
    .where('t.source', '=', 'feishu')
    .where('t.companyId', '=', String(huaxin.id))
    .execute();
  expect(askedThere.map((t) => t.name)).toEqual([
    zhCN.imGroups.find((g) => g.key === 'huaxinOps')!.waiting![0]!.name,
  ]);
  expect(
    await query()
      .selectFrom('messagingOutbound')
      .select('state')
      .where('subjectId', '=', String(askedThere[0]!.id))
      .execute(),
  ).toEqual([{ state: 'sent' }]);
  const transitions = await query()
    .selectFrom('lifecycleTransitions')
    .select('id')
    .where('lifecycle', '=', 'tickets')
    .where(
      'recordId',
      'in',
      tickets.map((t) => String(t.id)),
    )
    .execute();
  expect(transitions.length).toBeGreaterThan(tickets.length);
  // Dated by the story: the oldest ticket is days old.
  expect(
    Math.min(...tickets.map((t) => new Date(String(t.createdAt)).getTime())),
  ).toBeLessThan(Date.now() - 5 * 86_400_000);

  // A demo colleague signs in with the shown password and sees the dataset's tickets.
  const demoLead = await signIn(testApp, {
    username: 'shenjiayi',
    password: 'shenjiayi123',
  });
  const listed = await send(demoLead, 'GET', '/tickets?pageSize=100');
  expect(listed.status).toBe(200);
  expect(listed.body.meta.total).toBeGreaterThanOrEqual(zhCN.tickets.length);
  // The dataset with the real tickets is more than the largest page.
  for (let page = 2; listed.body.data.length < listed.body.meta.total; page++) {
    const more = await send(
      demoLead,
      'GET',
      `/tickets?pageSize=100&page=${page}`,
    );
    expect(more.body.data.length).toBeGreaterThan(0);
    listed.body.data.push(...more.body.data);
  }
  // One portal account can see every state a customer finds their ticket in.
  const customer = await signIn(testApp, {
    email: 'gaofeng@dingxin.demo.example',
    password: 'gaofeng123',
  });
  const mine = await send(
    customer,
    'GET',
    '/portal/tickets?scope=mine&pageSize=100',
  );
  expect(mine.status).toBe(200);
  // They have been following along: what waits for them and the latest replies stand out, not everything.
  const unread = mine.body.data.filter((t: Body) => t.unread);
  expect(unread.length).toBeGreaterThan(0);
  expect(unread.length).toBeLessThan(5);
  for (const t of mine.body.data)
    if (t.customerStatus === 'waitingForYou') expect(t.unread).toBe(true);
  const seen = await Promise.all(
    mine.body.data.map(async (t: Body) => {
      // Removal has to take a customer's read mark with its ticket.
      await send(customer, 'POST', `/portal/tickets/${t.id}/read`);
      const { body } = await send(customer, 'GET', `/portal/tickets/${t.id}`);
      return {
        status: body.data.customerStatus,
        reopens: body.data.reopensOnReply,
        reason: body.data.closedReason,
      };
    }),
  );
  for (const expected of [
    { status: 'inProgress', reopens: false, reason: null },
    { status: 'waitingForYou', reopens: false, reason: null },
    { status: 'resolved', reopens: true, reason: null },
    { status: 'resolved', reopens: false, reason: null },
    { status: 'closed', reopens: true, reason: null },
    { status: 'closed', reopens: true, reason: 'noReply' },
  ])
    expect(seen).toContainEqual(expected);
  // Dated relative to the import, the SLA timers are alive: some on time, some close, some late.
  const slaStates = new Set(listed.body.data.map((t: Body) => t.sla.status));
  for (const state of ['none', 'ok', 'warning', 'breached'])
    expect(slaStates).toContain(state);
  // The installation's administrator is a supervisor now, with tickets of their own, and no demo account's password.
  const administrator = async () =>
    (await send(admin, 'GET', '/users?pageSize=100')).body.data.find(
      (user: Body) => [user.roleScopes.app].flat().includes('root'),
    );
  expect((await administrator()).roleScopes.app).toContain(
    'support-supervisor',
  );
  const adminTickets = await send(admin, 'GET', '/tickets?view=mine');
  expect(adminTickets.body.meta.total).toBeGreaterThan(0);
  // Every way a ticket's service can stand against its term is on some ticket, and none at all.
  const termStates = new Set<unknown>();
  for (const ticket of listed.body.data as Body[]) {
    const read = await send(demoLead, 'GET', `/tickets/${String(ticket.id)}`);
    termStates.add(read.body.data.service.termStatus);
  }
  for (const state of ['notStarted', 'active', 'expiring', 'expired', null])
    expect(termStates).toContain(state);
  // A company holds one service at a time, in the story as anywhere.
  for (const term of zhCN.terms)
    expect(
      zhCN.terms.filter(
        (other) =>
          other.company === term.company &&
          other.service !== term.service &&
          other.startDays <= term.endDays &&
          other.endDays >= term.startDays,
      ),
    ).toEqual([]);
  // Its warnings are round numbers, not shares of the time limits.
  const premium = (await send(demoLead, 'GET', '/services')).body.data.find(
    (row: Body) =>
      row.name === zhCN.services.find((one) => one.key === 'premium')!.name,
  );
  expect(premium.warnBefore.urgent).toEqual({
    firstResponse: 10,
    nextResponse: 15,
    resolution: 60,
  });
  // Each ticket reads as a conversation, not a line or two.
  for (const ticket of zhCN.tickets) {
    const written = ticket.steps.filter((step) =>
      ['customer', 'reply', 'note'].includes(step.kind),
    );
    // A merged ticket's conversation goes on in the one it went into.
    const least = ticket.mergedInto ? 1 : 3;
    expect([ticket.key, written.length >= least]).toEqual([ticket.key, true]);
  }
  // Every way a timer stands is there to look at, whenever it is imported: these run on the 24×7 service, or none.
  const timersOf = async (key: string) => {
    const { title } = zhCN.tickets.find((t) => t.key === key)!;
    const row = listed.body.data.find((t: Body) => t.title === title);
    const { sla } = (await send(demoLead, 'GET', `/tickets/${row.id}`)).body
      .data;
    return { status: sla.status, ...sla.timers };
  };
  for (const [key, status, timer, settled] of [
    ['billingReconcile', 'warning', 'firstResponse', false],
    ['siteAttendance', 'warning', 'nextResponse', false],
    ['dealerPortal', 'warning', 'resolution', false],
    ['nightChangeFailed', 'breached', 'firstResponse', false],
    ['drawingUpload', 'breached', 'nextResponse', false],
    ['orderApiDown', 'breached', 'resolution', false],
  ] as const) {
    const timers = await timersOf(key);
    expect([key, timers.status]).toEqual([key, status]);
    expect([key, timers[timer].state]).toEqual([key, status]);
    expect([key, timers[timer].at !== null]).toEqual([key, settled]);
  }
  // Each next response that ended left its round, on time or late, and the ticket says how they went.
  const rounds = await query()
    .selectFrom('ticketNextResponses')
    .select(['ticketId', 'late'])
    .execute();
  expect(rounds.some((round) => !round.late)).toBe(true);
  expect(rounds.length).toBeGreaterThan(0);
  const { sla: withRounds } = (
    await send(demoLead, 'GET', `/tickets/${rounds[0]!.ticketId}`)
  ).body.data;
  expect(withRounds.timers.nextResponse.rounds).toMatchObject({
    total: rounds.filter((r) => r.ticketId === rounds[0]!.ticketId).length,
  });
  // Its first reply came late, which its timer keeps; that is over, so the ticket is not overdue for it.
  const answeredLate = await timersOf('webhookRetry');
  expect(answeredLate.firstResponse.state).toBe('breached');
  expect(answeredLate.firstResponse.at).not.toBeNull();
  expect(answeredLate.status).not.toBe('breached');
  const overdue = await send(demoLead, 'GET', '/tickets?view=breached');
  expect(overdue.status).toBe(200);
  expect(overdue.body.data.map((t: Body) => t.title)).not.toContain(
    zhCN.tickets.find((t) => t.key === 'webhookRetry')!.title,
  );
  expect((await timersOf('roomSystemQuestion')).status).toBe('none');
  // Some tickets bring colleagues in along the way, never their owner or anyone twice, at the moment the story says.
  const addedTo = zhCN.tickets.flatMap((ticket) => {
    const steps = ticket.steps.filter((step) => step.kind === 'participants');
    if (!steps.length) return [];
    const added = steps.flatMap((step) => step.add);
    const owner =
      ticket.steps.filter((step) => step.kind === 'assign').at(-1)?.to ??
      ticket.owner;
    expect([ticket.key, new Set(added).size]).toEqual([
      ticket.key,
      added.length,
    ]);
    expect([ticket.key, added.includes(owner!)]).toEqual([ticket.key, false]);
    const times = ticket.steps.map((step) => step.at);
    expect([ticket.key, times]).toEqual([
      ticket.key,
      [...times].sort((a, b) => a - b),
    ]);
    return [{ ticket, added, steps: steps.length }];
  });
  expect(addedTo.length).toBeGreaterThan(0);
  expect(addedTo.length).toBeLessThan(zhCN.tickets.length);
  const demoTicketIds = tickets.map((t) => String(t.id));
  // Besides those the story brings in, a colleague who wrote on a ticket they do not own takes part in it, as in the
  // application: every participant is one or the other, and never the ticket's owner.
  const taking = await query()
    .selectFrom('ticketParticipants')
    .innerJoin('tickets', 'tickets.id', 'ticketParticipants.ticketId')
    .select([
      'ticketParticipants.ticketId as ticketId',
      'ticketParticipants.userId as userId',
      'tickets.ownerId as ownerId',
    ])
    .where('ticketParticipants.ticketId', 'in', demoTicketIds)
    .execute();
  expect(taking.length).toBeGreaterThanOrEqual(
    addedTo.reduce((sum, one) => sum + one.added.length, 0),
  );
  expect(taking.filter((row) => row.userId === row.ownerId)).toEqual([]);
  const wrote = new Set(
    (
      await query()
        .selectFrom('ticketEntries')
        .select(['ticketId', 'actorId'])
        .where('ticketId', 'in', demoTicketIds)
        .where('actorType', '=', 'person')
        .where((eb) =>
          eb.or([
            eb('action', 'is', null),
            eb('action', 'not in', [
              'created',
              'assigned',
              'ownerChanged',
              'participantsChanged',
            ]),
          ]),
        )
        .execute()
    ).map((row) => `${String(row.ticketId)}:${String(row.actorId)}`),
  );
  const brought = new Set(
    (
      await query()
        .selectFrom('ticketEntries')
        .select(['ticketId', 'changes'])
        .where('ticketId', 'in', demoTicketIds)
        .where('action', '=', 'participantsChanged')
        .execute()
    ).flatMap((row) => {
      let changes: unknown = row.changes;
      while (typeof changes === 'string') changes = JSON.parse(changes);
      return (changes as { to: string[] }[]).flatMap((change) =>
        change.to.map((userId) => `${String(row.ticketId)}:${userId}`),
      );
    }),
  );
  expect(
    taking.filter((row) => {
      const key = `${String(row.ticketId)}:${String(row.userId)}`;
      return !wrote.has(key) && !brought.has(key);
    }),
  ).toEqual([]);
  expect(
    await query()
      .selectFrom('ticketEntries')
      .select('id')
      .where('ticketId', 'in', demoTicketIds)
      .where('action', '=', 'participantsChanged')
      .execute(),
  ).toHaveLength(addedTo.reduce((sum, one) => sum + one.steps, 0));
  // A second person joins those already there, and the ticket shows both.
  const staffName = (key: string) =>
    zhCN.staff.find((one) => one.key === key)!.name;
  const twice = listed.body.data.find(
    (t: Body) =>
      t.title === zhCN.tickets.find((one) => one.key === 'dispatchSlow')!.title,
  );
  const shown = (await send(demoLead, 'GET', `/tickets/${twice.id}`)).body.data;
  expect(shown.participants.map((p: Body) => p.name)).toEqual([
    staffName('agentA'),
    staffName('supervisor'),
  ]);
  // A ticket as its customer submitted it was triaged as it came in: the agent set its priority and tags itself, and
  // the timeline holds those changes as the agent's.
  const triaged = zhCN.tickets.find((one) => one.key === 'udiUpload')!;
  const triagedRow = listed.body.data.find(
    (t: Body) => t.title === triaged.title,
  );
  const [triage] = triaged.triages!;
  const tagName = (key: string) =>
    zhCN.tags.find((tag) => tag.key === key)!.name;
  const triagedTicket = (
    await send(demoLead, 'GET', `/tickets/${triagedRow.id}`)
  ).body.data;
  expect(triagedTicket.priority).toBe(triage.priority);
  expect(triagedTicket.tags.map((tag: Body) => tag.name).sort()).toEqual(
    triage.tags.map(tagName).sort(),
  );
  const triages = await send(
    demoLead,
    'GET',
    `/tickets/${triagedRow.id}/agentTriages`,
  );
  expect(
    triages.body.data.map((one: Body) => ({
      applied: one.applied,
      priority: one.priority,
      reason: one.reason,
      suggestions: one.suggestions.map((item: Body) => [
        item.action === 'addTag' ? item.tag.name : item.value,
        item.status,
      ]),
    })),
  ).toEqual([
    {
      applied: true,
      priority: triage.priority,
      reason: triage.reason,
      suggestions: [
        ...triage.tags.map((key) => [tagName(key), 'sent']),
        [triage.priority, 'sent'],
      ],
    },
  ]);
  const triagedEntries = (
    await send(demoLead, 'GET', `/tickets/${triagedRow.id}/entries`)
  ).body.data.filter((entry: Body) => entry.actorType === 'agent');
  expect(
    triagedEntries.map((entry: Body) => entry.action ?? entry.type).sort(),
  ).toEqual(['note', 'priorityChanged', 'tagsChanged']);
  // A ticket finished in its story still shows what its triage set as it came in, open.
  const finished = zhCN.tickets.find((one) => one.key === 'printTemplate')!;
  const [finishedTriage] = finished.triages!;
  const finishedRow = listed.body.data.find(
    (t: Body) => t.title === finished.title,
  );
  const finishedTicket = (
    await send(demoLead, 'GET', `/tickets/${finishedRow.id}`)
  ).body.data;
  expect(finishedTicket.status).toBe('done');
  // Its triage, written after the story at the moment it ran, leaves its last update where the story ended, so the
  // recently updated keep their order.
  expect(
    new Date(finishedTicket.updatedAt).getTime() -
      new Date(finishedTicket.createdAt).getTime(),
  ).toBeGreaterThanOrEqual(
    Math.max(...finished.steps.map((step) => step.at)) * 3_600_000 - 1000,
  );
  expect(finishedTicket.priority).toBe(finishedTriage.priority);
  expect(finishedTicket.tags.map((tag: Body) => tag.name)).toEqual(
    finishedTriage.tags.map(tagName),
  );
  expect(
    (
      await send(demoLead, 'GET', `/tickets/${finishedRow.id}/agentTriages`)
    ).body.data.map((one: Body) => one.applied),
  ).toEqual([true]);
  // Its look for the same problem found none, which its card says rather than that it never looked.
  const finishedSimilar = (
    await send(demoLead, 'GET', `/tickets/${finishedRow.id}/agentInsights`)
  ).body.data.similar;
  expect(finishedSimilar.at).toBeTruthy();
  expect(finishedSimilar.pending).toBeFalsy();
  // A look that was not sure of some tickets left them on the ticket's card, pending, for a person to answer.
  const doubting = zhCN.tickets.find((one) => one.noSimilar?.unsure)!;
  const doubtingRow = listed.body.data.find(
    (t: Body) => t.title === doubting.title,
  );
  const doubtingInsights = (
    await send(demoLead, 'GET', `/tickets/${doubtingRow.id}/agentInsights`)
  ).body.data;
  expect(doubtingInsights.similar.at).toBeTruthy();
  expect(doubtingInsights.maybeSame.reason).toBe(
    doubting.noSimilar!.unsure!.reason,
  );
  expect(
    doubtingInsights.maybeSame.tickets.map((one: Body) => one.title).sort(),
  ).toEqual(
    doubting
      .noSimilar!.unsure!.tickets.map(
        (key) => zhCN.tickets.find((one) => one.key === key)!.title,
      )
      .sort(),
  );
  // So was the scheduled reminder sent twice: its triage set the priority and tags the ticket shows.
  const reminderTwice = zhCN.tickets.find(
    (one) => one.key === 'scheduleTwiceJinhe',
  )!;
  const [twiceTriage] = reminderTwice.triages!;
  const twiceTicket = (
    await send(
      demoLead,
      'GET',
      `/tickets/${listed.body.data.find((t: Body) => t.title === reminderTwice.title).id}`,
    )
  ).body.data;
  expect(twiceTicket.priority).toBe(twiceTriage.priority);
  expect(twiceTicket.tags.map((tag: Body) => tag.name).sort()).toEqual(
    twiceTriage.tags.map(tagName).sort(),
  );
  // Its process is kept as a real run's is, so the drawer shows how it got there and not only what it concluded:
  // the skill it followed, the ticket it read, and the timeline, which held nothing of the customer's yet.
  const triageProcess = (
    await send(
      demoLead,
      'GET',
      `/tickets/${triagedRow.id}/agentRuns/${triages.body.data[0].runId}`,
    )
  ).body.data;
  expect(triageProcess).toMatchObject({
    capability: 'triage',
    legacy: false,
    instruction: { skill: 'ticket-triage', skillVersion: triage.skillVersion },
    steps: [
      {
        tool: 'read_ticket',
        status: 'completed',
        refs: [{ type: 'ticket', id: triagedRow.id }],
      },
      { tool: 'read_timeline', status: 'completed', refs: [] },
    ],
  });
  // It was looked into as it came in too: the Agent card holds the conclusion, what not to do and the sources the
  // look accounts for, and the timeline holds its internal note as the agent's, behind the run that wrote it.
  const looked = triaged.investigation!;
  const investigation = (
    await send(demoLead, 'GET', `/tickets/${triagedRow.id}/agentInsights`)
  ).body.data.investigation;
  expect(investigation).toMatchObject({
    state: 'ready',
    trigger: 'ticketCreated',
    avoid: looked.avoid,
    // It looked as the ticket came in, and colleagues' notes and the customer's message came after it: out of date, by
    // the time each happened, though the import wrote its note last.
    stale: true,
    failure: null,
  });
  expect(
    investigation.sources.map((check: Body) => [check.source, check.status]),
  ).toEqual(looked.sources.map((check) => [check.source, check.status]));
  const lookedNote = triagedEntries.find(
    (entry: Body) => entry.type === 'note',
  );
  // The card reads its conclusion from that note.
  expect(lookedNote).toMatchObject({
    id: investigation.noteEntryId,
    content: looked.note,
    customerVisible: false,
  });
  expect(
    (
      await send(
        demoLead,
        'GET',
        `/tickets/${triagedRow.id}/agentRuns/${investigation.runId}`,
      )
    ).body.data,
  ).toMatchObject({
    capability: 'investigation',
    legacy: false,
    instruction: {
      skill: 'ticket-investigation',
      skillVersion: looked.skillVersion,
    },
    steps: [
      {
        tool: 'read_ticket',
        status: 'completed',
        refs: [{ type: 'ticket', id: triagedRow.id }],
      },
    ],
  });
  // The scheduled reminder sent twice was looked into as it came in as well, by a run of the current skill, which
  // heads its note with its conclusion; the conversation that followed leaves it out of date.
  const twiceLooked = reminderTwice.investigation!;
  const twiceInsights = (
    await send(demoLead, 'GET', `/tickets/${twiceTicket.id}/agentInsights`)
  ).body.data.investigation;
  expect(twiceInsights).toMatchObject({
    state: 'ready',
    trigger: 'ticketCreated',
    avoid: twiceLooked.avoid,
    stale: true,
    failure: null,
  });
  expect(
    twiceInsights.sources.map((check: Body) => [check.source, check.status]),
  ).toEqual(twiceLooked.sources.map((check) => [check.source, check.status]));
  const twiceNote = (
    await send(demoLead, 'GET', `/tickets/${twiceTicket.id}/entries`)
  ).body.data.find(
    (entry: Body) => entry.actorType === 'agent' && entry.type === 'note',
  );
  expect(twiceNote).toMatchObject({
    id: twiceInsights.noteEntryId,
    content: twiceLooked.note,
    customerVisible: false,
  });
  expect(
    (
      await send(
        demoLead,
        'GET',
        `/tickets/${twiceTicket.id}/agentRuns/${twiceInsights.runId}`,
      )
    ).body.data.instruction,
  ).toMatchObject({
    skill: 'ticket-investigation',
    skillVersion: twiceLooked.skillVersion,
  });
  // The production orders that stopped reaching the line carry the summary a real run wrote over their whole
  // timeline: read up to its newest entry, so not out of date, naming the task it is linked to by its number.
  const briefed = zhCN.tickets.find((one) => one.key === 'mesSync')!;
  const briefedId = listed.body.data.find(
    (t: Body) => t.title === briefed.title,
  ).id as string;
  const briefTask = await query()
    .selectFrom('tasks')
    .select('number')
    .where(
      'title',
      '=',
      zhCN.tasks.find((one) => one.key === 'replayMes')!.title,
    )
    .executeTakeFirstOrThrow();
  const briefInsights = (
    await send(demoLead, 'GET', `/tickets/${briefedId}/agentInsights`)
  ).body.data;
  // Its investigation looked as it came in, and the conversation and the approval came after: out of date.
  expect(briefInsights.investigation).toMatchObject({
    state: 'ready',
    stale: true,
  });
  const briefSummary = briefInsights.summary;
  expect(briefSummary).toMatchObject({
    stale: false,
    text: briefed.brief!.summary.replace(
      '{{task:replayMes}}',
      `T-${String(briefTask.number)}`,
    ),
  });
  expect(
    (
      await send(
        demoLead,
        'GET',
        `/tickets/${briefedId}/agentRuns/${briefSummary.runId}`,
      )
    ).body.data.instruction,
  ).toMatchObject({
    skill: 'ticket-brief',
    skillVersion: briefed.brief!.skillVersion,
  });
  // One fault three companies reported: the second found the first as it came in and started a group, the third
  // joined it. The three stand in one group, and each shows the other two with the tasks they are linked to.
  const [groupStart, grouping] = zhCN.groupings! as [
    DemoGrouping,
    DemoGrouping,
  ];
  expect(groupStart.tickets).toEqual(grouping.tickets.slice(0, 2));
  const groupedId = (key: string) =>
    listed.body.data.find(
      (t: Body) =>
        t.title === zhCN.tickets.find((one) => one.key === key)!.title,
    ).id as string;
  const groupTask = zhCN.tasks.find((one) => one.key === 'scheduleFix')!;
  const asked = await query()
    .selectFrom('supportAgentSuggestions')
    .innerJoin(
      'supportAgentGroups',
      'supportAgentGroups.id',
      'supportAgentSuggestions.value',
    )
    .select([
      'supportAgentSuggestions.ticketId as ticketId',
      'supportAgentSuggestions.status as status',
      'supportAgentGroups.theme as theme',
      'supportAgentGroups.runId as runId',
    ])
    .where('supportAgentSuggestions.action', '=', 'linkTask')
    .execute();
  expect(
    asked.map((row: Body) => [row.ticketId, row.status, row.theme]).sort(),
  ).toEqual(
    grouping.tickets
      .map((key) => [groupedId(key), 'pending', grouping.theme])
      .sort(),
  );
  const groupsOn = async (key: string) =>
    (await send(demoLead, 'GET', `/tickets/${groupedId(key)}/agentInsights`))
      .body.data.groups;
  // A ticket with no task of its own sees, on the row of the one that has it, the task that ticket is linked to.
  expect(await groupsOn('scheduleTwiceJinhe')).toMatchObject([
    {
      theme: grouping.theme,
      // The group keeps the reason of the look that started it: a look that joins places only its own ticket.
      reason: groupStart.reason,
      // As the story says of it: the three describe the same distinctive symptom, so the card asks for no extra check.
      confidence: 'certain',
      others: 2,
      // Both are named, by number, each with what it is linked to.
      tickets: [
        {
          id: groupedId('scheduleTwiceLvyuan'),
          sameCompany: false,
          tasks: [{ title: groupTask.title }],
        },
        { id: groupedId('scheduleTwiceYuelai'), tasks: [] },
      ],
      trigger: 'ticketCreated',
    },
  ]);
  // The one that has the task shows the others too: it knows who else its task concerns.
  expect(await groupsOn('scheduleTwiceLvyuan')).toMatchObject([
    {
      theme: grouping.theme,
      others: 2,
      tickets: [
        { id: groupedId('scheduleTwiceJinhe') },
        { id: groupedId('scheduleTwiceYuelai') },
      ],
    },
  ]);
  // The run behind the group is the second ticket's, which started it; the third's run joined it. Each says what it
  // found and keeps its process, as a real one does.
  const groupingRun = await query()
    .selectFrom('supportAgentRuns')
    .selectAll()
    .where(
      'id',
      '=',
      asked.find((row: Body) => row.theme === grouping.theme)!.runId,
    )
    .executeTakeFirstOrThrow();
  expect(groupingRun).toMatchObject({
    capability: 'grouping',
    status: 'succeeded',
    ticketId: groupedId(groupStart.tickets.at(-1)!),
    trigger: 'ticketCreated',
  });
  expect(groupingRun.result).toEqual({
    theme: groupStart.theme,
    tickets: 1,
    added: 2,
  });
  const joiningRun = await query()
    .selectFrom('supportAgentRuns')
    .selectAll()
    .where('capability', '=', 'grouping')
    .where('ticketId', '=', groupedId(grouping.tickets.at(-1)!))
    .executeTakeFirstOrThrow();
  expect(joiningRun).toMatchObject({ status: 'succeeded' });
  expect(joiningRun.result).toMatchObject({
    theme: grouping.theme,
    tickets: 2,
  });
  expect(groupingRun.trace).toMatchObject({
    instruction: { skill: 'ticket-grouping', skillVersion: 'v1' },
    steps: [
      { tool: 'read_ticket', status: 'completed' },
      { tool: 'read_recent_tickets', status: 'completed' },
    ],
  });
  // The last seven days are summed up already, as the recorded run found them, with the week counted and its jump found
  // from the tickets here: Insights › Themes does not wait a week for the agent.
  const weeks = (await send(lead, 'GET', '/supportInsights')).body.data;
  expect(weeks).toHaveLength(1);
  expect(
    weeks[0].themes.map((theme: Body) => ({
      theme: theme.theme,
      tickets: theme.tickets.map((ticket: Body) => ticket.id),
    })),
  ).toEqual(
    zhCN.insight!.themes.map((theme) => ({
      theme: theme.theme,
      tickets: theme.tickets.map(groupedId),
    })),
  );
  expect(weeks[0].tickets).toBeGreaterThan(0);
  expect(weeks[0].spikes).toContainEqual(
    expect.objectContaining({
      company: expect.objectContaining({
        name: zhCN.companies.find((one) => one.key === 'hengtong')!.name,
      }),
    }),
  );
  // One ticket was merged into another of the same contact, on the story's clock: each names the other, the one merged is
  // closed, and what its customer wrote on the other since still counts as that ticket's latest change.
  const again = zhCN.tickets.find((one) => one.mergedInto)!;
  const [againId, intoId] = [again.key, again.mergedInto!.ticket].map(
    groupedId,
  );
  const rowOf = (id: string) =>
    query()
      .selectFrom('tickets')
      .select(['number', 'status', 'mergedIntoId', 'createdAt', 'updatedAt'])
      .where('id', '=', id)
      .executeTakeFirstOrThrow();
  const [mergedRow, intoRow] = [await rowOf(againId), await rowOf(intoId)];
  expect(mergedRow).toMatchObject({ status: 'done', mergedIntoId: intoId });
  expect(intoRow).toMatchObject({ status: 'open', mergedIntoId: null });
  const merges = await query()
    .selectFrom('ticketEntries')
    .select(['ticketId', 'at'])
    .where('action', '=', 'merged')
    .where('ticketId', 'in', [againId, intoId])
    .execute();
  expect(merges.map((one) => one.ticketId).sort()).toEqual(
    [againId, intoId].sort(),
  );
  const mergedAt =
    new Date(mergedRow.createdAt as string).getTime() +
    again.mergedInto!.at * 3_600_000;
  for (const one of merges)
    expect(
      Math.abs(new Date(one.at as string).getTime() - mergedAt),
    ).toBeLessThan(60_000);
  expect(new Date(intoRow.updatedAt as string).getTime()).toBeGreaterThan(
    mergedAt,
  );
  // The supervisor finds what they were brought into under their own tickets.
  const following = await send(
    demoLead,
    'GET',
    '/tickets?view=mine&role=participant&includeDone=true&pageSize=100',
  );
  expect(following.status).toBe(200);
  expect(following.body.data.map((t: Body) => t.title).sort()).toEqual(
    addedTo
      .filter((one) => one.added.includes('supervisor'))
      .map((one) => one.ticket.title)
      .sort(),
  );
  // Overdue by days: four, whenever it is imported, since its triage made it high.
  expect((await timersOf('dataMigration')).resolution).toMatchObject({
    state: 'breached',
    remainingMinutes: expect.closeTo(-96 * 60, -1),
  });

  // The customer agent is on trial: each ticket nobody has taken up carries what it prepared after its customer's
  // latest message, a draft waiting for a person or a handover, and what the help center could not answer is a gap.
  expect(
    (await send(lead, 'GET', '/supportSettings/agent')).body.data.values
      .customerAgent,
  ).toBe('suggest');
  const replied = zhCN.tickets.filter((one) => one.customerReply);
  expect(replied.length).toBeGreaterThan(0);
  const { id: supervisorId } = await query()
    .selectFrom('user')
    .select('id')
    .where('name', '=', staffName('supervisor'))
    .where('email', 'like', '%demo.example')
    .executeTakeFirstOrThrow();
  for (const ticket of replied) {
    const reply = ticket.customerReply!;
    const ticketId = groupedId(ticket.key);
    const runs = await query()
      .selectFrom('supportAgentRuns')
      .select(['id', 'status', 'result', 'sourceEntryId', 'trigger'])
      .where('ticketId', '=', ticketId)
      .where('capability', '=', 'reply')
      .execute();
    expect(runs).toHaveLength(1);
    expect(runs[0].status).toBe('succeeded');
    // It answers the customer's latest message; as a ticket from the portal came in, its description.
    if (runs[0].trigger !== 'ticketCreated')
      expect(runs[0].sourceEntryId).toBeTruthy();
    const result = runs[0].result;
    // The reply as recorded, followed by a help center link for each article it cites, in this installation.
    expect(String(result.text).startsWith(reply.text)).toBe(true);
    for (const key of reply.citations)
      expect(result.text).toContain(
        `[${zhCN.articles.find((one) => one.key === key)!.title}](`,
      );
    expect(result).toMatchObject({
      answerable: reply.answerable,
      gap: reply.gap,
      handoff: reply.handoff,
      mode: 'suggest',
    });
    const drafts = await query()
      .selectFrom('supportAgentSuggestions')
      .select('status')
      .where('runId', '=', String(runs[0].id))
      .where('action', '=', 'customerReply')
      .execute();
    expect(drafts.map((one) => one.status)).toEqual(
      reply.handoff ? [] : ['pending'],
    );
    const gaps = await query()
      .selectFrom('supportKnowledgeGaps')
      .select(['question', 'status', 'resolvedById', 'advice', 'adviceRunId'])
      .where('ticketId', '=', ticketId)
      .execute();
    expect(gaps.map(({ question, status }) => ({ question, status }))).toEqual(
      reply.gap && !reply.answerable
        ? [
            {
              question: reply.gap,
              status: reply.resolved ? 'resolved' : 'open',
            },
          ]
        : [],
    );
    // A gap filled long ago was marked by the supervisor, and its owner was told nothing of the handover.
    if (reply.resolved) {
      expect(gaps[0].resolvedById).toBe(supervisorId);
      expect(
        await query()
          .selectFrom('supportNotices')
          .select('id')
          .where('type', '=', 'agentHandoff')
          .where('subjectId', '=', ticketId)
          .execute(),
      ).toEqual([]);
    }
    // Advice the supervisor asked for, its run on their word, its outline with the story's records named.
    if (reply.advice) {
      const advice = JSON.parse(String(gaps[0].advice));
      expect(advice).toMatchObject({
        placement: reply.advice.placement,
        title: reply.advice.title,
        reason: reply.advice.reason,
      });
      expect(JSON.stringify(advice)).not.toContain('{{');
      expect(
        await query()
          .selectFrom('supportAgentRuns')
          .select(['capability', 'status', 'authorizedById'])
          .where('id', '=', String(gaps[0].adviceRunId))
          .executeTakeFirst(),
      ).toEqual({
        capability: 'gapAdvice',
        status: 'succeeded',
        authorizedById: supervisorId,
      });
    } else if (gaps.length) expect(gaps[0].advice).toBeNull();
  }
  // The story's people read what they were told over its weeks: each keeps only the newest few unread.
  const inbox = await query()
    .selectFrom('notificationInAppItems')
    .select(['userId', 'readAt'])
    .execute();
  expect(inbox.length).toBeGreaterThan(0);
  // The story's people: its accounts, and whoever the import made a supervisor. A real supervisor is also told of the
  // demo's pending business approvals, which the approvals plugin assigns by role, and keeps them unread.
  const storyPeople = new Set(
    (
      await query()
        .selectFrom('supportDemoRecords')
        .select('recordId')
        .where('collection', 'in', ['user', 'supervisorRole'])
        .execute()
    ).map((row) => String(row.recordId)),
  );
  const unreadBy = new Map<string, number>();
  for (const item of inbox)
    if (!item.readAt && storyPeople.has(String(item.userId)))
      unreadBy.set(
        String(item.userId),
        (unreadBy.get(String(item.userId)) ?? 0) + 1,
      );
  expect(unreadBy.size).toBeGreaterThan(0);
  expect(Math.max(...unreadBy.values())).toBeLessThanOrEqual(5);
  // The reminders the story's timers were due for went out with the import: the next reminders run sends none of them.
  const reminded = await app.container.resolve(supportInboxToken).remind();
  // Their facts are found again, but each was recorded once, so nothing new goes out.
  expect(reminded.slaBreaches).toBeGreaterThan(0);
  expect(reminded).toMatchObject({ sent: 0 });
  // Earlier evaluations on the Evaluations page: three of each set, the latest two under the versions an evaluation
  // started now would record; three sets had the first under an earlier edit of their skill, below the gate.
  const evalSets = await send(admin, 'GET', '/supportEvalSets');
  expect(evalSets.status).toBe(200);
  const evalRuns = await query()
    .selectFrom('supportEvalRuns')
    .selectAll()
    .orderBy('startedAt')
    .execute();
  expect(evalRuns.length).toBe(evalSets.body.data.length * 3);
  for (const info of evalSets.body.data as Body[]) {
    const runs = evalRuns.filter((run) => run.evalSet === info.evalSet);
    expect(runs.map((run) => run.startedById)).toEqual(
      runs.map(() => supervisorId),
    );
    const improved = ['ticket-triage', 'reply-draft', 'auto-reply'].includes(
      String(info.evalSet),
    );
    for (const run of runs.slice(improved ? 1 : 0)) {
      expect(run).toMatchObject({
        skillVersion: info.skillVersion,
        skillHash: info.skillHash,
        evalSetHash: info.evalSetHash,
        status: 'passed',
        cases: info.cases,
      });
    }
    if (improved) {
      expect(runs[0]).toMatchObject({
        status: 'belowGate',
        evalSetHash: info.evalSetHash,
      });
      expect(runs[0].skillHash).not.toBe(info.skillHash);
    }
    for (const run of runs) {
      const outcomes = JSON.parse(String(run.outcomes)) as Body[];
      expect(outcomes.length).toBe(info.cases);
      const passAll =
        outcomes.filter((one) => one.passed === one.runs).length /
        outcomes.length;
      expect(Number(run.passAll)).toBeCloseTo(passAll);
      expect(run.status).toBe(
        Math.round(passAll * 100) >= 80 ? 'passed' : 'belowGate',
      );
    }
  }
  expect(evalRuns.filter((run) => run.status === 'belowGate').length).toBe(3);
  const gapList = await send(lead, 'GET', '/supportKnowledgeGaps');
  expect(gapList.status).toBe(200);
  const gapped = replied.filter((one) => one.customerReply!.gap);
  expect(gapList.body.meta.counts).toMatchObject({
    open: gapped.filter((one) => !one.customerReply!.resolved).length,
    resolved: gapped.filter((one) => one.customerReply!.resolved).length,
  });
  expect(gapped.filter((one) => one.customerReply!.resolved).length).toBe(3);
  expect(gapped.filter((one) => one.customerReply!.advice).length).toBe(2);

  // A foreign customer's words translated into other languages besides the team's, piece by piece.
  const translatedTickets = zhCN.tickets.filter((one) => one.translatedInto);
  expect(translatedTickets.length).toBeGreaterThan(0);
  for (const ticket of translatedTickets) {
    const rows = await query()
      .selectFrom('supportTranslations')
      .select(['sourceKey', 'targetLanguage', 'text'])
      .where('ticketId', '=', groupedId(ticket.key))
      .execute();
    for (const [language, pieces] of Object.entries(ticket.translatedInto!)) {
      const into = rows.filter((row) => row.targetLanguage === language);
      expect(into.find((row) => row.sourceKey === 'title')?.text).toBe(
        pieces.title.text,
      );
      expect(into.find((row) => row.sourceKey === 'ticket')?.text).toBe(
        pieces.opening.text,
      );
      const steps = ticket.steps.filter(
        (step) => step.kind === 'customer' && step.translatedInto?.[language],
      );
      for (const step of steps)
        expect(into.map((row) => row.text)).toContain(
          step.kind === 'customer' && step.translatedInto![language].text,
        );
    }
  }

  // The demo's mailbox and its mail: every way mail waits for a person, is processed or is set aside.
  const mailboxes = await query()
    .selectFrom('supportMailboxes')
    .select(['id', 'address', 'enabled'])
    .execute();
  expect(mailboxes).toEqual([
    expect.objectContaining({ address: zhCN.mailbox.address }),
  ]);
  // Listed as the demo's, and still saved when what makes tickets changes, though no account is behind it.
  const mailboxList = (await send(admin, 'GET', '/supportMailboxes')).body
    .data as {
    id: string;
    demo: boolean;
    [field: string]: unknown;
  }[];
  const demoMailbox = mailboxList.find((m) => m.demo)!;
  expect(demoMailbox.address).toBe(zhCN.mailbox.address);
  // It ignores the sender whose mail the demo shows set aside by its list.
  expect(demoMailbox.ignoredSenders).toEqual(zhCN.mailbox.ignoredSenders);
  const saved = await send(
    admin,
    'PUT',
    `/supportMailboxes/${demoMailbox.id}`,
    {
      serviceUserId: demoMailbox.serviceUserId,
      accountId: demoMailbox.accountId,
      identityId: demoMailbox.identityId,
      displayName: '栖木支持',
      enabled: true,
      serviceId: null,
      priority: 'high',
      tagIds: [],
      acknowledge: true,
      acks: demoMailbox.acks,
    },
  );
  expect(saved.status).toBe(200);
  expect(saved.body.data).toMatchObject({
    displayName: '栖木支持',
    priority: 'high',
  });
  const mails = async () =>
    (
      await query()
        .selectFrom('supportMailMessages')
        .select([
          'id',
          'state',
          'reason',
          'outcome',
          'processedById',
          'ticketId',
          'snapshot',
        ])
        .execute()
    ).map((row) => ({
      ...row,
      from: String(
        (
          (typeof row.snapshot === 'string'
            ? JSON.parse(row.snapshot)
            : row.snapshot) as { message: { from: { address: string } } }
        ).message.from.address,
      ),
    }));
  const imported = await mails();
  const reasons = (state: string) =>
    imported
      .filter((row) => row.state === state)
      .map((row) => row.reason)
      .sort();
  expect(reasons('pending')).toEqual(
    [
      'MAIL_CONTACT_INACTIVE',
      'MAIL_SENDER_UNKNOWN',
      'MAIL_SENDER_UNKNOWN',
      'MAIL_THREAD_CONFLICT',
      'MAIL_THREAD_FORBIDDEN',
      'MAIL_THREAD_NOT_FOUND',
      'MAIL_TICKET_CLOSED',
    ].sort(),
  );
  // Shown to outsiders, no mail waits because its processing failed or its body was never fetched.
  expect(reasons('retry')).toEqual([]);
  expect(reasons('ignored')).toEqual([
    'MAIL_FILTERED',
    'MAIL_FILTERED',
    'MAIL_SENDER_IGNORED',
    'MAIL_SENDER_UNKNOWN',
  ]);
  // Each email ticket came from a mail, one by a colleague's hand, and its contact's replies by mail joined it.
  const processed = imported.filter((row) => row.state === 'processed');
  const mailTickets = zhCN.tickets.filter((t) => t.source === 'email');
  expect(processed.filter((row) => row.outcome === 'created')).toHaveLength(
    mailTickets.length,
  );
  expect(
    processed.filter((row) => row.outcome === 'created' && row.processedById),
  ).toHaveLength(mailTickets.filter((t) => t.claimedBy).length);
  // The timeline says who created each: its customer, or the colleague who made it a ticket.
  for (const row of processed.filter((r) => r.outcome === 'created')) {
    const created = await query()
      .selectFrom('ticketEntries')
      .select(['actorType', 'actorId'])
      .where('ticketId', '=', String(row.ticketId))
      .where('action', '=', 'created')
      .executeTakeFirst();
    expect(created).toMatchObject(
      row.processedById
        ? { actorType: 'person', actorId: row.processedById }
        : { actorType: 'customer' },
    );
  }
  // Their contacts' replies by mail joined them, as they join the web form's tickets, answered by mail too.
  expect(processed.filter((row) => row.outcome === 'added')).toHaveLength(
    zhCN.tickets
      .filter((t) => t.source === 'email' || t.source === 'form')
      .flatMap((t) => t.steps)
      .filter((step) => step.kind === 'customer' && step.viaMail).length,
  );
  // A reply to a closed ticket names it, as processing leaves it.
  expect(
    imported.find((row) => row.reason === 'MAIL_TICKET_CLOSED')?.ticketId,
  ).toBeTruthy();
  // Without a Mail account behind the demo's mailbox, its mail is still claimed and processed again, and what it sends
  // is recorded as accepted rather than sent: an acknowledgement in the customer's language, as a real mailbox picks it
  // while putting the mail together, not in the English it was queued with.
  testApp.application.container
    .resolve(supportMailToken)
    .languageAcknowledgementsWith(() => Promise.resolve('zh-CN'));
  const prospect = imported.find(
    (row) => row.from === 'sunting@qingshan-foods.example',
  )!;
  const claimed = await send(
    admin,
    'POST',
    `/pendingMail/${prospect.id}/claim`,
    {
      companyId: String(
        (
          await query()
            .selectFrom('supportDemoRecords')
            .select('recordId')
            .where('collection', '=', 'companies')
            .executeTakeFirstOrThrow()
        ).recordId,
      ),
      name: '孙婷',
    },
  );
  expect(claimed.status).toBe(200);
  const now = await mails();
  expect(now.find((row) => row.id === prospect.id)?.state).toBe('processed');
  // The acknowledgement goes out in the background, recorded as accepted without being sent.
  const acknowledgements = () =>
    query()
      .selectFrom('supportMailDeliveries')
      .select(['status', 'submissionId', 'text'])
      .where(
        'ticketId',
        'in',
        now
          .filter((row) => row.id === prospect.id)
          .map((row) => String(row.ticketId)),
      )
      .execute();
  await vi.waitFor(async () =>
    expect((await acknowledgements()).map((d) => d.status)).toEqual([
      'accepted',
    ]),
  );
  const acknowledged = await acknowledgements();
  for (const delivery of acknowledged)
    expect(String(delivery.text)).toMatch(/[\u4e00-\u9fff]/u);

  // A real ticket now uses a demo tag: the tag stays when the dataset goes.
  const demoTag = await query()
    .selectFrom('tags')
    .select(['id'])
    .where('name', '=', zhCN.tags[0].name)
    .executeTakeFirstOrThrow();
  await query()
    .insertInto('ticketTags')
    .values({
      id: randomUUID(),
      ticketId: realTicket.body.data.id,
      tagId: String(demoTag.id),
      createdAt: new Date(),
    })
    .execute();

  // API access someone gave a demo company goes with it, and its key stops.
  const demoCompany = await query()
    .selectFrom('supportDemoRecords')
    .select('recordId')
    .where('collection', '=', 'companies')
    .executeTakeFirstOrThrow();
  const access = await send(lead, 'POST', '/supportApiClients', {
    name: 'Demo ERP',
    companyId: String(demoCompany.recordId),
  });
  expect(access.status).toBe(201);
  const apiKey = access.body.data.secret as string;
  const viaKey = () =>
    request('/integration/tickets', { headers: { 'x-api-key': apiKey } });
  expect((await viaKey()).status).toBe(200);
  // Its delivery log goes too, or the foreign key would stop the removal.
  await query()
    .insertInto('supportWebhookDeliveries')
    .values({
      id: randomUUID(),
      clientId: access.body.data.client.id as string,
      event: 'ping',
      ticketId: null,
      payload: { type: 'ping' },
      state: 'delivered',
      attempts: 1,
      createdAt: new Date(),
    })
    .execute();

  // A week summed up while the demo was there, citing one of its tickets, and one citing only the real ticket.
  const demoTicket = await query()
    .selectFrom('tickets')
    .select('id')
    .where('id', '!=', realTicket.body.data.id)
    .executeTakeFirstOrThrow();
  const week = (id: string, ticketIds: string[]) => ({
    id,
    runId: id,
    periodStart: new Date('2026-11-09T00:00:00Z'),
    periodEnd: new Date('2026-11-16T00:00:00Z'),
    tickets: ticketIds.length,
    previousTickets: 0,
    themes: JSON.stringify([{ theme: 'Export', note: '', ticketIds }]),
    spikes: JSON.stringify([]),
    createdAt: new Date(),
  });
  await query()
    .insertInto('supportInsights')
    .values([
      week('demo-week', [String(demoTicket.id), realTicket.body.data.id]),
      week('real-week', [realTicket.body.data.id]),
      // Left by an earlier demo removed before removal took its weeks: it cites nothing still here.
      week('orphan-week', [randomUUID()]),
    ])
    .execute();

  const apiAccounts = (
    await query()
      .selectFrom('supportApiClients')
      .select('serviceUserId')
      .execute()
  ).map((row) => String(row.serviceUserId));
  expect(apiAccounts).toHaveLength(zhCN.apiClients.length + 1);

  await demo.clear({ actorId: lead.user.id });
  // The week citing the demo goes with it, and so does the one citing nothing left; the one citing real tickets stays.
  expect(
    (await query().selectFrom('supportInsights').select('id').execute()).map(
      (row) => row.id,
    ),
  ).toEqual(['real-week']);
  expect(
    await query().selectFrom('supportApiClients').select('id').execute(),
  ).toEqual([]);
  expect(
    await query().selectFrom('supportWebhookDeliveries').select('id').execute(),
  ).toEqual([]);
  expect(
    await query().selectFrom('supportApiRefusals').select('id').execute(),
  ).toEqual([]);
  // Their service accounts go too: every import makes new ones, so they would pile up reset after reset.
  expect(
    await query()
      .selectFrom('user')
      .select('id')
      .where('id', 'in', apiAccounts)
      .execute(),
  ).toEqual([]);
  expect((await viaKey()).status).toBeGreaterThanOrEqual(401);
  const cleared = await demo.status(true);
  expect(cleared.error).toBeNull();
  expect(cleared.status).toBe('none');
  expect(
    (await send(lead, 'GET', '/supportSettings/agent')).body.data.values
      .background,
  ).toBe('');
  expect(cleared.counts.companies).toBe(0);
  // The web form it opened is closed again, and what it brought in is gone.
  expect(
    await query().selectFrom('supportFormRequests').select('id').execute(),
  ).toEqual([]);
  const formAfter = await query()
    .selectFrom('supportSettings')
    .select('values')
    .where('key', '=', 'webForm')
    .executeTakeFirst();
  expect(formAfter?.values).toMatchObject({
    enabled: false,
    mailboxId: null,
  });
  // What the import gave the administrator goes with it, and only that.
  const after = (await administrator()).roleScopes.app;
  expect(after).toContain('root');
  expect(after).not.toContain('support-supervisor');
  expect(
    await query()
      .selectFrom('supportFiles')
      .select('id')
      .where('id', '=', logoId)
      .executeTakeFirst(),
  ).toBeUndefined();

  expect(
    (await query().selectFrom('companies').select('id').execute()).map(
      (r) => r.id,
    ),
  ).toEqual([company.id]);
  expect(
    (await query().selectFrom('contacts').select('id').execute()).map(
      (r) => r.id,
    ),
  ).toEqual([contact.id]);
  expect(
    (await query().selectFrom('tickets').select('id').execute()).map(
      (r) => r.id,
    ),
  ).toEqual([realTicket.body.data.id]);
  expect(await query().selectFrom('tasks').select('id').execute()).toEqual([]);
  // The demo's connections on the issue trackers and on Teams, WeCom and WhatsApp went with it, and the links of its
  // tasks.
  expect(
    await query()
      .selectFrom('connections')
      .select('id')
      .where('platform', 'in', [
        'github',
        'linear',
        'jira',
        'studio',
        'teams',
        'wechat',
        'whatsapp',
      ])
      .execute(),
  ).toEqual([]);
  expect(await query().selectFrom('issueLinks').select('id').execute()).toEqual(
    [],
  );
  for (const table of [
    'messagingChats',
    'supportImChatContacts',
    'messagingThreads',
    'messagingInbound',
    'messagingOutbound',
    'supportImPeople',
  ] as const)
    expect({
      table,
      rows: await query().selectFrom(table).select('id').execute(),
    }).toEqual({ table, rows: [] });
  expect((await send(admin, 'GET', '/supportFeishu')).body.data).toMatchObject({
    configured: false,
    appId: null,
    botName: null,
    demo: false,
    connection: { state: 'off' },
  });
  // The grouping run belongs to no ticket: it goes by its own record, with the group it wrote.
  for (const table of [
    'supportAgentRuns',
    'supportAgentSuggestions',
    'supportAgentGroups',
    'supportEvalRuns',
  ] as const)
    expect({
      table,
      rows: await query().selectFrom(table).select('id').execute(),
    }).toEqual({ table, rows: [] });
  for (const table of [
    'supportMailboxes',
    'supportMailMessages',
    'supportMailThreads',
    'supportMailDeliveries',
  ] as const)
    expect({
      table,
      rows: await query().selectFrom(table).select('id').execute(),
    }).toEqual({ table, rows: [] });
  expect(
    await query().selectFrom('ticketParticipants').select('id').execute(),
  ).toEqual([]);
  expect(
    await query().selectFrom('ticketNextResponses').select('id').execute(),
  ).toEqual([]);
  expect(
    await query().selectFrom('approvalFlowDocuments').select('id').execute(),
  ).toEqual([]);
  expect(
    await query().selectFrom('approvalFlowRuns').select('id').execute(),
  ).toEqual([]);
  // Numbering starts over at 1 where nothing is left, and carries on where a real ticket stays.
  const counters = Object.fromEntries(
    (
      await query()
        .selectFrom('supportCounters')
        .select(['key', 'value'])
        .where('key', 'in', ['ticketNumber', 'taskNumber'])
        .execute()
    ).map((row) => [row.key, Number(row.value)]),
  );
  expect(counters.taskNumber).toBe(0);
  expect(counters.ticketNumber).toBeGreaterThanOrEqual(
    Number(realTicket.body.data.number),
  );
  expect(
    (await query().selectFrom('services').select('name').execute()).map(
      (r) => r.name,
    ),
  ).toEqual(['Real support']);
  expect(
    (await query().selectFrom('tags').select('id').execute()).map((r) => r.id),
  ).toEqual([demoTag.id]);
  expect(
    await query()
      .selectFrom('lifecycleTransitions')
      .select('id')
      .where(
        'recordId',
        'in',
        tickets.map((t) => String(t.id)),
      )
      .execute(),
  ).toEqual([]);
  const demoUsers = await query()
    .selectFrom('user')
    .select(['id', 'disabledAt'])
    .where('email', 'like', '%demo.example')
    .execute();
  expect(demoUsers).toHaveLength(present.accounts.length);
  expect(demoUsers.every((u) => u.disabledAt)).toBe(true);
  expect(
    await query()
      .selectFrom('supportNotices')
      .select('id')
      .where(
        'userId',
        'in',
        demoUsers.map((u) => String(u.id)),
      )
      .execute(),
  ).toEqual([]);
  // The people who ran it are untouched.
  const active = await query()
    .selectFrom('user')
    .select('id')
    .where('id', 'in', [lead.user.id, agent.user.id, admin.user.id])
    .where('disabledAt', 'is', null)
    .execute();
  expect(active).toHaveLength(3);
});

test('reimport enables the same demo accounts after removal', async ({
  app,
  testApp,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const lead = await person(
    testApp,
    admin,
    `reimport${randomUUID().slice(0, 8)}`,
    ['support-supervisor'],
  );
  const demo = app.container.resolve(supportDemoToken);
  const query = () =>
    app.container.resolve(databaseManagerToken).connection().query;
  story.accountsOnly = true;
  try {
    await demo.generate({ actorId: lead.user.id, language: 'zh-CN' });
    await demo.idle();
  } finally {
    story.accountsOnly = false;
  }
  const initial = await demo.status(true);
  expect(initial.error).toBeNull();
  expect(initial.status).toBe('present');
  const channelAccounts = () =>
    Promise.all(
      Object.values(SUPPORT_CHANNEL_CONNECTIONS).map(
        async (table) =>
          (
            await query()
              .selectFrom(table)
              .select('serviceUserId')
              .executeTakeFirstOrThrow()
          ).serviceUserId,
      ),
    );
  const originalAccounts = await channelAccounts();
  expect(originalAccounts).toEqual(Array(6).fill(expect.any(String)));
  expect(new Set(originalAccounts).size).toBe(6);
  // The articles, in each space, as the dataset has them.
  const docs = app.container.resolve(knowledgeToken).docs;
  const articlesIn = async (space: typeof HELP_SPACE | typeof INTERNAL_SPACE) =>
    (
      await docs.tree({ userId: lead.user.id }, space, { archived: true })
    ).spaces
      .flatMap((entry) => entry.docs)
      .filter((doc) =>
        zhCN.articles.some(
          (article) =>
            article.title === doc.title && article.space === space.scope,
        ),
      );
  const help = await articlesIn(HELP_SPACE);
  const internal = await articlesIn(INTERNAL_SPACE);
  expect(help).toHaveLength(
    zhCN.articles.filter((article) => article.space === 'help').length,
  );
  expect(internal).toHaveLength(
    zhCN.articles.filter((article) => article.space === 'internal').length,
  );
  expect([...help, ...internal].every((doc) => !doc.archivedAt)).toBe(true);
  // Only the help space reaches a customer: an internal article is not among what the help center reads.
  const fromHelpCenter = await docs.searchMany(
    { userId: 'help-center' },
    [HELP_SPACE, INTERNAL_SPACE],
    zhCN.articles.find((article) => article.space === 'internal')!.title,
  );
  expect(fromHelpCenter.every((hit) => hit.scope === 'help')).toBe(true);
  // The how-tos are answered from the help space: the dataset brings no document source.
  expect(zhCN.sources).toEqual([]);
  const docsSources = () =>
    query()
      .selectFrom('supportKnowledgeSources')
      .select(['id', 'title', 'authorId'])
      .execute();
  expect(await docsSources()).toEqual([]);
  await demo.clear({ actorId: lead.user.id });
  await demo.idle();
  expect(await docsSources()).toEqual([]);
  // The plugin deletes no article: removal archives them.
  expect(
    [...(await articlesIn(HELP_SPACE)), ...(await articlesIn(INTERNAL_SPACE))]
      .map((doc) => Boolean(doc.archivedAt))
      .every(Boolean),
  ).toBe(true);
  const demoUsers = await query()
    .selectFrom('user')
    .select(['id', 'disabledAt'])
    .where('email', 'like', '%demo.example')
    .execute();
  expect(demoUsers).toHaveLength(initial.accounts.length);
  expect(demoUsers.every((u) => u.disabledAt)).toBe(true);
  // One of the installation's own stays through another import and its removal.
  const kept = randomUUID();
  await query()
    .insertInto('supportKnowledgeSources')
    .values({
      id: kept,
      title: 'Our docs',
      url: 'https://docs.example/',
      kind: 'sitemap',
      pathPrefix: null,
      frequency: 'weekly',
      enabled: false,
      authorId: lead.user.id,
      status: 'idle',
      pageCount: 0,
      failedCount: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    .execute();
  // With the agents working (on, with a model), a look that joins a group queues its description to be written again:
  // the import finishes that run with what the story recorded, asking no model.
  const modelService = await app.container
    .resolve(agentsToken)
    .models.services.create({
      title: 'Demo test',
      provider: 'openai-compatible',
      baseUrl: 'http://127.0.0.1:9/v1',
      apiKey: 'test-key',
      models: [{ value: 'demo-chat', kind: 'chat' }],
    });
  const agentRow = await query()
    .selectFrom('supportSettings')
    .select('values')
    .where('key', '=', 'agent')
    .executeTakeFirstOrThrow();
  await query()
    .updateTable('supportSettings')
    .set({
      values: JSON.stringify({
        ...(agentRow.values as object),
        enabled: true,
        model: { modelService: modelService.name, model: 'demo-chat' },
      }),
    })
    .where('key', '=', 'agent')
    .execute();
  // Importing again enables the same accounts.
  await demo.generate({ actorId: lead.user.id, language: 'zh-CN' });
  await demo.idle();
  const joining = zhCN.groupings!.at(-1)!;
  const briefRuns = await query()
    .selectFrom('supportAgentRuns')
    .select(['status', 'sourceEntryId', 'result'])
    .where('capability', '=', 'groupBrief')
    .execute();
  expect(briefRuns).toHaveLength(1);
  expect(briefRuns[0].status).toBe('succeeded');
  expect(briefRuns[0].result).toMatchObject({
    tickets: joining.tickets.length,
    written: true,
    text: joining.brief!.text,
  });
  expect(
    await query()
      .selectFrom('supportAgentGroups')
      .select(['theme', 'reason'])
      .where('id', '=', String(briefRuns[0].sourceEntryId))
      .executeTakeFirst(),
  ).toEqual({ theme: joining.theme, reason: joining.brief!.text });
  // The customer agent was left on by the first import: the story's messages still ask it for nothing, its replies
  // being recorded.
  expect(
    await query()
      .selectFrom('supportAgentRuns')
      .select('id')
      .where('capability', '=', 'reply')
      .where('status', '!=', 'succeeded')
      .execute(),
  ).toEqual([]);
  const reimported = await demo.status(true);
  expect(reimported.error).toBeNull();
  expect(reimported.status).toBe('present');
  expect(reimported.accounts.map((a: Body) => a.userId).sort()).toEqual(
    demoUsers.map((u) => String(u.id)).sort(),
  );
  expect(await channelAccounts()).toEqual(originalAccounts);
  // Removal left the demo's Feishu connection disconnected: the next import connects it again, as the same account.
  expect((await send(admin, 'GET', '/supportFeishu')).body.data).toMatchObject({
    configured: true,
    demo: true,
    connection: { state: 'connected' },
  });
  expect(
    await testApp.application.container
      .resolve(databaseManagerToken)
      .connection()
      .query.selectFrom('user')
      .select('id')
      .where('name', '=', 'Feishu')
      .execute(),
  ).toHaveLength(1);
  // The same articles come back out of the archive, not a second set.
  const back = [
    ...(await articlesIn(HELP_SPACE)),
    ...(await articlesIn(INTERNAL_SPACE)),
  ];
  expect(back.map((doc) => doc.id).sort()).toEqual(
    [...help, ...internal].map((doc) => doc.id).sort(),
  );
  expect(back.every((doc) => !doc.archivedAt)).toBe(true);
  expect((await docsSources()).map((row) => row.id)).toEqual([kept]);
  await demo.clear({ actorId: lead.user.id });
  await demo.idle();
  expect((await docsSources()).map((row) => row.id)).toEqual([kept]);
  // The description's run is of no one ticket, and goes with the dataset all the same.
  expect(
    await query()
      .selectFrom('supportAgentRuns')
      .select('id')
      .where('capability', '=', 'groupBrief')
      .execute(),
  ).toEqual([]);
  expect((await demo.status(true)).status).toBe('none');
});
