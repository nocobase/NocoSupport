// The demo dataset's state and its runs. An import or a removal is claimed in a short transaction (one row,
// `supportDemoState`, moved on only from the state it was read in), then runs phase by phase, each phase in its own
// transactions, moving the row's progress and heartbeat on as it goes. A run whose heartbeat stopped (the process
// ended) reads as failed, and a failed dataset is removed like a present one.
import { randomUUID } from 'node:crypto';

import type { UserAdministrationService } from '@nocobase/app-plugin-authentication';
import type { Knowledge } from '@nocobase/app-plugin-knowledge/server/tokens';
import type { UserManagementService } from '@nocobase/app-plugin-users/server/tokens';
import type { InAppStore } from '@nocobase/app-plugin-notification-in-app/server';
import { executeIdempotentMutation } from '@nocobase/app-server/router';
import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';
import type { LifecycleParameterStore } from '@nocobase/lifecycle';

import { createClockedLifecycleRuntime } from '../../providers/lifecycles.js';
import { clearDemo } from './clear.js';
import {
  DEMO_LANGUAGES,
  demoContent,
  type DemoContent,
  type DemoLanguage,
} from './content/index.js';
import {
  demoPasswordOf,
  importDemo,
  type DemoAccount,
  type DemoImportContext,
} from './import.js';
import type { DemoEvalSet } from './evals.js';
import { chunks, trackedIds, type DemoCollection } from './records.js';
import {
  demoApprovals,
  type DemoApprovalDocuments,
  type DemoApprovalViewerOf,
} from './approvals.js';

const approvalsOf = (deps: SupportDemoDependencies) => {
  const documents = deps.approvalDocuments?.();
  return documents
    ? demoApprovals(deps.database, documents, deps.approvalViewer)
    : undefined;
};

const STATE_ID = 'demo';
/** A run that has not moved its heartbeat for this long is taken as interrupted. */
const STALE_MS = 10 * 60_000;

export type DemoState =
  'none' | 'importing' | 'present' | 'removing' | 'failed';

/** What the status counts: the business records still there, and the demo accounts. */
export type DemoCountKey = keyof typeof TABLES | 'accounts';

export interface DemoStatus {
  readonly status: DemoState;
  /** The languages the dataset can be imported in. */
  readonly languages: readonly DemoLanguage[];
  readonly language: DemoLanguage | null;
  /** For `failed`: what failed, `import` or `clear`. */
  readonly action: 'import' | 'clear' | null;
  readonly progress: number;
  readonly error: string | null;
  readonly startedAt: string | null;
  readonly importedAt: string | null;
  readonly counts: Readonly<Record<DemoCountKey, number>>;
  /** Each with its password, only for whoever may import and remove the dataset. */
  readonly accounts: readonly (DemoAccount & {
    readonly password: string | null;
  })[];
}

export class DemoRefused extends Error {
  constructor(
    readonly reason: 'DEMO_PRESENT' | 'DEMO_BUSY' | 'DEMO_ABSENT',
    message: string,
  ) {
    super(message);
  }
}

