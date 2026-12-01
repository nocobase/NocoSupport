import { createHmac } from 'node:crypto';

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
import { DefaultGithubService } from '../../server/services/github.js';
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

  it('tests a connection and gives its read client only while connected', async () => {
    const open = connection({ token: GOOD_TOKEN });
    const { github: subject } = service(open);
    await expect(subject.platform().test(open)).resolves.toEqual({
      identity: { login: 'noco-bot' },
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
    await expect(
      webhook.verify({ headers, body, url: '/' }, open),
    ).resolves.toEqual({ externalId: 'd-1' });
    expect(deliveries).toEqual(['c1']);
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
  });
});
