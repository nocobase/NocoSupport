import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { DatabaseConnection, MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

// Support's issue trackers move from their own connection tables into rows of `connections`, and each task following an
// issue into a row of `issueLinks` under the new connection; the credentials wait, still sealed as they were, for the
// provider to reseal them at start. Then the tasks lose their external columns. And back.

const STAGED = process.env.ISSUE_TRACKING_MIGRATION_STAGED;
const plugin = (name: string) =>
  path.resolve(
    import.meta.dirname,
    `../../packages/${name}/database/migrations`,
  );
const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-issue-tracking-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
  {
    packageName: '@nocobase/app-plugin-messaging',
    directory: plugin('app-plugin-messaging'),
  },
  {
    packageName: '@nocobase/app-plugin-connections',
    directory: plugin('app-plugin-connections'),
  },
  {
    packageName: '@nocobase/app-plugin-teams',
    directory: plugin('app-plugin-teams'),
  },
  {
    packageName: '@nocobase/app-plugin-issue-tracking',
    directory: plugin('app-plugin-issue-tracking'),
  },
  ...(STAGED
    ? [{ packageName: 'support-issue-tracking-staged', directory: STAGED }]
    : []),
];

const at = new Date('2026-11-20T08:00:00.000Z');
const json = (value: unknown) =>
  typeof value === 'string' ? (JSON.parse(value) as unknown) : value;

async function task(
  connection: DatabaseConnection,
  id: string,
  number: number,
  external: Record<string, unknown> | null,
): Promise<void> {
  await connection.query
    .insertInto('tasks')
    .values({
      id,
      number,
      title: `Task ${number}`,
      description: `Words ${number}`,
      ownerId: 'owner-1',
      status: external?.done ? 'done' : 'todo',
      statusChangedAt: at,
      lifecycleVersion: 1,
      createdById: 'owner-1',
      createdAt: at,
      updatedAt: at,
      source: external ? 'external' : 'internal',
      externalPlatform: external?.platform ?? null,
      externalKey: external?.key ?? null,
      externalUrl: external?.url ?? null,
      syncStatus: external ? (external.failed ? 'failed' : 'synced') : null,
      syncError: external?.failed ? 'GITHUB_NOT_FOUND' : null,
      syncedAt: external ? at : null,
      externalUpdatedAt: external ? at : null,
      externalAssignee: external?.assignee ?? null,
    })
    .execute();
  // An entry on its timeline, so the table is referred to when the columns are dropped.
  await connection.query
    .insertInto('taskEntries')
    .values({
      id: `entry-${id}`,
      taskId: id,
      at,
      type: 'activity',
      actorType: 'system',
      actorId: null,
      content: null,
      action: 'created',
      changes: null,
    })
    .execute();
}

const legacyApp = (values: Record<string, unknown>) => ({
  token: 'sealed-token',
  login: 'noco-bot',
  defaultRepo: null,
  enabled: true,
  lastWebhookAt: at,
  lastSyncAt: at,
  lastError: null,
  createdAt: at,
  updatedAt: at,
  ...values,
});