export interface SupportDemoDependencies {
  readonly database: DatabaseManager;
  readonly appName: string;
  /** The application's public base path, for the pages the dataset's notes link to. */
  readonly basePath?: () => string;
  /** The origin customers reach the application at (`app.publicOrigin`), for the help center links a reply carries. */
  readonly publicOrigin?: () => string | undefined;
  readonly parameters: () => LifecycleParameterStore;
  readonly users: () => UserManagementService;
  readonly accounts: () => UserAdministrationService;
  readonly withoutRoles: (
    connection: DatabaseConnection,
    userId: string,
  ) => Promise<void>;
  readonly inApp: () => InAppStore | undefined;
  /** Sends the inbox notifications recorded so far, so the import can read the older ones (`readOlderNotices`). */
  readonly flushInbox?: () => Promise<unknown>;
  /**
   * Sends the reminders due now (SLA warnings and breaches, tasks due, services ending), each once, as the five-minute
   * reminders job does: the story's timers are due the moment it is imported, so they are sent and read down with the
   * rest rather than arriving unread just after.
   */
  readonly remind?: () => Promise<unknown>;
  /** Where the dataset's help and internal articles go. */
  readonly knowledge: () => Knowledge;
  /** The approvals plugin's documents service, which the story's approvals are started through; absent, none are. */
  readonly approvalDocuments?: () => DemoApprovalDocuments | undefined;
  /** Who acts on those approvals, with their authorization resolved. */
  readonly approvalViewer?: DemoApprovalViewerOf;
  /** Starts a document source's sync in the background, for the sources the dataset adds. */
  readonly startSource?: (sourceId: string) => Promise<unknown>;
  /** Support's connection on an issue tracker (`github`, `linear`, `jira`, `studio`), which the demo's tasks follow issues through. */
  readonly issueConnectionId?: (platform: string) => string | null;
  /** The version this installation runs of the summary skill when nobody has edited it, else null. */
  readonly briefSkillVersion?: () => Promise<string | null>;
  /**
   * Every eval set as an evaluation started now would record it, for the earlier evaluations the Evaluations page
   * shows (`evals.ts`); absent, the demo writes none.
   */
  readonly evalSets?: () => Promise<readonly DemoEvalSet[]>;
  /** Makes the demo's GitHub connection when there is none (`SupportGithub.createDemoConnection`). */
  readonly githubConnection?: (
    connection: DatabaseConnection,
  ) => Promise<string | null>;
  /** The same for Linear. */
  readonly linearConnection?: (
    connection: DatabaseConnection,
  ) => Promise<string | null>;
  /** The same for Jira. */
  readonly jiraConnection?: (
    connection: DatabaseConnection,
  ) => Promise<string | null>;
  /** The same for NocoBase Studio. */
  readonly studioConnection?: (
    connection: DatabaseConnection,
  ) => Promise<string | null>;
  /** The service account for the demo's Slack channel. */
  readonly discordAccount?: () => Promise<string | null>;
  readonly discordConnection?: (
    connection: DatabaseConnection,
    input: { readonly serviceUserId: string; readonly botName: string },
  ) => Promise<string | null>;
  readonly slackAccount?: () => Promise<string | null>;
  readonly slackConnection?: (
    connection: DatabaseConnection,
    input: {
      readonly serviceUserId: string;
      readonly botName: string;
      readonly teamName: string;
    },
  ) => Promise<string | null>;
  /** The demo's Teams, WeCom and WhatsApp connections, each made only where there is none (`DemoChatConnection`). */
  readonly chatConnections?: DemoImportContext['chatConnections'];
  readonly feishuAccount?: () => Promise<string | null>;
  readonly feishuConnection?: (
    connection: DatabaseConnection,
    input: { readonly serviceUserId: string; readonly botName: string },
  ) => Promise<string | null>;
  /** Issues a demo API access's key and answers its id (`DemoImportContext.apiKey`). */
  readonly apiKey?: (input: {
    readonly serviceUserId: string;
    readonly name: string;
    readonly actorId: string;
  }) => Promise<string | null>;
  /** Seals a new webhook signing secret for a demo API access, or nothing without master keys. */
  readonly sealWebhookSecret?: (clientId: string) => string | null;
  /** Opens the channels' connections again after an import or a removal, which may have made or removed one. */
  readonly reconnect?: () => Promise<void>;
  readonly warn: (message: string, details: Record<string, unknown>) => void;
}

type Row = Record<string, unknown>;

const str = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : typeof value === 'number'
      ? String(value)
      : '';
