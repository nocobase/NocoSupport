import { createHash, createHmac } from 'node:crypto';

import type { OpenConnection } from '@nocobase/app-plugin-connections/server';
import {
  IssueGoneError,
  type IssueReceived,
  type IssueTrackingService,
} from '@nocobase/app-plugin-issue-tracking/server';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { LinearApiError } from '../../server/gateway.js';
import {
  DefaultLinearService,
  LINEAR_CAPABILITY_OFF,
} from '../../server/services/linear.js';
import { FakeLinear, GOOD_KEY } from '../helpers/fake-linear.js';

const linear = new FakeLinear();
beforeAll(() => linear.start());
afterAll(() => linear.stop());

const NOW = Date.parse('2026-12-01T00:00:00Z');

const connection = (secrets: Record<string, string>): OpenConnection => ({
  id: 'c1',
  platform: 'linear',
  name: 'Linear',
  enabled: true,
  settings: {},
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
  const subject = new DefaultLinearService({
    issueTracking: () =>
      ({
        received: (connectionId: string, changes: readonly IssueReceived[]) => {
          received.push({ connectionId, changes });
          return Promise.resolve();
        },
      }) as unknown as IssueTrackingService,
    apiUrl: linear.apiUrl,
    webUrl: linear.web,
    logger: { warn: () => undefined },
    now: () => NOW,
  });
  subject.use({
    delivery: (id) => {
      deliveries.push(id);
      return Promise.resolve();
    },
  });
  return { linear: subject, received, deliveries };
}

const sign = (secret: string, body: string) =>
  createHmac('sha256', secret).update(body).digest('hex');

describe('Linear as an issue tracker', () => {
  it('reads links, issues, teams and members through the key', async () => {
    const { linear: subject } = service();
    const tracker = subject.tracker;
    const open = connection({ token: GOOD_KEY });
    const made = linear.issue('ENG-7', {
      title: 'Crash',
      state: { type: 'completed' },
      assignee: { name: 'Ada Lovelace' },
    });
    const ref = tracker.parseRef(`${linear.web}/noco/issue/ENG-7/crash`);
    expect(ref).toEqual({ id: 'ENG-7' });
    expect(tracker.parseRef('eng-7')).toEqual({ id: 'ENG-7' });
    expect(tracker.parseRef('https://elsewhere.test/noco/issue/ENG-7')).toBe(
      null,
    );
    const issue = await tracker.read(open, ref!);
    expect(issue).toMatchObject({
      key: made.id.toLowerCase(),
      label: 'ENG-7',
      kind: 'issue',
      closed: true,
      title: 'Crash',
      assignee: 'Ada Lovelace',
    });
    // A stored link is read again by its id.
    expect(await tracker.read(open, tracker.refOf(issue.key)!)).toMatchObject({
      label: 'ENG-7',
    });
    expect(tracker.labelOf(issue.url, issue.key)).toBe('ENG-7');
    await expect(tracker.read(open, { id: 'ENG-404' })).rejects.toBeInstanceOf(
      IssueGoneError,
    );
    await expect(
      tracker.read(connection({ token: 'bad' }), ref!),
    ).rejects.toSatisfy(
      (error) =>
        error instanceof LinearApiError &&
        !(error instanceof IssueGoneError) &&
        error.code === 'LINEAR_UNAUTHORIZED',
    );
    expect(tracker.validContainer('ENG')).toBe(true);
    expect(tracker.validContainer('owner/repo')).toBe(false);
    expect(await tracker.containers(open)).toEqual([
      { fullName: 'ENG', name: 'Engineering', private: false },
      { fullName: 'OPS', name: 'Operations', private: true },
    ]);
    expect(await tracker.container(open, 'eng')).toEqual({
      fullName: 'ENG',
      hasIssues: true,
    });
    expect(await tracker.assignees(open, 'ENG')).toEqual([
      { id: 'user-ada', name: 'Ada Lovelace', detail: 'ada@noco.test' },
    ]);
    expect(await subject.inspect(GOOD_KEY)).toEqual({
      login: 'bot@noco.test',
      workspace: 'Noco',
    });
  });

  it('creates an issue with its files in Linear’s storage', async () => {
    const { linear: subject } = service();
    const open = connection({ token: GOOD_KEY });
    const created = await subject.tracker.create(open, 'ENG', {
      title: 'New',
      body: 'See ![shot](attachment://f1) and [log](attachment://f2) and [gone](attachment://f3)',
      assignee: 'user-ada',
      files: [
        {
          id: 'f1',
          filename: 'shot.png',
          contentType: 'image/png',
          bytes: new Uint8Array([1, 2, 3]),
        },
        {
          id: 'f2',
          filename: 'log.txt',
          contentType: 'text/plain',
          bytes: new Uint8Array([4, 5]),
        },
      ],
    });
    expect(linear.uploads.map((upload) => upload.type)).toEqual([
      'image/png',
      'text/plain',
    ]);
    expect(linear.created.at(-1)).toMatchObject({
      teamId: 'team-eng',
      title: 'New',
      assigneeId: 'user-ada',
      description:
        'See ![shot](https://uploads.linear.test/1/shot.png) and [log](https://uploads.linear.test/2/log.txt) and [gone](attachment://f3)',
    });
    expect(created).toMatchObject({ title: 'New', assignee: 'Ada Lovelace' });
  });

  it('tests a connection with its key', async () => {
    const { linear: subject } = service();
    await expect(
      subject.platform().test(connection({ token: GOOD_KEY })),
    ).resolves.toEqual({
      identity: { login: 'bot@noco.test', workspace: 'Noco' },
    });
    await expect(subject.platform().test(connection({}))).rejects.toThrow(
      /LINEAR_TOKEN_MISSING/u,
    );
  });

  it('verifies deliveries with the signing secret and hands issue changes on', async () => {
    const open = connection({ token: GOOD_KEY, webhookSecret: 'shh' });
    const { linear: subject, received, deliveries } = service();
    const webhook = subject.platform().webhook!;
    const body = JSON.stringify({
      type: 'Issue',
      action: 'update',
      data: { id: 'ABC-UUID' },
      webhookTimestamp: NOW - 1000,
    });
    const headers = {
      'linear-delivery': 'd-1',
      'linear-signature': sign('shh', body),
    };
    await expect(
      webhook.verify({ headers, body, url: '/' }, open),
    ).resolves.toEqual({
      externalId: `sha256:${createHash('sha256').update(body).digest('hex')}`,
    });
    // The delivery's id is a header nobody signed: another one on the same body is the same delivery.
    const again = await webhook.verify(
      { headers: { ...headers, 'linear-delivery': 'd-other' }, body, url: '/' },
      open,
    );
    expect(again).toEqual(
      await webhook.verify({ headers, body, url: '/' }, open),
    );
    expect(deliveries).toEqual(['c1']);
    await expect(
      webhook.verify(
        {
          headers: { ...headers, 'linear-signature': sign('other', body) },
          body,
          url: '/',
        },
        open,
      ),
    ).rejects.toThrow(/LINEAR_SIGNATURE_REFUSED/u);
    await expect(
      webhook.verify(
        { headers, body, url: '/' },
        connection({ token: GOOD_KEY }),
      ),
    ).rejects.toThrow(/LINEAR_SIGNATURE_MISSING/u);
    // A delivery sent long ago is refused, as a replay would be.
    const stale = JSON.stringify({
      type: 'Issue',
      data: { id: 'x' },
      webhookTimestamp: NOW - 10 * 60_000,
    });
    await expect(
      webhook.verify(
        {
          headers: { 'linear-signature': sign('shh', stale) },
          body: stale,
          url: '/',
        },
        open,
      ),
    ).rejects.toThrow(/LINEAR_DELIVERY_STALE/u);
    // So is a signed delivery whose age cannot be told: no timestamp, or one that is not a JSON number, even
    // when it would read as the current time.
    for (const webhookTimestamp of [
      undefined,
      'soon',
      null,
      String(NOW),
      [NOW],
      true,
    ]) {
      const undated = JSON.stringify({
        type: 'Issue',
        data: { id: 'x' },
        webhookTimestamp,
      });
      await expect(
        webhook.verify(
          {
            headers: { 'linear-signature': sign('shh', undated) },
            body: undated,
            url: '/',
          },
          open,
        ),
      ).rejects.toThrow(/LINEAR_DELIVERY_STALE/u);
    }
    // Anything but an issue is answered and not kept.
    const comment = JSON.stringify({ type: 'Comment', webhookTimestamp: NOW });
    await expect(
      webhook.verify(
        {
          headers: { 'linear-signature': sign('shh', comment) },
          body: comment,
          url: '/',
        },
        open,
      ),
    ).resolves.toEqual({ skip: true });
    const event = (eventBody: string) => ({
      id: 'e1',
      connectionId: 'c1',
      externalId: 'd-1',
      headers,
      body: eventBody,
      attempts: 1,
      receivedAt: new Date(),
    });
    await webhook.handle(event(body), open);
    expect(received[0]?.changes).toEqual([{ key: 'abc-uuid' }]);
    await webhook.handle(
      event(
        JSON.stringify({
          type: 'Issue',
          action: 'remove',
          data: { id: 'ABC-UUID' },
        }),
      ),
      open,
    );
    expect(received[1]?.changes).toEqual([
      { key: 'abc-uuid', deleted: true, code: 'LINEAR_NOT_FOUND' },
    ]);
  });

  it('does nothing issues are for while they are switched off', async () => {
    const open = {
      ...connection({ token: GOOD_KEY, webhookSecret: 'shh' }),
      capabilities: [],
    };
    const { linear: subject } = service();
    expect(subject.platform().capabilities).toEqual([{ id: 'issues' }]);
    // No team to open an issue in, and no new issue.
    expect(await subject.tracker.containers(open)).toEqual([]);
    const before = linear.created.length;
    await expect(
      subject.tracker.create(open, 'ENG', { title: 'New', body: '' }),
    ).rejects.toMatchObject({ code: LINEAR_CAPABILITY_OFF });
    expect(linear.created).toHaveLength(before);
    // An issue delivery is answered and dropped.
    const body = JSON.stringify({
      type: 'Issue',
      action: 'update',
      data: { id: 'ABC-UUID' },
      webhookTimestamp: NOW,
    });
    await expect(
      subject.platform().webhook!.verify(
        {
          headers: {
            'linear-delivery': 'd-2',
            'linear-signature': sign('shh', body),
          },
          body,
          url: '/',
        },
        open,
      ),
    ).resolves.toEqual({ skip: true });
    // An issue already linked is still read.
    const made = linear.issue('ENG-9', { title: 'Kept' });
    await expect(
      subject.tracker.read(open, { id: made.id }),
    ).resolves.toMatchObject({ title: 'Kept' });
  });
});
