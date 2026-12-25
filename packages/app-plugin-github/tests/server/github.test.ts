import { createHash, createHmac } from 'node:crypto';

import type {
  ConnectionsService,
  OpenConnection,
} from '@nocobase/app-plugin-connections/server';
import {
  IssueGoneError,
  type IssueReceived,
  type IssueTrackingService,
} from '@nocobase/app-plugin-issue-tracking/server';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { GithubApiError } from '../../server/gateway.js';
import {
  DefaultGithubService,
  GITHUB_CAPABILITY_OFF,
} from '../../server/services/github.js';
import { FakeGithub, GOOD_TOKEN } from '../helpers/fake-github.js';

const github = new FakeGithub();
beforeAll(() => github.start());
afterAll(() => github.stop());

const connection = (secrets: Record<string, string>): OpenConnection => ({
  id: 'c1',
  platform: 'github',
  name: 'GitHub',
  enabled: true,
  settings: {},
  identity: null,
  state: 'ok',
  lastError: null,
  checkedAt: null,
  failures: 0,
  pausedUntil: null,
  capabilities: ['issues', 'pullRequests', 'code'],
  capabilityChecks: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  secrets,
});

function service(open?: OpenConnection) {
  const received: {
    connectionId: string;
    changes: readonly IssueReceived[];
  }[] = [];
  const deliveries: string[] = [];
  const github$ = new DefaultGithubService({
    connections: () =>
      ({
        open: (id: string) =>
          Promise.resolve(open && open.id === id ? open : undefined),
      }) as unknown as ConnectionsService,
    issueTracking: () =>
      ({
        received: (connectionId: string, changes: readonly IssueReceived[]) => {
          received.push({ connectionId, changes });
          return Promise.resolve();
        },
      }) as unknown as IssueTrackingService,
    apiUrl: github.apiUrl,
    webUrl: github.web,
    logger: { warn: () => undefined },
  });
  github$.use({
    delivery: (id) => {
      deliveries.push(id);
      return Promise.resolve();
    },
  });
  return { github: github$, received, deliveries };
}

const sign = (secret: string, body: string) =>
  `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`;

