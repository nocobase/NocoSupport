import { createHash, createHmac } from 'node:crypto';

import {
  type OpenConnection,
  outboundPolicy,
} from '@nocobase/app-plugin-connections/server';
import {
  IssueGoneError,
  type IssueReceived,
  type IssueTrackingService,
} from '@nocobase/app-plugin-issue-tracking/server';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { adfToMarkdown, markdownToAdf } from '../../server/adf.js';
import { JiraApiError, parseJiraRef } from '../../server/gateway.js';
import {
  DefaultJiraService,
  JIRA_CAPABILITY_OFF,
  jiraSettingsSchema,
} from '../../server/services/jira.js';
import { EMAIL, FakeJira, TOKEN } from '../helpers/fake-jira.js';

const jira = new FakeJira();
// The fake Jira runs on this machine, over plain HTTP.
beforeAll(() => {
  outboundPolicy.allowPrivateTargets = true;
  return jira.start();
});
afterAll(() => jira.stop());

const connection = (
  secrets: Record<string, string> = { token: TOKEN },
  site = jira.site,
): OpenConnection => ({
  id: 'c1',
  platform: 'jira',
  name: 'Jira',
  enabled: true,
  settings: { site, email: EMAIL },
  identity: null,
  state: 'ok',
  lastError: null,
  checkedAt: null,
  failures: 0,
  pausedUntil: null,
  capabilities: ['issues'],
  capabilityChecks: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  secrets,
});

function service() {
  const received: {
    connectionId: string;
    changes: readonly IssueReceived[];
  }[] = [];
  const deliveries: string[] = [];
  const warnings: string[] = [];
  const subject = new DefaultJiraService({
    issueTracking: () =>
      ({
        received: (connectionId: string, changes: readonly IssueReceived[]) => {
          received.push({ connectionId, changes });
          return Promise.resolve();
        },
      }) as unknown as IssueTrackingService,
    logger: { warn: (_context, message) => warnings.push(message) },
  });
  subject.use({
    delivery: (id) => {
      deliveries.push(id);
      return Promise.resolve();
    },
  });
  return { jira: subject, received, deliveries, warnings };
}

const sign = (secret: string, body: string) =>
  `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`;

describe('Jira links and descriptions', () => {
  it('reads a link or SUP-12, with the site a link names, and writes descriptions both ways', () => {
    expect(parseJiraRef('sup-12')).toEqual({ key: 'SUP-12' });
    expect(parseJiraRef('https://acme.atlassian.net/browse/SUP-12')).toEqual({
      key: 'SUP-12',
      site: 'https://acme.atlassian.net',
    });
    expect(
      parseJiraRef(
        'https://acme.atlassian.net/jira/software/projects/SUP/boards/1?selectedIssue=SUP-7',
      ),
    ).toEqual({ key: 'SUP-7', site: 'https://acme.atlassian.net' });
    expect(parseJiraRef('noco/app#12')).toBe(null);
    expect(adfToMarkdown(markdownToAdf('One\ntwo\n\nThree'))).toBe(
      'One\ntwo\n\nThree',
    );
    expect(
      adfToMarkdown({
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              { type: 'text', text: 'See ' },
              {
                type: 'text',
                text: 'the log',
                marks: [{ type: 'link', attrs: { href: 'https://x.test' } }],
              },
            ],
          },
          {
            type: 'bulletList',
            content: [
              {
                type: 'listItem',
                content: [
                  {
                    type: 'paragraph',
                    content: [{ type: 'text', text: 'a' }],
                  },
                ],
              },
            ],
          },
        ],
      }),
    ).toBe('See [the log](https://x.test)\n\n- a');
  });

  it('keeps the site as its origin and requires the email', () => {
    expect(
      jiraSettingsSchema.parse({
        site: 'acme.atlassian.net/',
        email: 'bot@acme.test',
      }),
    ).toEqual({ site: 'https://acme.atlassian.net', email: 'bot@acme.test' });
    expect(
      jiraSettingsSchema.safeParse({ site: 'acme.atlassian.net' }).success,
    ).toBe(false);
    expect(
      jiraSettingsSchema.safeParse({ site: '', email: 'bot@acme.test' })
        .success,
    ).toBe(false);
  });
});

