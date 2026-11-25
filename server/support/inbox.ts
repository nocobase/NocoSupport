// The inbox's application side: the facts the support feature tells people about, recorded in the business
// transaction that made them and sent afterwards as in-app notifications.
//
// A fact ("Zhang San assigned #1024 to you") is one `supportNotices` row with a unique fact key, so recording it
// again changes nothing and sending it again replays the first send (the key is also the notification's
// idempotency key). Recording never fails the business write: it runs in a savepoint whose failure is logged and
// dropped. Sending happens after the commit, through `@nocobase/app-plugin-notification`'s `inbox` channel (an
// `in-app` channel); a send that fails stays pending and the reminder task retries it. Each person's preferences
// are read when the fact is sent. Only enabled colleagues receive anything: a
// customer's portal account, or a disabled user, never does.

import { randomUUID } from 'node:crypto';

import type { DatabaseConnection } from '@nocobase/db';

import { parseJson, toDate } from './ticket-rows.js';
import { activeUsers, userNames, type Named } from './tickets.js';

type Row = Record<string, unknown>;

/** The notification channel the inbox reads: an `in-app` channel of the notification plugin. */
export const INBOX_CHANNEL = 'inbox';
/** The contributor id the inbox block knows the support feature's items by. */
export const NOTICE_SOURCE = 'support';
/** The realtime topic (user audience) that tells a person's inbox to refresh what the support feature answers. */
export const INBOX_TOPIC = 'support:inbox';