describe('GitHub as an issue tracker', () => {
  it('reads links, issues, containers and assignees through the token', async () => {
    const { github: subject } = service();
    const tracker = subject.tracker;
    const open = connection({ token: GOOD_TOKEN });
    github.issue('Noco/App', 7, { title: 'Crash', state: 'closed' });
    const ref = tracker.parseRef(`${github.web}/Noco/App/issues/7`);
    expect(ref).toEqual({ repo: 'Noco/App', number: 7 });
    // A dot segment would name another address of the API once it is put in one.
    for (const repo of ['../app', 'noco/..', './app', 'noco/.']) {
      expect(tracker.parseRef(`${repo}#7`)).toBe(null);
      expect(tracker.parseRef(`${github.web}/${repo}/issues/7`)).toBe(null);
    }
    expect(tracker.parseRef('https://elsewhere.test/noco/app/issues/7')).toBe(
      null,
    );
    expect(tracker.keyOf(ref!)).toBe('noco/app#7');
    const issue = await tracker.read(open, ref!);
    expect(issue).toMatchObject({
      key: 'noco/app#7',
      label: 'Noco/App#7',
      kind: 'issue',
      closed: true,
      title: 'Crash',
    });
    await expect(
      tracker.read(open, { repo: 'noco/app', number: 404 }),
    ).rejects.toBeInstanceOf(IssueGoneError);
    await expect(
      tracker.read(connection({ token: 'bad' }), ref!),
    ).rejects.toSatisfy(
      (error) =>
        error instanceof GithubApiError &&
        !(error instanceof IssueGoneError) &&
        error.code === 'GITHUB_UNAUTHORIZED',
    );
    expect(await tracker.containers(open)).toEqual([
      { fullName: 'noco/app', private: true },
    ]);
    expect(await tracker.assignees(open, 'noco/app')).toEqual([
      { id: 'octo-dev', name: 'octo-dev' },
    ]);
    const created = await tracker.create(open, 'noco/app', {
      title: 'New',
      body: 'Words',
      assignee: 'octo-dev',
    });
    expect(created.title).toBe('New');
    expect(github.created.at(-1)).toMatchObject({
      title: 'New',
      assignees: ['octo-dev'],
    });
    expect(await subject.inspect(GOOD_TOKEN)).toEqual({ login: 'noco-bot' });
  });

  it('reads an issue’s comments since a time, leaving bots out', async () => {
    const { github: subject } = service();
    const open = connection({ token: GOOD_TOKEN });
    github.issue('noco/app', 8);
    github.comments.set('noco/app#8', [
      {
        id: 101,
        user: { login: 'octo-dev', type: 'User' },
        body: 'Found it.',
        html_url: `${github.web}/noco/app/issues/8#issuecomment-101`,
        created_at: '2026-12-01T10:00:00Z',
        updated_at: '2026-12-01T10:00:00Z',
      },
      {
        id: 102,
        user: { login: 'ci[bot]', type: 'Bot' },
        body: 'Checks passed.',
        created_at: '2026-12-01T11:00:00Z',
        updated_at: '2026-12-01T11:00:00Z',
      },
    ]);
    const ref = { repo: 'noco/app', number: 8 };
    expect(await subject.tracker.comments!(open, ref, null)).toEqual([
      {
        id: '101',
        author: 'octo-dev',
        body: 'Found it.',
        url: `${github.web}/noco/app/issues/8#issuecomment-101`,
        createdAt: new Date('2026-12-01T10:00:00Z'),
        updatedAt: new Date('2026-12-01T10:00:00Z'),
      },
    ]);
    await subject.tracker.comments!(
      open,
      ref,
      new Date('2026-12-01T10:30:00Z'),
    );
    expect(github.commentQueries).toEqual([
      'per_page=100',
      'per_page=100&since=2026-12-01T10%3A30%3A00.000Z',
    ]);
    await expect(
      subject.tracker.comments!(open, { repo: 'noco/app', number: 404 }, null),
    ).resolves.toEqual([]);
  });

  it('tests a connection and gives its read client only while connected', async () => {
    const open = connection({ token: GOOD_TOKEN });
    const { github: subject } = service(open);
    await expect(subject.platform().test(open)).resolves.toEqual({
      identity: {
        login: 'noco-bot',
        // Every repository it reaches, one without issues too.
        repositories: [
          { fullName: 'noco/app', private: true },
          { fullName: 'noco/wiki', private: false },
        ],
      },
    });
    await expect(subject.client('c1')).resolves.toBeDefined();
    await expect(subject.client('other')).rejects.toMatchObject({
      code: 'GITHUB_NOT_CONNECTED',
    });
  });

  it('verifies deliveries with the webhook secret and hands issue changes on', async () => {
    const open = connection({ token: GOOD_TOKEN, webhookSecret: 'shh' });
    const { github: subject, received, deliveries } = service(open);
    const webhook = subject.platform().webhook!;
    const issue = github.issue('noco/app', 9, { title: 'Hooked' });
    const body = JSON.stringify({
      action: 'edited',
      repository: { full_name: 'noco/app' },
      issue,
    });
    const headers = {
      'x-github-event': 'issues',
      'x-github-delivery': 'd-1',
      'x-hub-signature-256': sign('shh', body),
    };
    // Deliveries are told apart by the signed body, not the unsigned delivery header.
    const digest = `sha256:${createHash('sha256').update(body).digest('hex')}`;
    await expect(
      webhook.verify({ headers, body, url: '/' }, open),
    ).resolves.toEqual({ externalId: digest });
    expect(deliveries).toEqual(['c1']);
    await expect(
      webhook.verify(
        {
          headers: { ...headers, 'x-github-delivery': 'd-replayed' },
          body,
          url: '/',
        },
        open,
      ),
    ).resolves.toEqual({ externalId: digest });
    await expect(
      webhook.verify(
        {
          headers: { ...headers, 'x-hub-signature-256': sign('other', body) },
          body,
          url: '/',
        },
        open,
      ),
    ).rejects.toThrow(/GITHUB_SIGNATURE_REFUSED/u);
    // Anything but issues and pull requests is answered and not kept.
    const ping = '{"zen":"Keep it simple."}';
    await expect(
      webhook.verify(
        {
          headers: {
            'x-github-event': 'ping',
            'x-hub-signature-256': sign('shh', ping),
          },
          body: ping,
          url: '/',
        },
        open,
      ),
    ).resolves.toEqual({ skip: true });
    await webhook.handle(
      {
        id: 'e1',
        connectionId: 'c1',
        externalId: 'd-1',
        headers,
        body,
        attempts: 1,
        receivedAt: new Date(),
      },
      open,
    );
    expect(received[0]?.changes[0]).toMatchObject({
      key: 'noco/app#9',
      issue: { title: 'Hooked' },
    });
    const deleted = JSON.stringify({
      action: 'deleted',
      repository: { full_name: 'noco/app' },
      issue,
    });
    await webhook.handle(
      {
        id: 'e2',
        connectionId: 'c1',
        externalId: 'd-2',
        headers: { 'x-github-event': 'issues' },
        body: deleted,
        attempts: 1,
        receivedAt: new Date(),
      },
      open,
    );
    expect(received[1]?.changes[0]).toEqual({
      key: 'noco/app#9',
      deleted: true,
      code: 'GITHUB_NOT_FOUND',
    });
    // A comment comes with the issue it is on; a deleted one by its id.
    const comment = {
      id: 7,
      user: { login: 'octo-dev', type: 'User' },
      body: 'Looking.',
      html_url: `${github.web}/noco/app/issues/9#issuecomment-7`,
      created_at: '2026-12-01T10:00:00Z',
      updated_at: '2026-12-01T10:00:00Z',
    };
    const commented = (action: string) =>
      webhook.handle(
        {
          id: `e-${action}`,
          connectionId: 'c1',
          externalId: `d-${action}`,
          headers: { 'x-github-event': 'issue_comment' },
          body: JSON.stringify({
            action,
            repository: { full_name: 'noco/app' },
            issue,
            comment,
          }),
          attempts: 1,
          receivedAt: new Date(),
        },
        open,
      );
    await commented('created');
    expect(received[2]?.changes[0]).toMatchObject({
      key: 'noco/app#9',
      issue: { title: 'Hooked' },
      comments: [{ id: '7', author: 'octo-dev', body: 'Looking.' }],
    });
    await commented('deleted');
    expect(received[3]?.changes[0]).toMatchObject({
      key: 'noco/app#9',
      deletedComments: ['7'],
    });
    // A comment's deletion sent under the unsigned header of an issue's is refused, not read as the issue deleted.
    const commentDeleted = JSON.stringify({
      action: 'deleted',
      repository: { full_name: 'noco/app' },
      issue,
      comment,
    });
    await expect(
      webhook.verify(
        {
          headers: {
            'x-github-event': 'issues',
            'x-hub-signature-256': sign('shh', commentDeleted),
          },
          body: commentDeleted,
          url: '/',
        },
        open,
      ),
    ).rejects.toThrow(/GITHUB_EVENT_MISMATCH/u);
    // An issue's body under a comment's header, too; and a stored one never becomes a change.
    await expect(
      webhook.verify(
        {
          headers: {
            'x-github-event': 'issue_comment',
            'x-hub-signature-256': sign('shh', deleted),
          },
          body: deleted,
          url: '/',
        },
        open,
      ),
    ).rejects.toThrow(/GITHUB_EVENT_MISMATCH/u);
    const before = received.length;
    await webhook.handle(
      {
        id: 'e-mismatch',
        connectionId: 'c1',
        externalId: 'd-mismatch',
        headers: { 'x-github-event': 'issues' },
        body: commentDeleted,
        attempts: 1,
        receivedAt: new Date(),
      },
      open,
    );
    expect(received).toHaveLength(before);
  });

  it('checks what each switched-on capability needs on a private repository the token reaches', async () => {
    const open = connection({ token: GOOD_TOKEN });
    const { github: subject } = service(open);
    const platform = subject.platform();
    expect(platform.capabilities).toEqual([
      { id: 'issues' },
      { id: 'pullRequests' },
      { id: 'code' },
    ]);
    const identity = (await platform.test(open)).identity;
    github.refused.add('pulls');
    try {
      await expect(
        platform.checkCapabilities!({ ...open, identity }, [
          'issues',
          'pullRequests',
          'code',
        ]),
      ).resolves.toEqual({
        issues: { state: 'ok' },
        pullRequests: { state: 'missing', missing: ['Pull requests'] },
        code: { state: 'ok' },
      });
    } finally {
      github.refused.clear();
    }
    // Only public repositories, which answer any token: nothing can be told.
    await expect(
      platform.checkCapabilities!(
        {
          ...open,
          identity: {
            repositories: [{ fullName: 'noco/wiki', private: false }],
          },
        },
        ['code'],
      ),
    ).resolves.toEqual({ code: { state: 'unverified' } });
  });

  it('does nothing a switched-off capability is for', async () => {
    const open = {
      ...connection({ token: GOOD_TOKEN, webhookSecret: 'shh' }),
      capabilities: ['pullRequests'],
    };
    const { github: subject } = service(open);
    // No repository to open an issue in, and no new issue.
    expect(await subject.tracker.containers(open)).toEqual([]);
    await expect(
      subject.tracker.create(open, 'noco/app', { title: 'New', body: '' }),
    ).rejects.toMatchObject({ code: GITHUB_CAPABILITY_OFF });
    // An issue delivery is answered and dropped; a pull request's is kept.
    const webhook = subject.platform().webhook!;
    const deliver = (event: string) => {
      const body = JSON.stringify({
        action: 'edited',
        [event === 'issues' ? 'issue' : 'pull_request']: {},
      });
      return webhook.verify(
        {
          headers: {
            'x-github-event': event,
            'x-github-delivery': `d-${event}`,
            'x-hub-signature-256': sign('shh', body),
          },
          body,
          url: '/',
        },
        open,
      );
    };
    await expect(deliver('issues')).resolves.toEqual({ skip: true });
    await expect(deliver('pull_request')).resolves.toEqual({
      externalId: expect.stringMatching(/^sha256:[0-9a-f]{64}$/u),
    });
    // A comment goes with what it is on: an issue's is dropped, a pull request's kept.
    const comment = (pull: boolean) => {
      const body = JSON.stringify({
        action: 'created',
        issue: pull ? { pull_request: {} } : {},
        comment: { id: 1 },
      });
      return webhook.verify(
        {
          headers: {
            'x-github-event': 'issue_comment',
            'x-github-delivery': `d-comment-${pull}`,
            'x-hub-signature-256': sign('shh', body),
          },
          body,
          url: '/',
        },
        open,
      );
    };
    await expect(comment(false)).resolves.toEqual({ skip: true });
    await expect(comment(true)).resolves.toEqual({
      externalId: expect.stringMatching(/^sha256:[0-9a-f]{64}$/u),
    });
    // The read client refuses code without asking GitHub, and still reads issues and pull requests.
    const client = await subject.client('c1');
    await expect(
      client.file('noco/app', 'README.md', null),
    ).rejects.toMatchObject({
      code: GITHUB_CAPABILITY_OFF,
    });
    await expect(client.readsContents('noco/app')).rejects.toMatchObject({
      code: GITHUB_CAPABILITY_OFF,
    });
    await expect(client.viewer()).resolves.toEqual({ login: 'noco-bot' });
  });
});
