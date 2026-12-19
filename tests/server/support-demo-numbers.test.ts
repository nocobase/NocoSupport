import { randomUUID } from 'node:crypto';
import { createAppTest } from '@nocobase/app-testing/server';
import { expect } from 'vitest';
import { createSupportTestServer } from '../helpers/support-test-server.js';
import { supportGithubToken } from '../../server/providers/support-github.js';
import { supportLinearToken } from '../../server/providers/support-linear.js';
import { supportJiraToken } from '../../server/providers/support-jira.js';
import { supportStudioToken } from '../../server/providers/support-studio.js';

const test = createAppTest({
  createServer: createSupportTestServer,
  config: { auth: { secret: randomUUID() } },
});

test('demo issues follow only valid numbers for their own platform and project', async ({
  app,
  connection,
}) => {
  for (const [tracker, prefix, first] of [
    [
      app.container.resolve(supportGithubToken),
      'perchwood-demo/perchwood-erp#',
      4831,
    ],
    [app.container.resolve(supportLinearToken), 'demo-', 141],
    [app.container.resolve(supportJiraToken), 'sup-', 311],
    [app.container.resolve(supportStudioToken), 'nb-', 1381],
  ] as const) {
    expect(await tracker.nextDemoNumber(connection)).toBe(first);
    const now = new Date();
    await connection.query
      .insertInto('issueLinks')
      .values(
        [
          'invalid',
          'Infinity',
          '1e8',
          '9999.1',
          '9999#1',
          '9007199254740991',
          '5000',
          '1',
        ].map((suffix) => ({
          id: randomUUID(),
          platform: tracker.platform,
          connectionId: tracker.connectionId,
          key: prefix + suffix,
          label: suffix,
          url: 'https://example.invalid',
          subjectType: 'task',
          subjectId: randomUUID(),
          title: suffix,
          createdAt: now,
          updatedAt: now,
        })),
      )
      .execute();
    expect(await tracker.nextDemoNumber(connection)).toBe(5001);
  }
});