/** The information types a person may turn off. */
export const NOTIFICATION_TYPES = [
  'ticketAssigned',
  'taskAssigned',
  'taskMentioned',
  'ticketCustomerMessage',
  'ticketCustomerSilent',
  'ticketSlaWarning',
  'ticketSlaBreached',
  'taskDueSoon',
  'ticketTaskCompleted',
  'serviceExpiring',
  'approvalRequested',
  'approvalDecided',
  'approvalCommented',
  'ticketReplyUndelivered',
  'taskSyncFailed',
  'agentRunFailed',
  'agentHandoff',
  'customerSpike',
  'knowledgeSyncFailed',
  'channelGroupUnbound',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

// An approval waiting on its approver is a notification like the others (`approvalRequested`), settled once it is
// decided or withdrawn; a realtime hint on `INBOX_TOPIC` also tells the approver's sidebar count of approvals.
export type NoticeType = NotificationType;

/** A send is tried this many times (the reminder task retries) before the fact is given up as failed. */
export const MAX_ATTEMPTS = 5;

const str = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : typeof value === 'number' || typeof value === 'boolean'
      ? String(value)
      : '';

export type NoticeJson =
  | string
  | number
  | boolean
  | null
  | readonly NoticeJson[]
  | { readonly [key: string]: NoticeJson };

export interface NoticeSubject {
  readonly type: 'ticket' | 'task' | 'approval' | 'company';
  readonly id: string;
  readonly label: string | null;
}

/** One fact for one person. */
export interface NoticeFact {
  /** Unique per fact and recipient: recorded once, sent once. */
  readonly key: string;
  readonly userId: string;
  readonly type: NoticeType;
  readonly subject: NoticeSubject | null;
  readonly data: { readonly [key: string]: NoticeJson };
  /** A route of the application without the deployment prefix. */
  readonly targetPath: string | null;
  /** The parameters of its title and body, in the application's server locale under `inbox.<type>`. */
  readonly params: Readonly<Record<string, string | number>>;
}

export interface RenderedText {
  readonly title: string;
  readonly body: string;
}

/**
 * What the inbox provider fills at boot: wording in the application's default language, a dispatch started after
 * a commit, a refresh hint to people's inboxes, and a warning channel. Without it (a bare database, a unit test),
 * facts are still recorded, with plain English wording, and wait for a dispatcher.
 */
export interface InboxRuntime {
  render(
    type: NoticeType,
    params: Readonly<Record<string, string | number>>,
  ): RenderedText;
  kick(): void;
  refresh(userIds: readonly string[]): void;
  warn(message: string, details: Record<string, unknown>): void;
}

export const inboxRuntime: { current: InboxRuntime | null } = { current: null };

/** Plain wording for when no runtime is there, such as in a migration test. */
function fallbackText(
  type: NoticeType,
  params: Readonly<Record<string, string | number>>,
): RenderedText {
  const label = String(params.label ?? '');
  return {
    title: `${type} ${label}`.trim(),
    body: String(params.title ?? label),
  };
}

/**
 * Records facts in the caller's transaction and dispatches them once it commits. People named in `exclude` (who
 * did it) receive nothing. A failure here is logged and dropped: the business write goes on.
 */
export async function recordNotices(
  connection: DatabaseConnection,
  facts: readonly NoticeFact[],
  exclude: readonly (string | null | undefined)[] = [],
): Promise<void> {
  const skip = new Set(exclude.filter(Boolean));
  const wanted = facts.filter((fact) => fact.userId && !skip.has(fact.userId));
  if (!wanted.length) return;
  try {
    await connection.transaction(async (savepoint) => {
      const existing = new Set(
        (
          await savepoint.query
            .selectFrom('supportNotices')
            .select('factKey')
            .where(
              'factKey',
              'in',
              wanted.map((fact) => fact.key),
            )
            .execute()
        ).map((row) => str(row.factKey)),
      );
      const now = new Date();
      for (const fact of wanted) {
        if (existing.has(fact.key)) continue;
        existing.add(fact.key);
        const text = (inboxRuntime.current?.render ?? fallbackText)(
          fact.type,
          fact.params,
        );
        await savepoint.query
          .insertInto('supportNotices')
          .values({
            id: randomUUID(),
            factKey: fact.key,
            userId: fact.userId,
            kind: 'info',
            type: fact.type,
            subjectType: fact.subject?.type ?? null,
            subjectId: fact.subject?.id ?? null,
            subjectLabel: fact.subject?.label ?? null,
            decisionKey: null,
            data: JSON.stringify(fact.data),
            title: text.title.slice(0, 255) || fact.type,
            body: text.body || text.title || fact.type,
            targetPath: fact.targetPath,
            status: 'pending',
            skipReason: null,
            attempts: 0,
            lastError: null,
            notificationId: null,
            sentAt: null,
            resolvedAt: null,
            outcome: null,
            createdAt: now,
            updatedAt: now,
          })
          .execute();
      }
    });
    connection.afterCommit(() => inboxRuntime.current?.kick());
  } catch (error) {
    inboxRuntime.current?.warn('Recording an inbox notice failed.', {
      types: [...new Set(wanted.map((fact) => fact.type))],
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

/**
 * Runs a sender in a savepoint of the caller's transaction: whatever it reads or writes, a failure is logged and
 * rolled back alone, and the business write goes on.
 */
export async function noticeSafely(
  connection: DatabaseConnection,
  what: string,
  work: (savepoint: DatabaseConnection) => Promise<void>,
): Promise<void> {
  try {
    await connection.transaction(work);
  } catch (error) {
    inboxRuntime.current?.warn('An inbox sender failed.', {
      sender: what,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

/**
 * Marks notices as no longer holding (the timer was met, the task done or re-dated, the service renewed): the inbox
 * shows them settled. Their recipients' inboxes are told to refresh once the caller commits.
 */
export async function settleNotices(
  connection: DatabaseConnection,
  rows: readonly { readonly id: string; readonly userId: string }[],
): Promise<number> {
  if (!rows.length) return 0;
  const now = new Date();
  await connection.query
    .updateTable('supportNotices')
    .set({ resolvedAt: now, updatedAt: now })
    .where(
      'id',
      'in',
      rows.map((row) => row.id),
    )
    .where('resolvedAt', 'is', null)
    .execute();
  refreshInboxes(
    connection,
    rows.map((row) => row.userId),
  );
  return rows.length;
}

/** Tells these people's inboxes to refresh once the caller commits, such as when a decision waits on them. */
export function refreshInboxes(
  connection: DatabaseConnection,
  userIds: readonly (string | null | undefined)[],
): void {
  const users = [...new Set(userIds.filter((id): id is string => Boolean(id)))];
  if (users.length)
    connection.afterCommit(() => inboxRuntime.current?.refresh(users));
}

// Preferences.

export type NotificationChoices = Record<NotificationType, boolean>;

/** Every type on, then the stored choices. */
export function choicesOf(stored: unknown): NotificationChoices {
  const parsed = parseJson<Record<string, unknown>>(stored) ?? {};
  return Object.fromEntries(
    NOTIFICATION_TYPES.map((type) => [type, parsed[type] !== false]),
  ) as NotificationChoices;
}

export async function preferencesOf(
  connection: DatabaseConnection,
  userIds: readonly string[],
): Promise<Map<string, NotificationChoices>> {
  if (!userIds.length) return new Map();
  const rows = await connection.query
    .selectFrom('supportNotificationPreferences')
    .select(['userId', 'types'])
    .where('userId', 'in', [...userIds])
    .execute();
  return new Map(rows.map((row) => [str(row.userId), choicesOf(row.types)]));
}

// Reading notices back for the inbox block.

export interface InboxNoticeView {
  readonly notificationId: string;
  readonly source: string;
  readonly kind: 'info';
  readonly type: string;
  readonly subject: NoticeSubject | null;
  readonly decisionKey: null;
  readonly data: { readonly [key: string]: NoticeJson } | null;
  readonly count: number;
  readonly resolvedAt: string | null;
  readonly outcome: null;
}

export function noticeView(row: Row): InboxNoticeView {
  return {
    notificationId: str(row.notificationId),
    source: NOTICE_SOURCE,
    kind: 'info',
    type: str(row.type),
    subject: row.subjectType
      ? {
          type: str(row.subjectType) as NoticeSubject['type'],
          id: str(row.subjectId),
          label: typeof row.subjectLabel === 'string' ? row.subjectLabel : null,
        }
      : null,
    decisionKey: null,
    data: parseJson<{ [key: string]: NoticeJson }>(row.data),
    count: 1,
    resolvedAt: toDate(row.resolvedAt)?.toISOString() ?? null,
    outcome: null,
  };
}

// Sending.

/** What sending needs of the notification plugin: its `send()`. */
export interface InboxSender {
  send(input: {
    readonly idempotencyKey: string;
    readonly source: { readonly type: string; readonly referenceId: string };
    readonly messages: {
      readonly [channel: string]: {
        readonly to: string;
        readonly title: string;
        readonly body: string;
        readonly target?: { readonly type: 'route'; readonly path: string };
      };
    };
  }): Promise<{ readonly notificationId: string }>;
}

/** What one dispatch did, by outcome: the stable keys of the reminder task's result. */
export interface DispatchResult {
  sent: number;
  skippedByPreference: number;
  skippedRecipient: number;
  failed: number;
  retrying: number;
}

const emptyResult = (): DispatchResult => ({
  sent: 0,
  skippedByPreference: 0,
  skippedRecipient: 0,
  failed: 0,
  retrying: 0,
});

/**
 * Sends the pending facts, one at a time, in the order they were recorded; drains run one after another, so awaiting
 * `flush()` waits for every send asked for until then. `retry` also tries again the facts whose send failed before.
 */
export class InboxDispatcher {
  private chain: Promise<DispatchResult> = Promise.resolve(emptyResult());

  constructor(
    private readonly options: {
      readonly connection: () => DatabaseConnection;
      readonly sender: () => InboxSender;
      readonly warn: (
        message: string,
        details: Record<string, unknown>,
      ) => void;
    },
  ) {}

  flush(retry = false): Promise<DispatchResult> {
    const next = this.chain
      .catch(() => undefined)
      .then(() => this.drain(retry));
    this.chain = next;
    return next;
  }

  private async drain(retry: boolean): Promise<DispatchResult> {
    const result = emptyResult();
    const tried = new Set<string>();
    for (let round = 0; round < 40; round++) {
      let query = this.options
        .connection()
        .query.selectFrom('supportNotices')
        .selectAll()
        .where('status', '=', 'pending');
      if (!retry) query = query.where('attempts', '=', 0);
      const rows = (
        await query
          .orderBy('createdAt', 'asc')
          .orderBy('id', 'asc')
          .limit(50)
          .execute()
      ).filter((row) => !tried.has(str(row.id)));
      if (!rows.length) break;
      const users = [...new Set(rows.map((row) => str(row.userId)))];
      const [active, preferences] = await Promise.all([
        activeUsers(this.options.connection(), users),
        preferencesOf(this.options.connection(), users),
      ]);
      for (const row of rows) {
        tried.add(str(row.id));
        const outcome = await this.deliver(row, active, preferences);
        result[outcome] += 1;
      }
    }
    return result;
  }

  private async deliver(
    row: Row,
    active: ReadonlySet<string>,
    preferences: ReadonlyMap<string, NotificationChoices>,
  ): Promise<keyof DispatchResult> {
    const connection = this.options.connection();
    const id = str(row.id);
    const userId = str(row.userId);
    const type = str(row.type) as NoticeType;
    const update = (values: Record<string, unknown>) =>
      connection.query
        .updateTable('supportNotices')
        .set({ ...values, updatedAt: new Date() })
        .where('id', '=', id)
        .where('status', '=', 'pending')
        .execute();
    // Never a customer's portal account, a disabled or a deleted user.
    if (!active.has(userId)) {
      await update({ status: 'skipped', skipReason: 'recipient' });
      return 'skippedRecipient';
    }
    if (preferences.get(userId)?.[type] === false) {
      await update({ status: 'skipped', skipReason: 'preference' });
      return 'skippedByPreference';
    }
    const attempts = Number(row.attempts ?? 0) + 1;
    try {
      const target =
        typeof row.targetPath === 'string' && row.targetPath
          ? { type: 'route' as const, path: row.targetPath }
          : undefined;
      const sent = await this.options.sender().send({
        idempotencyKey: `support:${str(row.factKey)}`,
        source: { type: `support.${type}`, referenceId: id },
        messages: {
          [INBOX_CHANNEL]: {
            to: userId,
            title: str(row.title),
            body: str(row.body),
            ...(target ? { target } : {}),
          },
        },
      });
      await update({
        status: 'sent',
        attempts,
        lastError: null,
        notificationId: sent.notificationId,
        sentAt: new Date(),
      });
      return 'sent';
    } catch (error) {
      const code =
        error && typeof error === 'object' && 'code' in error
          ? str(error.code)
          : '';
      const message = (
        code || (error instanceof Error ? error.name : 'Error')
      ).slice(0, 255);
      const failed = attempts >= MAX_ATTEMPTS;
      await update({
        status: failed ? 'failed' : 'pending',
        attempts,
        lastError: message,
      });
      this.options.warn('Sending an inbox notification failed.', {
        noticeId: id,
        type,
        attempts,
        error: message,
        final: failed,
      });
      return failed ? 'failed' : 'retrying';
    }
  }
}

// Names for the wording.

export async function nameOf(
  connection: DatabaseConnection,
  userId: string | null | undefined,
): Promise<Named | null> {
  if (!userId) return null;
  return (await userNames(connection, [userId])).get(userId) ?? null;
}

export const ticketLabel = (number: unknown): string => `#${str(number)}`;
export const approvalLabel = (number: unknown): string => `A-${str(number)}`;

/** The first characters of a message, on one line, as plain text. */
export function excerpt(content: unknown, length = 140): string {
  const line = str(content).replace(/\s+/g, ' ').trim();
  return line.length > length ? `${line.slice(0, length - 1)}…` : line;
}