describeMigration('202612011000_move_support_github_to_connections', {
  sources,
  before: async ({ connection }) => {
    await connection.query
      .insertInto('supportGithubApps')
      .values(
        legacyApp({
          id: 'github',
          webhookSecret: 'sealed-secret',
          defaultRepo: 'noco/app',
          agentRepos: JSON.stringify([
            { fullName: 'noco/app', contents: true },
          ]),
        }),
      )
      .execute();
    await connection.query
      .insertInto('supportDemoRecords')
      .values({
        id: 'demo-1',
        collection: 'supportGithubApps',
        recordId: 'github',
        createdAt: at,
      })
      .execute();
    await task(connection, 'task-1', 1, {
      platform: 'github',
      key: 'noco/app#12',
      url: 'https://github.com/Noco/App/pull/12',
      assignee: 'octo-dev',
      done: true,
    });
    await task(connection, 'task-2', 2, {
      platform: 'linear',
      key: 'issue-id',
      url: 'https://linear.app/noco/issue/ENG-1',
    });
    await task(connection, 'task-3', 3, null);
  },
  up: async ({ connection }) => {
    const { query } = connection;
    await expect(
      query.selectFrom('supportGithubApps').select('id').execute(),
    ).rejects.toThrow();
    const support = await query
      .selectFrom('supportGithubConnections')
      .selectAll()
      .executeTakeFirstOrThrow();
    expect(support).toMatchObject({
      defaultRepo: 'noco/app',
      legacyToken: 'sealed-token',
      legacyWebhookSecret: 'sealed-secret',
    });
    expect(json(support.agentRepos)).toEqual([
      { fullName: 'noco/app', contents: true },
    ]);
    const id = String(support.id);
    const saved = await query
      .selectFrom('connections')
      .selectAll()
      .executeTakeFirstOrThrow();
    expect(saved).toMatchObject({ id, platform: 'github', secrets: null });
    expect(json(saved.identity)).toEqual({ login: 'noco-bot' });
    const links = await query.selectFrom('issueLinks').selectAll().execute();
    expect(links).toHaveLength(1);
    expect(links[0]).toMatchObject({
      platform: 'github',
      connectionId: id,
      key: 'noco/app#12',
      label: 'Noco/App#12',
      kind: 'pull',
      subjectType: 'task',
      subjectId: 'task-1',
      title: 'Task 1',
      assignee: 'octo-dev',
      syncStatus: 'synced',
    });
    expect(Boolean(links[0]!.closed)).toBe(true);
    await expect(
      query
        .selectFrom('supportDemoRecords')
        .select(['collection', 'recordId'])
        .execute(),
    ).resolves.toEqual([{ collection: 'connections', recordId: id }]);
  },
  down: async ({ connection }) => {
    const { query } = connection;
    await expect(
      query.selectFrom('supportGithubConnections').select('id').execute(),
    ).rejects.toThrow();
    await expect(
      query.selectFrom('connections').select('id').execute(),
    ).resolves.toEqual([]);
    await expect(
      query.selectFrom('issueLinks').select('id').execute(),
    ).resolves.toEqual([]);
    const app = await query
      .selectFrom('supportGithubApps')
      .selectAll()
      .executeTakeFirstOrThrow();
    expect(app).toMatchObject({
      id: 'github',
      token: 'sealed-token',
      webhookSecret: 'sealed-secret',
      login: 'noco-bot',
      defaultRepo: 'noco/app',
    });
    await expect(
      query
        .selectFrom('supportDemoRecords')
        .select(['collection', 'recordId'])
        .execute(),
    ).resolves.toEqual([
      { collection: 'supportGithubApps', recordId: 'github' },
    ]);
  },
});

describeMigration('202612011200_move_support_jira_to_connections', {
  sources,
  before: async ({ connection }) => {
    await connection.query
      .insertInto('supportJiraApps')
      .values(
        legacyApp({
          id: 'jira',
          webhookSecret: 'sealed-secret',
          site: 'https://acme.atlassian.net',
          defaultRepo: 'SUP',
        }),
      )
      .execute();
    await task(connection, 'task-1', 1, {
      platform: 'jira',
      key: '10042',
      url: 'https://acme.atlassian.net/browse/SUP-7',
      failed: true,
    });
  },
  up: async ({ connection }) => {
    const { query } = connection;
    const support = await query
      .selectFrom('supportJiraConnections')
      .selectAll()
      .executeTakeFirstOrThrow();
    expect(support).toMatchObject({
      defaultRepo: 'SUP',
      legacyToken: 'sealed-token',
    });
    const saved = await query
      .selectFrom('connections')
      .selectAll()
      .executeTakeFirstOrThrow();
    expect(json(saved.settings)).toEqual({
      site: 'https://acme.atlassian.net',
      email: '',
    });
    await expect(
      query
        .selectFrom('issueLinks')
        .select(['key', 'label', 'syncStatus', 'connectionId'])
        .execute(),
    ).resolves.toEqual([
      {
        key: '10042',
        label: 'SUP-7',
        syncStatus: 'failed',
        connectionId: String(support.id),
      },
    ]);
  },
  down: async ({ connection }) => {
    const app = await connection.query
      .selectFrom('supportJiraApps')
      .selectAll()
      .executeTakeFirstOrThrow();
    expect(app).toMatchObject({
      id: 'jira',
      token: 'sealed-token',
      site: 'https://acme.atlassian.net',
      defaultRepo: 'SUP',
    });
  },
});