const iso = (value: unknown): string | null => {
  if (value === null || value === undefined || value === '') return null;
  const date = value instanceof Date ? value : new Date(str(value));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

function parseAccounts(value: unknown): DemoAccount[] {
  let current = value;
  while (typeof current === 'string') {
    try {
      current = JSON.parse(current) as unknown;
    } catch {
      return [];
    }
  }
  return Array.isArray(current) ? (current as DemoAccount[]) : [];
}

const isLanguage = (value: unknown): value is DemoLanguage =>
  (DEMO_LANGUAGES as readonly unknown[]).includes(value);

/** Each count the status reports: what the import tracked of it, and the table it is in. */
const TABLES = {
  services: ['services', 'services'],
  tags: ['tags', 'tags'],
  companies: ['companies', 'companies'],
  contacts: ['contacts', 'contacts'],
  companyServices: ['companyServices', 'companyServices'],
  tickets: ['tickets', 'tickets'],
  tasks: ['tasks', 'tasks'],
  // The approvals plugin's documents (`approvals.ts`).
  approvals: ['approvalDocuments', 'approvalFlowDocuments'],
} as const satisfies Record<string, readonly [DemoCollection, string]>;

/** How long the import waits for its notifications to reach the inboxes, and how often it looks. */
const INBOX_WAIT_MS = 30_000;
const INBOX_POLL_MS = 250;
/** How many of the import's notifications each person keeps unread. */
const UNREAD_KEPT = 5;

export class SupportDemo {
  /** The run this process is doing, if any: its heartbeat is live even between writes. */
  private running: Promise<void> | undefined;

  constructor(private readonly deps: SupportDemoDependencies) {}

  /** Resolves once this process's run, if any, is over. For tests and shutdown. */
  async idle(): Promise<void> {
    await this.running?.catch(() => undefined);
  }

  private connection(): DatabaseConnection {
    return this.deps.database.connection();
  }

  private async row(connection = this.connection()): Promise<Row | undefined> {
    return connection.query
      .selectFrom('supportDemoState')
      .selectAll()
      .where('id', '=', STATE_ID)
      .executeTakeFirst();
  }

  /** The state as stored, with an abandoned run read as failed. */
  private stateOf(row: Row | undefined): {
    status: DemoState;
    action: 'import' | 'clear' | null;
    error: string | null;
  } {
    const status = (row ? str(row.status) : 'none') as DemoState;
    const action = row?.action ? (str(row.action) as 'import' | 'clear') : null;
    const error = row?.error ? str(row.error) : null;
    if ((status === 'importing' || status === 'removing') && !this.running) {
      const beat = iso(row?.heartbeatAt);
      if (!beat || Date.now() - new Date(beat).getTime() > STALE_MS)
        return {
          status: 'failed',
          action: status === 'importing' ? 'import' : 'clear',
          error: 'The run was interrupted.',
        };
    }
    return { status, action, error };
  }

  async status(withPassword: boolean): Promise<DemoStatus> {
    const connection = this.connection();
    const row = await this.row(connection);
    const state = this.stateOf(row);
    const tracked = await trackedIds(connection);
    const counts = {} as Record<DemoCountKey, number>;
    for (const key of Object.keys(TABLES) as (keyof typeof TABLES)[]) {
      const [collection, table] = TABLES[key];
      let count = 0;
      for (const part of chunks(tracked[collection]))
        count += (
          await connection.query
            .selectFrom(table)
            .select('id')
            .where('id', 'in', part)
            .execute()
        ).length;
      counts[key] = count;
    }
    const accounts =
      state.status === 'none' ? [] : parseAccounts(row?.accounts);
    counts.accounts = accounts.length;
    return {
      status: state.status,
      languages: DEMO_LANGUAGES,
      language: isLanguage(row?.language) ? row.language : null,
      action: state.status === 'failed' ? state.action : null,
      progress: Number(row?.progress ?? 0),
      error: state.status === 'failed' ? state.error : null,
      startedAt: iso(row?.startedAt),
      importedAt: state.status === 'present' ? iso(row?.importedAt) : null,
      counts,
      accounts: accounts.map((account) => ({
        ...account,
        password:
          withPassword && state.status === 'present'
            ? demoPasswordOf(account.email)
            : null,
      })),
    };
  }

  /** Claims the state for a run, moving it from what it is now to `to`; refuses when it may not start. */
  private async claim(
    key: string,
    actorId: string,
    operation: 'import' | 'clear',
    input: { language?: DemoLanguage },
  ): Promise<{ started: boolean }> {
    const result = await executeIdempotentMutation({
      connection: this.connection(),
      key,
      principal: `${this.deps.appName}:${actorId}`,
      operation: `demoData/${operation}`,
      input,
      authorize: () => undefined,
      authorizeReplay: async () => undefined,
      execute: async (transaction) => {
        const row = await this.row(transaction);
        const { status } = this.stateOf(row);
        if (status === 'importing' || status === 'removing')
          throw new DemoRefused(
            'DEMO_BUSY',
            'The demo data is being imported or removed.',
          );
        if (operation === 'import' && status !== 'none')
          throw new DemoRefused(
            'DEMO_PRESENT',
            'The demo data is already there: remove it before importing it again.',
          );
        if (operation === 'clear' && status === 'none')
          throw new DemoRefused(
            'DEMO_ABSENT',
            'There is no demo data to remove.',
          );
        const now = new Date();
        const values = {
          status: operation === 'import' ? 'importing' : 'removing',
          action: operation,
          progress: 0,
          error: null,
          actorId,
          heartbeatAt: now,
          updatedAt: now,
          ...(operation === 'import'
            ? {
                language: input.language ?? null,
                accounts: null,
                password: null,
                startedAt: now,
                importedAt: null,
              }
            : {}),
        };
        if (!row)
          await transaction.query
            .insertInto('supportDemoState')
            .values({ id: STATE_ID, ...values })
            .execute();
        else {
          const updated = await transaction.query
            .updateTable('supportDemoState')
            .set(values)
            .where('id', '=', STATE_ID)
            .where('status', '=', str(row.status))
            .execute();
          if (!Number(updated.updatedCount ?? 0))
            throw new DemoRefused(
              'DEMO_BUSY',
              'The demo data changed state just now.',
            );
        }
        return { started: true };
      },
    });
    return { started: !result.replayed };
  }

  private async save(values: Record<string, unknown>): Promise<void> {
    await this.connection()
      .query.updateTable('supportDemoState')
      .set({ ...values, updatedAt: new Date() })
      .where('id', '=', STATE_ID)
      .execute();
  }

  private progress = async (percent: number): Promise<void> => {
    const now = new Date();
    await this.save({
      progress: Math.max(0, Math.min(100, Math.round(percent))),
      heartbeatAt: now,
    });
  };

  /**
   * The demo story's one generator (`.agents/rules/demo-data.md`), shared by NocoBase's two mechanisms: the sample data an
   * installation started with `app.sampleData` builds (`server/providers/support-sample-data.ts`) and the dataset Demo
   * Mode generates and resets (`server/providers/support-demo-mode.ts`). Waited for, throwing what fails. What an
   * earlier import left behind when it failed or was interrupted is removed first, and a failed import removes what it
   * wrote before it throws, so it can run again.
   */
  async generate(input: {
    actorId: string;
    language: DemoLanguage;
  }): Promise<void> {
    await this.idle();
    if (this.stateOf(await this.row()).status === 'failed')
      await this.clear({ actorId: input.actorId });
    await this.claim(`${Date.now()}.${randomUUID()}`, input.actorId, 'import', {
      language: input.language,
    });
    const failure = await this.track(
      this.runImport(input.language, input.actorId),
    );
    if (!failure) return;
    await this.clear({ actorId: input.actorId }).catch((error: unknown) =>
      this.deps.warn('Removing a failed demo import failed.', {
        error: this.failure(error),
      }),
    );
    throw new Error(failure);
  }

  /**
   * Removes the demo story: Demo Mode's clear, run for clear, reset and a failed import alike, and a failed import's own
   * clean-up. Waited for, throwing what fails. Nothing imported is nothing to do, so it may run again after a failure.
   */
  async clear(input: { actorId: string }): Promise<void> {
    await this.idle();
    try {
      await this.claim(
        `${Date.now()}.${randomUUID()}`,
        input.actorId,
        'clear',
        {},
      );
    } catch (error) {
      if (error instanceof DemoRefused && error.reason === 'DEMO_ABSENT')
        return;
      throw error;
    }
    const failure = await this.track(this.runClear(input.actorId));
    if (failure) throw new Error(failure);
  }

  /** Holds a run as the one going on, so `idle()` and shutdown wait for it. */
  private track(run: Promise<string | null>): Promise<string | null> {
    this.running = run
      .then(() => undefined)
      .finally(() => {
        this.running = undefined;
      });
    return run;
  }

  private failure(error: unknown): string {
    return (error instanceof Error ? error.message : String(error)).slice(
      0,
      2000,
    );
  }

  private async runImport(
    language: DemoLanguage,
    actorId: string,
  ): Promise<string | null> {
    try {
      const started = new Date();
      const accounts = await this.importContent(
        demoContent[language],
        actorId,
        started,
      );
      await this.readOlderNotices(started).catch((error: unknown) =>
        this.deps.warn('Reading the demo’s older notifications failed.', {
          error: this.failure(error),
        }),
      );
      await this.save({
        status: 'present',
        progress: 100,
        accounts: JSON.stringify(accounts),
        importedAt: new Date(),
        heartbeatAt: new Date(),
      });
      await this.reconnect();
      return null;
    } catch (error) {
      this.deps.warn('Importing the demo data failed.', {
        error: this.failure(error),
      });
      await this.save({
        status: 'failed',
        action: 'import',
        error: this.failure(error),
        heartbeatAt: new Date(),
      }).catch(() => undefined);
      return this.failure(error);
    }
  }

  /**
   * Imports content other than the shipped dataset at once, waiting for it and throwing what fails, without the
   * dataset's state: for the replay command (`cli/commands/demo-replay.ts`), which imports part of the story into an
   * installation of its own and records what the agents find there. Not for an installation people use.
   */
  async replay(input: {
    actorId: string;
    content: DemoContent;
    now: Date;
  }): Promise<void> {
    await this.importContent(input.content, input.actorId, input.now);
  }

  private async importContent(
    content: DemoContent,
    actorId: string,
    now: Date,
  ): Promise<DemoAccount[]> {
    let clock = new Date();
    const runtime = createClockedLifecycleRuntime(
      this.deps.database,
      this.deps.parameters(),
      () => clock,
    );
    return importDemo({
      database: this.deps.database,
      actorId,
      runtime,
      setClock: (at) => {
        clock = at;
      },
      users: this.deps.users(),
      accounts: this.deps.accounts(),
      approvals: approvalsOf(this.deps),
      withoutRoles: this.deps.withoutRoles,
      knowledge: this.deps.knowledge(),
      startSource: this.deps.startSource,
      issueConnectionId: this.deps.issueConnectionId,
      briefSkillVersion: this.deps.briefSkillVersion,
      evalSets: this.deps.evalSets,
      githubConnection: this.deps.githubConnection,
      linearConnection: this.deps.linearConnection,
      jiraConnection: this.deps.jiraConnection,
      studioConnection: this.deps.studioConnection,
      discordAccount: this.deps.discordAccount,
      discordConnection: this.deps.discordConnection,
      slackAccount: this.deps.slackAccount,
      slackConnection: this.deps.slackConnection,
      chatConnections: this.deps.chatConnections,
      feishuAccount: this.deps.feishuAccount,
      feishuConnection: this.deps.feishuConnection,
      apiKey: this.deps.apiKey,
      sealWebhookSecret: this.deps.sealWebhookSecret,
      content,
      now,
      basePath: this.deps.basePath?.(),
      helpAddress: helpAddressOf(
        this.deps.publicOrigin?.(),
        this.deps.basePath?.() ?? '',
      ),
      progress: this.progress,
      warn: this.deps.warn,
    });
  }

  /**
   * The story happened over weeks, and its people read what they were told then: once the import's notifications, and
   * the reminders its timers are due for, are in their inboxes, each person keeps unread only the few about what moved
   * last (the customer agent's handovers first, then the records whose customer wrote or which came in most recently),
   * and the rest are read, the approvals plugin's notices included.
   */
  private async readOlderNotices(since: Date): Promise<void> {
    const inApp = this.deps.inApp();
    if (!inApp || !this.deps.flushInbox) return;
    await this.deps.remind?.();
    await this.deps.flushInbox();
    const query = () => this.connection().query;
    const notices = async () =>
      query()
        .selectFrom('supportNotices')
        .select(['userId', 'type', 'subjectId', 'notificationId', 'status'])
        .where('createdAt', '>=', since)
        .execute();
    // In-app delivery follows each send by a moment: wait for every sent notice's message to be in its inbox.
    const deadline = Date.now() + INBOX_WAIT_MS;
    let rows = await notices();
    for (;;) {
      const sent = rows.filter((row) => row.status === 'sent');
      const ids = sent.map((row) => String(row.notificationId));
      const delivered = new Set<string>();
      for (const part of chunks(ids))
        for (const item of await query()
          .selectFrom('notificationInAppItems')
          .select('notificationId')
          .where('notificationId', 'in', part)
          .execute())
          delivered.add(String(item.notificationId));
      const waiting =
        rows.some((row) => row.status === 'pending') ||
        ids.some((id) => !delivered.has(id));
      if (!waiting || Date.now() > deadline) break;
      await new Promise((resolve) => setTimeout(resolve, INBOX_POLL_MS));
      rows = await notices();
    }
    // When what each notice is about last moved: a ticket's customer writing, else its creation.
    const moved = new Map<string, number>();
    const subjects = [...new Set(rows.map((row) => String(row.subjectId)))];
    for (const table of ['tickets', 'tasks'] as const)
      for (const part of chunks(subjects))
        for (const record of await query()
          .selectFrom(table)
          .selectAll()
          .where('id', 'in', part)
          .execute())
          moved.set(
            String(record.id),
            new Date(
              String(
                (record as { customerActivityAt?: unknown })
                  .customerActivityAt ?? record.createdAt,
              ),
            ).getTime() || 0,
          );
    const byUser = new Map<string, typeof rows>();
    for (const row of rows.filter((one) => one.status === 'sent'))
      byUser.set(String(row.userId), [
        ...(byUser.get(String(row.userId)) ?? []),
        row,
      ]);
    for (const [userId, mine] of byUser) {
      const ranked = [...mine].sort(
        (a, b) =>
          Number(b.type === 'agentHandoff') -
            Number(a.type === 'agentHandoff') ||
          (moved.get(String(b.subjectId)) ?? 0) -
            (moved.get(String(a.subjectId)) ?? 0),
      );
      const read = new Set(
        ranked.slice(UNREAD_KEPT).map((row) => String(row.notificationId)),
      );
      for (const part of chunks([...read]))
        for (const item of await query()
          .selectFrom('notificationInAppItems')
          .select('id')
          .where('userId', '=', userId)
          .where('notificationId', 'in', part)
          .where('readAt', 'is', null)
          .execute())
          await inApp.update({ id: String(item.id), userId, action: 'read' });
    }
    // What the approvals plugin told the demo accounts, and whoever the import made a supervisor, about the story's approvals (asked, decided) was read then too: what still
    // waits on someone is counted by the approval center, not by the inbox.
    // Its notices are effects of the approvals' transitions, sent a moment after them: wait for the queue to empty.
    while (Date.now() <= deadline) {
      const queued = await query()
        .selectFrom('approvalFlowEffectRuns')
        .select('id')
        .where('status', 'in', ['queued', 'running'])
        .limit(1)
        .execute();
      if (queued.length === 0) break;
      await new Promise((resolve) => setTimeout(resolve, INBOX_POLL_MS));
    }
    const ours = new Set(rows.map((row) => String(row.notificationId)));
    const accounts = new Set(
      (
        await query()
          .selectFrom('supportDemoRecords')
          .select('recordId')
          .where('collection', 'in', ['user', 'supervisorRole'])
          .execute()
      ).map((row) => String(row.recordId)),
    );
    for (const item of await query()
      .selectFrom('notificationInAppItems')
      .select(['id', 'userId', 'notificationId'])
      .where('createdAt', '>=', since)
      .where('readAt', 'is', null)
      .execute())
      if (
        accounts.has(String(item.userId)) &&
        !ours.has(String(item.notificationId))
      )
        await inApp.update({
          id: String(item.id),
          userId: String(item.userId),
          action: 'read',
        });
  }

  /** A connection that did not come up says so on its own page; the dataset stands either way. */
  private async reconnect(): Promise<void> {
    await this.deps.reconnect?.().catch((error: unknown) => {
      this.deps.warn('Reconnecting the channels failed.', {
        error: this.failure(error),
      });
    });
  }

  private async runClear(actorId: string): Promise<string | null> {
    try {
      await clearDemo({
        database: this.deps.database,
        users: this.deps.users(),
        accounts: this.deps.accounts(),
        inApp: this.deps.inApp(),
        knowledge: this.deps.knowledge(),
        actorId,
        progress: this.progress,
        warn: this.deps.warn,
      });
      await this.save({
        status: 'none',
        action: null,
        progress: 0,
        error: null,
        language: null,
        accounts: null,
        password: null,
        startedAt: null,
        importedAt: null,
        heartbeatAt: null,
      });
      await this.reconnect();
      return null;
    } catch (error) {
      this.deps.warn('Removing the demo data failed.', {
        error: this.failure(error),
      });
      await this.save({
        status: 'failed',
        action: 'clear',
        error: this.failure(error),
        heartbeatAt: new Date(),
      }).catch(() => undefined);
      return this.failure(error);
    }
  }
}

/** The help center's address, as the customer agent links its articles from it; none without a public origin. */
function helpAddressOf(
  origin: string | undefined,
  basePath: string,
): string | null {
  if (!origin) return null;
  try {
    return new URL(`${basePath.replace(/\/$/u, '')}/help/`, origin).href;
  } catch {
    return null;
  }
}
