import { fileURLToPath } from 'node:url';

import type {
  ConnectionRecord,
  ConnectionRunOutcome,
  ConnectionRunResult,
  ConnectionsService,
  OpenConnection,
} from '@nocobase/app-plugin-connections/server';
import type { DatabaseConnection } from '@nocobase/db';

import { IssueGoneError, IssueTrackerError } from '../../server/errors.js';
import { DefaultIssueTrackingService } from '../../server/services/issue-tracking.js';
import type {
  IssueComment,
  IssueTracker,
  NewIssue,
  TrackedIssue,
} from '../../server/tokens.js';

export const migrations = [
  {
    packageName: '@nocobase/app-plugin-issue-tracking',
    directory: fileURLToPath(
      new URL('../../database/migrations', import.meta.url),
    ),
  },
];

/** Connections kept in memory: enough of the service for the layer, each run recorded. */
export class FakeConnections {
  public readonly records = new Map<string, OpenConnection>();
  public readonly runs: {
    id: string;
    kind: string;
    outcome: ConnectionRunOutcome;
  }[] = [];

  public add(id: string, platform = 'fake', enabled = true): void {
    const now = new Date('2026-12-01T00:00:00Z');
    this.records.set(id, {
      id,
      platform,
      name: id,
      enabled,
      settings: {},
      identity: null,
      state: 'ok',
      lastError: null,
      checkedAt: null,
      failures: 0,
      pausedUntil: null,
      capabilities: [],
      capabilityChecks: null,
      createdAt: now,
      updatedAt: now,
      secrets: { token: `token-${id}` },
    });
  }

  public service(): ConnectionsService {
    return {
      list: (platform?: string) =>
        Promise.resolve(
          [...this.records.values()].filter(
            (record) => !platform || record.platform === platform,
          ) as ConnectionRecord[],
        ),
      get: (id: string) => Promise.resolve(this.records.get(id)),
      open: (id: string) => Promise.resolve(this.records.get(id)),
      run: async (
        id: string,
        kind: string,
        work: (
          connection: OpenConnection,
        ) => Promise<ConnectionRunResult | void>,
      ) => {
        const record = this.records.get(id)!;
        let outcome: ConnectionRunOutcome;
        try {
          await work(record);
          outcome = { state: 'succeeded', runId: String(this.runs.length) };
        } catch (error) {
          outcome = {
            state: 'failed',
            runId: String(this.runs.length),
            error: error instanceof Error ? error.message : String(error),
          };
        }
        this.runs.push({ id, kind, outcome });
        return outcome;
      },
      canSeal: true,
    } as unknown as ConnectionsService;
  }
}

/** A tracker whose issues are a map, keyed `fake-<n>`; `failing` makes every read the connection's trouble. */
export class FakeTracker implements IssueTracker<{ readonly n: number }> {
  public readonly platform: string = 'fake';
  public readonly supportsFiles: boolean = true;
  public readonly issues = new Map<string, TrackedIssue>();
  public readonly reads: string[] = [];
  public readonly created: { container: string; input: NewIssue }[] = [];
  /** Each issue's comments, by key; `commentReads` the `since` each read of them was given. */
  public readonly commentsOf = new Map<string, IssueComment[]>();
  public readonly commentReads: (Date | null)[] = [];
  public failing = false;
  private clock = Date.parse('2026-11-01T00:00:00Z');

  public put(n: number, values: Partial<TrackedIssue> = {}): TrackedIssue {
    const issue: TrackedIssue = {
      key: `fake-${n}`,
      label: `FAKE-${n}`,
      url: `https://fake.test/issues/${n}`,
      kind: 'issue',
      title: `Issue ${n}`,
      body: `Body ${n}`,
      closed: false,
      assignee: null,
      updatedAt: new Date((this.clock += 60_000)),
      ...values,
    };
    this.issues.set(issue.key, issue);
    return issue;
  }

  public parseRef(text: string): { readonly n: number } | null {
    const found = /^FAKE-(\d+)$/iu.exec(text.trim());
    return found ? { n: Number(found[1]) } : null;
  }

  public keyOf(ref: { readonly n: number }): string {
    return `fake-${ref.n}`;
  }

  public refOf(key: string): { readonly n: number } | null {
    return this.parseRef(key);
  }

  public labelOf(_url: string, key: string): string {
    return key.toUpperCase();
  }

  public validContainer(name: string): boolean {
    return /^[A-Z]+$/u.test(name);
  }

  public read(_connection: OpenConnection, ref: { readonly n: number }) {
    this.reads.push(this.keyOf(ref));
    if (this.failing)
      return Promise.reject(new IssueTrackerError('FAKE_RATE_LIMITED', 429));
    const issue = this.issues.get(this.keyOf(ref));
    return issue
      ? Promise.resolve(issue)
      : Promise.reject(new IssueGoneError('FAKE_NOT_FOUND'));
  }

  public comments(
    _connection: OpenConnection,
    ref: { readonly n: number },
    since: Date | null,
  ): Promise<readonly IssueComment[]> {
    this.commentReads.push(since);
    return Promise.resolve(
      (this.commentsOf.get(this.keyOf(ref)) ?? []).filter(
        (comment) => !since || comment.updatedAt >= since,
      ),
    );
  }

  public containers() {
    return Promise.resolve([{ fullName: 'ENG', private: false }]);
  }

  public container(_connection: OpenConnection, name: string) {
    return Promise.resolve({ fullName: name, hasIssues: true });
  }

  public assignees() {
    return Promise.resolve([{ id: 'u1', name: 'Una' }]);
  }

  public create(
    _connection: OpenConnection,
    container: string,
    input: NewIssue,
  ) {
    this.created.push({ container, input });
    return Promise.resolve(
      this.put(100 + this.created.length, {
        title: input.title,
        body: input.body,
      }),
    );
  }
}

export function createService(connection: DatabaseConnection) {
  const connections = new FakeConnections();
  connections.add('c1');
  const tracker = new FakeTracker();
  const warnings: string[] = [];
  const clock = { now: new Date('2026-12-01T00:00:00Z') };
  const service = new DefaultIssueTrackingService({
    connection: () => connection,
    connections: () => connections.service(),
    logger: { warn: (_context, message) => warnings.push(message) },
    now: () => clock.now,
  });
  service.addTracker(tracker);
  return { service, connections, tracker, warnings, clock };
}