describeMigration('202612011300_move_support_studio_to_connections', {
  sources,
  before: async ({ connection }) => {
    await connection.query
      .insertInto('supportStudioApps')
      .values(
        legacyApp({
          id: 'studio',
          webhookSecret: null,
          server: 'https://studio.example.com/main',
          defaultOwner: 'owner-9',
          defaultRepo: '100000000000001',
        }),
      )
      .execute();
  },
  up: async ({ connection }) => {
    const saved = await connection.query
      .selectFrom('connections')
      .selectAll()
      .executeTakeFirstOrThrow();
    expect(saved.platform).toBe('studio');
    expect(json(saved.settings)).toEqual({
      server: 'https://studio.example.com/main',
      defaultOwner: 'owner-9',
    });
  },
  down: async ({ connection }) => {
    const app = await connection.query
      .selectFrom('supportStudioApps')
      .selectAll()
      .executeTakeFirstOrThrow();
    expect(app).toMatchObject({
      server: 'https://studio.example.com/main',
      defaultOwner: 'owner-9',
      defaultRepo: '100000000000001',
    });
  },
});

describeMigration('202612011400_drop_task_external_columns', {
  sources,
  before: async ({ connection }) => {
    // As the moves before this one left them: the task's columns, and its link.
    await task(connection, 'task-1', 1, {
      platform: 'linear',
      key: 'issue-id',
      url: 'https://linear.app/noco/issue/ENG-1',
      assignee: 'Una',
    });
    await task(connection, 'task-2', 2, null);
    await connection.query
      .insertInto('issueLinks')
      .values({
        id: 'issue-link-1',
        platform: 'linear',
        connectionId: 'connection-1',
        key: 'issue-id',
        label: 'ENG-1',
        url: 'https://linear.app/noco/issue/ENG-1',
        subjectType: 'task',
        subjectId: 'task-1',
        title: 'Task 1',
        body: null,
        closed: false,
        kind: 'issue',
        assignee: 'Una',
        externalUpdatedAt: at,
        syncStatus: 'synced',
        syncError: null,
        syncedAt: at,
        createdAt: at,
        updatedAt: at,
      })
      .execute();
  },
  up: async ({ connection }) => {
    const { query } = connection;
    await expect(
      query.selectFrom('tasks').select('externalPlatform').execute(),
    ).rejects.toThrow();
    await expect(
      query
        .selectFrom('tasks')
        .select(['id', 'source'])
        .orderBy('id')
        .execute(),
    ).resolves.toEqual([
      { id: 'task-1', source: 'external' },
      { id: 'task-2', source: 'internal' },
    ]);
    await expect(
      query.selectFrom('taskEntries').select('taskId').execute(),
    ).resolves.toHaveLength(2);
    await expect(
      query
        .selectFrom('issueLinks')
        .select(['subjectId', 'label', 'assignee'])
        .execute(),
    ).resolves.toEqual([
      { subjectId: 'task-1', label: 'ENG-1', assignee: 'Una' },
    ]);
  },
  down: async ({ connection }) => {
    await expect(
      connection.query
        .selectFrom('tasks')
        .select([
          'id',
          'externalPlatform',
          'externalKey',
          'externalUrl',
          'externalAssignee',
        ])
        .orderBy('id')
        .execute(),
    ).resolves.toEqual([
      {
        id: 'task-1',
        externalPlatform: 'linear',
        externalKey: 'issue-id',
        externalUrl: 'https://linear.app/noco/issue/ENG-1',
        externalAssignee: 'Una',
      },
      {
        id: 'task-2',
        externalPlatform: null,
        externalKey: null,
        externalUrl: null,
        externalAssignee: null,
      },
    ]);
  },
});
