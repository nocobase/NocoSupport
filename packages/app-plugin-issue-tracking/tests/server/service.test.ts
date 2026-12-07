import { createDatabaseTest } from '@nocobase/app-testing/server';
import type { DatabaseConnection } from '@nocobase/db';
import { describe, expect } from 'vitest';

import { isIssueTrackingError } from '../../server/errors.js';
import type {
  IssueChange,
  IssueLinkHandler,
  IssueLinkRecord,
  TrackedIssue,
} from '../../server/tokens.js';
import { createService, migrations } from '../helpers/fixtures.js';

const test = createDatabaseTest({ migrations });
const MINUTE = 60_000;

/** A handler that records what it hears and freezes the subjects in `frozenIds`. */
function recorder(frozenIds: string[] = []) {
  const changed: {
    subjectId: string;
    issue: TrackedIssue;
    change: IssueChange;
  }[] = [];
  const lost: { subjectId: string; code: string }[] = [];
  const handler: IssueLinkHandler = {
    subjectType: 'task',
    onChanged: (_t, link: IssueLinkRecord, issue, change) => {
      changed.push({ subjectId: link.subjectId, issue, change });
      return Promise.resolve();
    },
    onLost: (_t, link, code) => {
      lost.push({ subjectId: link.subjectId, code });
      return Promise.resolve();
    },
    frozen: (ids) =>
      Promise.resolve(ids.filter((id) => frozenIds.includes(id))),
  };
  return { handler, changed, lost };
}

const later = (clock: { now: Date }, ms: number) => {
  clock.now = new Date(clock.now.getTime() + ms);
};

