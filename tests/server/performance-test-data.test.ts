import { readFile } from 'node:fs/promises';
import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { createAppTest } from '@nocobase/app-testing/server';
import { expect } from 'vitest';
import { seedPerformanceData } from '../../server/test-data/perf/seed.js';
import { createSupportTestServer } from '../helpers/support-test-server.js';

const origin = 'http://127.0.0.1:13998';
const test = createAppTest({
  createServer: createSupportTestServer,
  config: {
    app: { publicOrigin: origin, testData: 'perf' },
    auth: {
      secret: 'test-auth-secret-at-least-32-characters',
      trustedOrigins: [origin, 'http://localhost'],
    },
    users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
  },
});

test('generates a reproducible performance baseline', async ({
  app,
  testApp,
}) => {
  const read = async (name: string) =>
    JSON.parse(
      await readFile(
        app.paths.storage('performance/' + name + '.json'),
        'utf8',
      ),
    );
  const manifest = await read('manifest');
  const { params: p } = await read('params');
  expect(manifest.counts.tickets).toBe(5000);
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
    const base = chat.platform[0].toUpperCase() + chat.platform.slice(1);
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
});
