import { readFile, stat } from 'node:fs/promises';
import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { createAppTest } from '@nocobase/app-testing/server';
import { databaseManagerToken } from '@nocobase/db';
import { expect } from 'vitest';
import { seedPerformanceData } from '../../server/test-data/perf/seed.js';
import { createSupportTestServer } from '../helpers/support-test-server.js';

const origin = 'http://127.0.0.1:13998';
const config = {
  auth: {
    secret: 'test-auth-secret-at-least-32-characters',
    trustedOrigins: [origin, 'http://localhost'],
  },
  users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
};
const test = createAppTest({
  createServer: createSupportTestServer,
  config: { ...config, app: { publicOrigin: origin, testData: 'perf' } },
});

test('generates a reproducible performance baseline', async ({
  app,
  testApp,
}) => {
  type Output = Awaited<ReturnType<typeof seedPerformanceData>>;
  async function read<K extends 'manifest' | 'params'>(
    name: K,
  ): Promise<Output[K]> {
    const file = app.paths.storage(`performance/${name}.json`);
    expect((await stat(file)).mode & 0o777).toBe(0o600);
    return JSON.parse(await readFile(file, 'utf8')) as Output[K];
  }
  const manifest = await read('manifest');
  const parameters = await read('params');
  const { params: p, routeBindings } = parameters;
  expect(manifest.seed).toBe(1367);
  expect(manifest.counts).toMatchObject({
    companies: 250,
    contacts: 1000,
    tickets: 5000,
    ticketEntries: 25000,
    ticketTags: 5000,
    ticketParticipants: 5000,
    tasks: 1250,
    taskEntries: 2500,
    ticketTaskLinks: 1250,
    approvals: 500,
    supportAgentRuns: 500,
    messagingChats: 6,
  });
  const db = app.container.resolve(databaseManagerToken).connection();
  const { entities } = manifest;
  for (const [table, rows] of Object.entries(entities)) {
    expect(rows.length).toBe(manifest.counts[table]);
    const fields = Object.keys(rows[0]).filter(
      (name) => table !== 'apiKeySystemKeys' || name !== 'id',
    );
    const saved = await db.query.selectFrom(table).select(fields).execute();
    expect(saved.length).toBe(rows.length);
    const actual = new Map(saved.map((row) => [row.id ?? row.identityId, row]));
    const mismatches = rows.filter((row) =>
      fields.some((name) => actual.get(row.id)?.[name] !== row[name]),
    );
    expect(mismatches).toEqual([]);
  }
  expect(entities.tickets[0]).toMatchObject({
    id: p.ticketId,
    companyId: p.companyId,
    contactId: p.contactId,
  });
  expect(entities.ticketTaskLinks[0]).toMatchObject({
    ticketId: p.ticketId,
    taskId: p.taskId,
  });
  expect(entities.approvals[0]).toMatchObject({
    id: p.approvalId,
    ticketId: p.ticketId,
  });
  expect(entities.supportKnowledgeGaps[0]).toMatchObject({
    id: p.gapId,
    ticketId: p.ticketId,
    runId: p.runId,
  });
  expect(entities.supportEvalRuns[0]).toMatchObject({
    id: p.runId,
    evalSet: p.evalSet,
  });
  expect(entities.supportMailMessages[0]).toMatchObject({
    id: p.id,
    mailboxId: p.mailboxId,
  });
  expect(entities.channelNotificationRules[0].id).toBe(p.ruleId);
  expect(entities.assignmentRules[0].id).toBe(p.ruleId);
  expect(entities.supportApiClients[0].id).toBe(p.clientId);
  expect(entities.supportKnowledgeSources[0].id).toBe(p.sourceId);
  expect(entities.connections[0]).toMatchObject({
    platform: p.platform,
    id: p.connectionId,
  });
  expect(
    await db.query
      .selectFrom('supportAgentSkills')
      .select('skillId')
      .where('slug', '=', p.evalSet)
      .executeTakeFirst(),
  ).toEqual({ skillId: p.skillId });
  const server = await db.query
    .selectFrom('supportMailServers')
    .select('key')
    .where('id', '=', p.serverId)
    .executeTakeFirstOrThrow();
  expect(
    await db.query
      .selectFrom('mailAccounts')
      .select('providerName')
      .where('id', '=', entities.supportMailboxes[0].accountId)
      .executeTakeFirst(),
  ).toEqual({ providerName: server.key });
  const session = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  for (const path of [
    `/tickets/${p.ticketId}`,
    `/tasks/${p.taskId}`,
    `/approvals/${p.approvalId}`,
    `/tickets/${p.ticketId}/agentRuns/${p.runId}`,
    `/apiKeys/${p.keyId}`,
    `/systemApiKeys/${p.identityId}`,
    `/supportEvalRuns/${p.runId}`,
    `/formRequests/${p.id}`,
    `/pendingMail/${p.id}`,
    `/knowledge/docs/${p.articleId}`,
    `/companyServices/${p.companyServiceId}`,
    `/companies/${p.companyId}`,
    `/contacts/${p.contactId}`,
    `/supportKnowledgeGaps/${p.gapId}`,
    '/connections',
    '/supportMailboxes',
    '/supportMailServers',
    '/channelNotificationRules',
    '/assignmentRules',
    '/knowledgeSources',
    '/supportApiClients',
  ]) {
    const response = await session.fetch(path);
    expect.soft(response.status, path).toBe(200);
  }
  for (const chat of manifest.entities.messagingChats) {
    const platform = String(chat.platform);
    expect(
      Reflect.get(routeBindings, `nocosupport:${platform}GroupsBinding`),
    ).toEqual({ groupId: chat.id });
    const base = platform[0].toUpperCase() + platform.slice(1);
    const response = await session.fetch('/support' + base + '/groups');
    expect.soft(response.status, base).toBe(200);
    expect
      .soft((await response.json()).data, base)
      .toEqual(
        expect.arrayContaining([expect.objectContaining({ id: chat.id })]),
      );
  }
  const again = await seedPerformanceData(app);
  expect(again.reused).toBe(true);
  expect(again.manifest).toEqual(manifest);
  expect(again.params).toEqual(parameters);
  await db.query
    .updateTable('tasks')
    .set({ ownerId: p.userId })
    .where('id', '=', entities.tasks[1].id)
    .execute();
  await expect(seedPerformanceData(app)).rejects.toThrow(
    /other business data .*tasks/,
  );
});

const it = createAppTest({
  createServer: createSupportTestServer,
  config,
});
it('rejects an unrelated business row before any performance writes', async ({
  app,
}) => {
  const db = app.container.resolve(databaseManagerToken).connection();
  const now = new Date();
  await db.query
    .insertInto('tags')
    .values({
      id: 'unrelated',
      name: 'Existing tag',
      createdAt: now,
      updatedAt: now,
    })
    .execute();
  await expect(seedPerformanceData(app)).rejects.toThrow(
    /other business data .*tags/,
  );
  expect(await db.query.selectFrom('user').select('id').execute()).toHaveLength(
    1,
  );
  for (const table of ['companies', 'services', 'tickets', 'supportSettings'])
    expect(
      await db.query.selectFrom(table).selectAll().executeTakeFirst(),
    ).toBeUndefined();
  await expect(
    stat(app.paths.storage('performance/manifest.json')),
  ).rejects.toMatchObject({ code: 'ENOENT' });
});