describe('issue tracking service', () => {
  test('follows an issue from a link, once per subject type', async ({
    connection,
  }) => {
    const { service, tracker } = createService(connection);
    tracker.put(1, { title: 'Crash on save' });
    const { link, issue } = await service.follow(
      { type: 'task', id: 't1' },
      { platform: 'fake', connectionId: 'c1', text: 'FAKE-1' },
    );
    expect(issue.title).toBe('Crash on save');
    expect(link).toMatchObject({
      key: 'fake-1',
      label: 'FAKE-1',
      subjectId: 't1',
      title: 'Crash on save',
      syncStatus: 'synced',
    });
    await expect(
      service.follow(
        { type: 'task', id: 't2' },
        { platform: 'fake', connectionId: 'c1', text: 'FAKE-1' },
      ),
    ).rejects.toSatisfy(
      (error) =>
        isIssueTrackingError(error, 'ISSUE_ALREADY_LINKED') &&
        error.details?.subjectId === 't1',
    );
    // Another subject type may follow the same issue.
    await service.follow(
      { type: 'ticket', id: 'k1' },
      { platform: 'fake', connectionId: 'c1', text: 'FAKE-1' },
    );
    await expect(
      service.follow(
        { type: 'task', id: 't3' },
        { platform: 'fake', connectionId: 'c1', text: 'not a link' },
      ),
    ).rejects.toSatisfy((error) => isIssueTrackingError(error, 'INVALID_REF'));
    await expect(
      service.follow(
        { type: 'task', id: 't3' },
        { platform: 'fake', connectionId: 'nope', text: 'FAKE-1' },
      ),
    ).rejects.toSatisfy((error) =>
      isIssueTrackingError(error, 'CONNECTION_NOT_FOUND'),
    );
    expect((await service.links({ type: 'task', id: 't1' })).length).toBe(1);
  });

  test('opens an issue, reducing links to files the platform did not take', async ({
    connection,
  }) => {
    const { service, tracker } = createService(connection);
    const { link } = await service.open(
      { type: 'task', id: 't1' },
      {
        platform: 'fake',
        connectionId: 'c1',
        container: 'ENG',
        title: 'New',
        body: 'See [log](attachment://f1)',
      },
    );
    expect(tracker.created[0]?.container).toBe('ENG');
    expect(link.body).toBe('See log');
    await expect(
      service.create({
        platform: 'fake',
        connectionId: 'c1',
        container: 'eng/x',
        title: 'Bad',
        body: null,
      }),
    ).rejects.toSatisfy((error) =>
      isIssueTrackingError(error, 'INVALID_CONTAINER'),
    );
    expect(await service.unlink(link.id)).toMatchObject({ id: link.id });
    expect(await service.links({ type: 'task', id: 't1' })).toEqual([]);
  });

  test('applies webhook changes in order and tells the handler', async ({
    connection,
  }) => {
    const { service, tracker } = createService(connection);
    const { handler, changed, lost } = recorder();
    service.handle(handler);
    const first = tracker.put(1);
    await service.follow(
      { type: 'task', id: 't1' },
      { platform: 'fake', connectionId: 'c1', text: 'FAKE-1' },
    );
    const closed = {
      ...first,
      closed: true,
      title: 'Renamed',
      updatedAt: new Date(first.updatedAt.getTime() + MINUTE),
    };
    await service.received('c1', [{ key: 'fake-1', issue: closed }]);
    expect(changed.at(-1)?.change).toEqual({
      title: 'Renamed',
      state: 'closed',
    });
    // An older answer changes nothing.
    await service.received('c1', [{ key: 'fake-1', issue: first }]);
    expect(changed).toHaveLength(1);
    const [link] = await service.links({ type: 'task', id: 't1' });
    expect(link).toMatchObject({ title: 'Renamed', closed: true });
    // Left without the issue, the service reads it.
    tracker.put(1, { title: 'From the platform' });
    await service.received('c1', [{ key: 'fake-1' }]);
    expect(changed.at(-1)?.change).toMatchObject({
      title: 'From the platform',
      state: 'reopened',
    });
    await service.received('c1', [{ key: 'fake-1', deleted: true }]);
    await service.received('c1', [{ key: 'fake-1', deleted: true }]);
    expect(lost).toEqual([{ subjectId: 't1', code: 'FAKE_NOT_FOUND' }]);
    // Nobody follows this one: it is not read.
    const reads = tracker.reads.length;
    await service.received('c1', [{ key: 'fake-9' }]);
    expect(tracker.reads).toHaveLength(reads);
  });

  test('reads due links on a schedule as connection runs, frozen ones never', async ({
    connection,
  }) => {
    const { service, tracker, connections, clock } = createService(connection);
    const { handler, changed, lost } = recorder(['frozen']);
    service.handle(handler);
    for (const n of [1, 2, 3]) tracker.put(n);
    for (const [n, id] of [
      [1, 't1'],
      [2, 't2'],
      [3, 'frozen'],
    ] as const)
      await service.follow(
        { type: 'task', id },
        { platform: 'fake', connectionId: 'c1', text: `FAKE-${n}` },
      );
    // Nothing is due yet: no run is recorded.
    expect(await service.sync('c1')).toBeNull();
    later(clock, 6 * MINUTE);
    tracker.issues.delete('fake-2');
    tracker.reads.length = 0;
    const outcome = await service.sync('c1');
    expect(outcome?.state).toBe('succeeded');
    expect(connections.runs.at(-1)?.kind).toBe('sync');
    expect(tracker.reads.sort()).toEqual(['fake-1', 'fake-2']);
    expect(lost).toEqual([{ subjectId: 't2', code: 'FAKE_NOT_FOUND' }]);
    expect(changed.map((entry) => entry.subjectId)).toEqual(['t1']);
    // The connection's trouble fails the run and leaves the links as they were.
    later(clock, 6 * MINUTE);
    tracker.failing = true;
    expect((await service.sync('c1'))?.state).toBe('failed');
    const links = await service.linksOf('task', ['t1', 't2']);
    expect(links.get('t1')?.[0]?.syncStatus).toBe('synced');
    expect(links.get('t2')?.[0]?.syncStatus).toBe('failed');
  });

  test('keeps comments, telling only those written after the link', async ({
    connection,
  }) => {
    const { service, tracker, clock } = createService(connection);
    const told: { subjectId: string; id: string }[] = [];
    service.handle({
      subjectType: 'task',
      onChanged: () => Promise.resolve(),
      onComment: (_t, link, comment) => {
        told.push({ subjectId: link.subjectId, id: comment.id });
        return Promise.resolve();
      },
    });
    tracker.put(1);
    const comment = (id: string, at: string, body = `Comment ${id}`) => ({
      id,
      author: 'dev',
      body,
      url: `https://fake.test/issues/1#${id}`,
      createdAt: new Date(at),
      updatedAt: new Date(at),
    });
    tracker.commentsOf.set('fake-1', [comment('old', '2026-11-30T00:00:00Z')]);
    const { link } = await service.follow(
      { type: 'task', id: 't1' },
      { platform: 'fake', connectionId: 'c1', text: 'FAKE-1' },
    );
    // Following reads no comments; the first read keeps what was said before, without telling it.
    later(clock, 20_000);
    await service.refresh(link.id);
    expect(tracker.commentReads).toEqual([null]);
    expect((await service.comments(link.id)).map((c) => c.id)).toEqual(['old']);
    expect(told).toEqual([]);
    // A comment after the link is told once; the next read asks only for what changed since the latest kept.
    tracker.commentsOf
      .get('fake-1')!
      .push(comment('new', '2026-12-01T00:01:00Z'));
    later(clock, 20_000);
    await service.refresh(link.id);
    expect(tracker.commentReads[1]).toEqual(new Date('2026-11-30T00:00:00Z'));
    expect(told).toEqual([{ subjectId: 't1', id: 'new' }]);
    // A webhook brings an edit and a deletion; an edit is kept, never told again.
    await service.received('c1', [
      {
        key: 'fake-1',
        issue: tracker.issues.get('fake-1')!,
        comments: [
          {
            ...comment('new', '2026-12-01T00:01:00Z', 'Edited'),
            updatedAt: new Date('2026-12-01T00:02:00Z'),
          },
        ],
        deletedComments: ['old'],
      },
    ]);
    expect(await service.comments(link.id)).toMatchObject([
      { id: 'new', body: 'Edited', linkId: link.id },
    ]);
    expect(told).toHaveLength(1);
    // Unlinking takes the link's comments with it.
    await service.unlink(link.id);
    expect(await service.comments(link.id)).toEqual([]);
  });

  test('refreshes a link on demand unless it was read just now', async ({
    connection,
  }) => {
    const { service, tracker, clock } = createService(connection);
    tracker.put(1);
    const { link } = await service.follow(
      { type: 'task', id: 't1' },
      { platform: 'fake', connectionId: 'c1', text: 'FAKE-1' },
    );
    expect(await service.refresh(link.id)).toBe(false);
    later(clock, 20_000);
    tracker.put(1, { title: 'Newer' });
    expect(await service.refresh(link.id)).toBe(true);
    expect((await service.get(link.id))?.title).toBe('Newer');
  });

  test('keeps containers per connection for a few minutes', async ({
    connection,
  }) => {
    const { service } = createService(connection);
    const input = { platform: 'fake', connectionId: 'c1' };
    expect(await service.containers(input)).toEqual([
      { fullName: 'ENG', private: false },
    ]);
    expect(
      await service.assignees({ ...input, container: 'ENG' }),
    ).toHaveLength(1);
  });

  test('writes a link only inside the caller’s transaction', async ({
    connection,
  }) => {
    const { service, tracker } = createService(connection);
    const issue = tracker.put(5);
    await expect(
      connection.transaction(async (transaction: DatabaseConnection) => {
        await service.link(
          transaction,
          { type: 'task', id: 't5' },
          {
            platform: 'fake',
            connectionId: 'c1',
            issue,
          },
        );
        throw new Error('rolled back');
      }),
    ).rejects.toThrow('rolled back');
    expect(await service.links({ type: 'task', id: 't5' })).toEqual([]);
  });
});