describe('Jira as an issue tracker', () => {
  it('reads issues by id, refuses another site and says a lost issue is gone', async () => {
    const { tracker } = service().jira;
    const open = connection();
    const made = jira.issue('SUP-12', {
      summary: 'Crash',
      status: { statusCategory: { key: 'done' } },
      assignee: { displayName: 'Ada Lovelace' },
    });
    const issue = await tracker.read(open, { key: 'SUP-12' });
    expect(issue).toMatchObject({
      key: made.id,
      label: 'SUP-12',
      kind: 'issue',
      title: 'Crash',
      body: 'Body SUP-12',
      closed: true,
      assignee: 'Ada Lovelace',
      url: `${jira.site}/browse/SUP-12`,
    });
    // A stored key is the id, which reads the issue again.
    expect(await tracker.read(open, tracker.refOf(made.id)!)).toMatchObject({
      label: 'SUP-12',
    });
    await expect(
      tracker.read(open, { key: 'SUP-12', site: 'https://other.test' }),
    ).rejects.toBeInstanceOf(IssueGoneError);
    await expect(tracker.read(open, { key: 'SUP-999' })).rejects.toMatchObject({
      code: 'JIRA_NOT_FOUND',
      name: 'IssueGoneError',
    });
    await expect(
      tracker.read(connection({ token: 'wrong' }), { key: 'SUP-12' }),
    ).rejects.toSatisfy(
      (error) =>
        error instanceof JiraApiError && error.code === 'JIRA_UNAUTHORIZED',
    );
    expect(tracker.validContainer('SUP')).toBe(true);
    expect(tracker.validContainer('noco/app')).toBe(false);
  });

  it('lists projects and assignable people, not apps or the deactivated', async () => {
    const { tracker } = service().jira;
    const open = connection();
    expect(await tracker.containers(open)).toEqual([
      { fullName: 'SUP', name: 'Support', private: false },
      { fullName: 'OPS', name: 'Operations', private: true },
    ]);
    expect(await tracker.container(open, 'sup')).toEqual({
      fullName: 'SUP',
      hasIssues: true,
    });
    expect(await tracker.assignees(open, 'SUP')).toEqual([
      { id: 'acc-ada', name: 'Ada Lovelace', detail: 'ada@noco.test' },
    ]);
  });

  it('opens an issue, attaches its files and links them from the description', async () => {
    const { jira: subject, warnings } = service();
    const open = connection();
    jira.refusedFiles.add('huge.zip');
    const issue = await subject.tracker.create(open, 'SUP', {
      title: 'With files',
      body: 'See ![shot](attachment://f1) and [huge](attachment://f2)',
      assignee: 'acc-ada',
      files: [
        {
          id: 'f1',
          filename: 'shot.png',
          contentType: 'image/png',
          bytes: new Uint8Array([1, 2, 3]),
        },
        {
          id: 'f2',
          filename: 'huge.zip',
          contentType: 'application/zip',
          bytes: new Uint8Array([4]),
        },
      ],
    });
    const fields = jira.created.at(-1)!;
    expect(fields).toMatchObject({
      project: { key: 'SUP' },
      issuetype: { id: '10001' },
      summary: 'With files',
      assignee: { accountId: 'acc-ada' },
    });
    // The first description names the files; once attached, it links them.
    expect(adfToMarkdown(fields.description)).toBe('See shot and huge');
    expect(jira.attachments).toEqual([{ key: issue.label, name: 'shot.png' }]);
    expect(issue.body).toBe(
      `See [shot](${jira.site}/rest/api/3/attachment/content/1) and huge`,
    );
    expect(adfToMarkdown(jira.find(issue.label)!.fields.description)).toBe(
      issue.body,
    );
    expect(warnings).toEqual(['A file did not go to the new Jira issue.']);
  });

  it('tests a connection by who its credentials are', async () => {
    const { jira: subject } = service();
    await expect(subject.platform().test(connection())).resolves.toEqual({
      identity: { login: EMAIL },
    });
    await expect(subject.platform().test(connection({}))).rejects.toThrow(
      /JIRA_TOKEN_MISSING/u,
    );
    await expect(
      subject.inspect({ site: jira.site, email: EMAIL, token: TOKEN }),
    ).resolves.toEqual({ login: EMAIL });
  });

  it('verifies deliveries with the webhook secret and hands issue events on', async () => {
    const open = connection({ token: TOKEN, webhookSecret: 'shh' });
    const { jira: subject, received, deliveries } = service();
    const webhook = subject.platform().webhook!;
    const body = JSON.stringify({
      webhookEvent: 'jira:issue_updated',
      issue: { id: '10042', key: 'SUP-42' },
    });
    const headers = {
      'x-hub-signature': sign('shh', body),
      'x-atlassian-webhook-identifier': 'w-1',
    };
    // Deliveries are told apart by the signed body, so the same one under another identifier is still the same.
    const digest = `sha256:${createHash('sha256').update(body).digest('hex')}`;
    await expect(
      webhook.verify({ headers, body, url: '/' }, open),
    ).resolves.toEqual({ externalId: digest });
    expect(deliveries).toEqual(['c1']);
    await expect(
      webhook.verify(
        {
          headers: { ...headers, 'x-atlassian-webhook-identifier': 'w-again' },
          body,
          url: '/',
        },
        open,
      ),
    ).resolves.toEqual({ externalId: digest });
    const other = JSON.stringify({
      webhookEvent: 'jira:issue_updated',
      issue: { id: '10043', key: 'SUP-43' },
    });
    await expect(
      webhook.verify(
        {
          headers: { ...headers, 'x-hub-signature': sign('shh', other) },
          body: other,
          url: '/',
        },
        open,
      ),
    ).resolves.not.toEqual({ externalId: digest });
    await expect(
      webhook.verify(
        { headers: { 'x-hub-signature': sign('other', body) }, body, url: '/' },
        open,
      ),
    ).rejects.toThrow(/JIRA_SIGNATURE_REFUSED/u);
    await expect(
      webhook.verify({ headers: {}, body, url: '/' }, open),
    ).rejects.toThrow(/JIRA_SIGNATURE_MISSING/u);
    const comment = JSON.stringify({ webhookEvent: 'comment_created' });
    await expect(
      webhook.verify(
        {
          headers: { 'x-hub-signature': sign('shh', comment) },
          body: comment,
          url: '/',
        },
        open,
      ),
    ).resolves.toEqual({ skip: true });
    const event = (eventBody: string) => ({
      id: 'e',
      connectionId: 'c1',
      externalId: null,
      headers: {},
      body: eventBody,
      attempts: 1,
      receivedAt: new Date(),
    });
    await webhook.handle(event(body), open);
    await webhook.handle(
      event(
        JSON.stringify({
          webhookEvent: 'jira:issue_deleted',
          issue: { id: '10042' },
        }),
      ),
      open,
    );
    expect(received.map((one) => one.changes[0])).toEqual([
      { key: '10042' },
      { key: '10042', deleted: true, code: 'JIRA_NOT_FOUND' },
    ]);
  });

  it('does nothing issues are for while they are switched off', async () => {
    const open = {
      ...connection({ token: TOKEN, webhookSecret: 'shh' }),
      capabilities: [],
    };
    const { jira: subject } = service();
    expect(subject.platform().capabilities).toEqual([{ id: 'issues' }]);
    // No project to open a work item in, and no new work item.
    expect(await subject.tracker.containers(open)).toEqual([]);
    const before = jira.created.length;
    await expect(
      subject.tracker.create(open, 'SUP', { title: 'New', body: '' }),
    ).rejects.toMatchObject({ code: JIRA_CAPABILITY_OFF });
    expect(jira.created).toHaveLength(before);
    // A work item's delivery is answered and dropped.
    const body = JSON.stringify({
      webhookEvent: 'jira:issue_updated',
      issue: { id: '10042', key: 'SUP-42' },
    });
    await expect(
      subject.platform().webhook!.verify(
        {
          headers: {
            'x-hub-signature': sign('shh', body),
            'x-atlassian-webhook-identifier': 'w-2',
          },
          body,
          url: '/',
        },
        open,
      ),
    ).resolves.toEqual({ skip: true });
    // A work item already linked is still read.
    jira.issue('SUP-77', { summary: 'Kept' });
    await expect(
      subject.tracker.read(open, { key: 'SUP-77' }),
    ).resolves.toMatchObject({ title: 'Kept' });
  });
});
