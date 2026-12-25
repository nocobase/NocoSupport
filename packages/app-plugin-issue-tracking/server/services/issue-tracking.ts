import { createHash, randomUUID } from 'node:crypto';

import type {
  ConnectionRunOutcome,
  ConnectionsService,
  OpenConnection,
} from '@nocobase/app-plugin-connections/server';
import { isUniqueConstraintViolation } from '@nocobase/db';
import type { DatabaseConnection } from '@nocobase/db';

import { IssueGoneError, IssueTrackingError } from '../errors.js';
import type {
  FollowInput,
  IssueAssignee,
  IssueChange,
  IssueComment,
  IssueCommentRecord,
  IssueConnectionRef,
  IssueContainer,
  IssueLinkHandler,
  IssueLinkRecord,
  IssueReceived,
  IssueSubject,
  IssueTracker,
  IssueTrackingService,
  OpenInput,
  PreparedTracker,
  TrackedIssue,
} from '../tokens.js';

type Row = Record<string, unknown>;

/** How long a link goes without being read again; a webhook usually says first. */
export const RESYNC_AFTER_MS: number = 5 * 60_000;
/** How many links one run reads: well inside every platform's hourly limit, whatever the number of links. */
export const SYNC_BATCH: number = 20;
/** A link read this recently is not read again on demand. */
export const REFRESH_FRESH_MS: number = 15_000;
/** How long a connection's containers and assignees are kept: a platform takes a second or so to list them. */
const LISTS_KEPT_MS = 5 * 60_000;
/** How many due links are looked at per page while frozen ones are skipped. */
const DUE_PAGE = 100;

export interface IssueTrackingLogger {
  warn(context: Record<string, unknown>, message: string): void;
}

export interface IssueTrackingServiceOptions {
  readonly connection: () => DatabaseConnection;
  readonly connections: () => ConnectionsService;
  readonly logger: IssueTrackingLogger;
  readonly now?: () => Date;
}

const str = (value: unknown): string =>
  typeof value === 'string' || typeof value === 'number' ? String(value) : '';
const dateOf = (value: unknown): Date | null =>
  value === null || value === undefined || value === ''
    ? null
    : new Date(value as string);
const bool = (value: unknown): boolean =>
  value === true || value === 1 || value === '1' || value === 'true';

/** Drops `attachment://` links a platform did not replace, which mean nothing there; the name stays. */
export const withoutAttachments = (markdown: string | null): string | null =>
  markdown === null
    ? null
    : markdown.replace(/!?\[([^\]]*)\]\(attachment:\/\/[^)\s]+\)/gu, '$1');

export function toLinkRecord(row: Row): IssueLinkRecord {
  return {
    id: str(row.id),
    platform: str(row.platform),
    connectionId: str(row.connectionId),
    key: str(row.key),
    label: str(row.label),
    url: str(row.url),
    subjectType: str(row.subjectType),
    subjectId: str(row.subjectId),
    title: str(row.title),
    body: typeof row.body === 'string' ? row.body : null,
    closed: bool(row.closed),
    kind: row.kind === 'pull' ? 'pull' : 'issue',
    assignee: typeof row.assignee === 'string' ? row.assignee : null,
    externalUpdatedAt: dateOf(row.externalUpdatedAt),
    syncStatus: row.syncStatus === 'failed' ? 'failed' : 'synced',
    syncError: typeof row.syncError === 'string' ? row.syncError : null,
    syncedAt: dateOf(row.syncedAt),
    createdAt: dateOf(row.createdAt) ?? new Date(0),
    updatedAt: dateOf(row.updatedAt) ?? new Date(0),
  };
}

export function toCommentRecord(row: Row): IssueCommentRecord {
  return {
    id: str(row.externalId),
    linkId: str(row.linkId),
    author: typeof row.author === 'string' ? row.author : null,
    body: str(row.body),
    url: typeof row.url === 'string' ? row.url : null,
    createdAt: dateOf(row.externalCreatedAt) ?? new Date(0),
    updatedAt: dateOf(row.externalUpdatedAt) ?? new Date(0),
  };
}

/** What an answer changes against the snapshot. */
export function changeOf(
  link: IssueLinkRecord,
  issue: TrackedIssue,
): IssueChange {
  return {
    ...(issue.title && issue.title !== link.title
      ? { title: issue.title }
      : {}),
    ...(issue.body !== link.body ? { body: issue.body } : {}),
    ...(issue.closed !== link.closed
      ? { state: issue.closed ? ('closed' as const) : ('reopened' as const) }
      : {}),
  };
}

/** A link as a platform answered it, kept only when it is a web address: it is shown as a link. */
const webUrlOf = (url: string | null | undefined): string | null =>
  url && /^https?:\/\//iu.test(url) && URL.canParse(url)
    ? url.slice(0, 1024)
    : null;

const snapshotOf = (issue: TrackedIssue): Row => ({
  key: issue.key.slice(0, 255),
  label: issue.label.slice(0, 255),
  url: webUrlOf(issue.url) ?? '',
  title: issue.title.slice(0, 255),
  body: issue.body,
  closed: issue.closed,
  kind: issue.kind,
  externalUpdatedAt: issue.updatedAt,
  ...(issue.assignee === undefined
    ? {}
    : { assignee: issue.assignee?.slice(0, 255) ?? null }),
});

interface Kept<T> {
  readonly at: number;
  readonly list: T;
}

/**
 * Links between business records and issues, kept current: a webhook usually brings a change, and a short schedule reads
 * every link again, so a missed delivery, or a deployment the platform cannot reach, costs minutes and nothing else.
 */
export class DefaultIssueTrackingService implements IssueTrackingService {
  private readonly registered = new Map<string, IssueTracker>();
  private readonly handlers = new Map<string, IssueLinkHandler>();
  private readonly containerLists = new Map<
    string,
    Kept<readonly IssueContainer[]>
  >();
  private readonly assigneeLists = new Map<
    string,
    Kept<readonly IssueAssignee[]>
  >();
  private readonly now: () => Date;

  public constructor(private readonly options: IssueTrackingServiceOptions) {
    this.now = options.now ?? (() => new Date());
  }

  private db(): DatabaseConnection {
    return this.options.connection();
  }

  // Registration

  public addTracker<Ref>(tracker: IssueTracker<Ref>): void {
    if (this.registered.has(tracker.platform))
      throw new Error(
        `An issue tracker for "${tracker.platform}" is already registered.`,
      );
    this.registered.set(tracker.platform, tracker);
  }

  public tracker(platform: string): IssueTracker | undefined {
    return this.registered.get(platform);
  }

  public trackers(): readonly IssueTracker[] {
    return [...this.registered.values()];
  }

  public handle(handler: IssueLinkHandler): void {
    if (this.handlers.has(handler.subjectType))
      throw new Error(
        `Links of "${handler.subjectType}" already have a handler.`,
      );
    this.handlers.set(handler.subjectType, handler);
  }

  private trackerOf(platform: string): IssueTracker {
    const tracker = this.registered.get(platform);
    if (!tracker)
      throw new IssueTrackingError(
        'PLATFORM_NOT_REGISTERED',
        `No issue tracker is registered for ${platform}.`,
        { platform },
      );
    return tracker;
  }

  /** The enabled connection of the platform, with its secrets. */
  private async openConnection(
    ref: IssueConnectionRef,
  ): Promise<OpenConnection> {
    let open: OpenConnection | undefined;
    try {
      open = await this.options.connections().open(ref.connectionId);
    } catch {
      open = undefined;
    }
    if (!open || open.platform !== ref.platform || !open.enabled)
      throw new IssueTrackingError(
        'CONNECTION_NOT_FOUND',
        `No enabled ${ref.platform} connection ${ref.connectionId}.`,
        { platform: ref.platform, connectionId: ref.connectionId },
      );
    return open;
  }

  // Following and opening

  public async read(input: FollowInput): Promise<TrackedIssue> {
    const tracker = this.trackerOf(input.platform);
    const ref = tracker.parseRef(input.text);
    if (ref === null)
      throw new IssueTrackingError(
        'INVALID_REF',
        `That is not a link to a ${input.platform} issue.`,
      );
    const connection = await this.openConnection(input);
    return tracker.read(connection, ref);
  }

  public async link(
    transaction: DatabaseConnection,
    subject: IssueSubject,
    input: IssueConnectionRef & { readonly issue: TrackedIssue },
  ): Promise<IssueLinkRecord> {
    const { issue } = input;
    const taken = await transaction.query
      .selectFrom('issueLinks')
      .select(['id', 'subjectId'])
      .where('platform', '=', input.platform)
      .where('connectionId', '=', input.connectionId)
      .where('key', '=', issue.key)
      .where('subjectType', '=', subject.type)
      .executeTakeFirst();
    if (taken) throw this.alreadyLinked(str(taken.subjectId), str(taken.id));
    const now = this.now();
    const row: Row = {
      id: randomUUID(),
      platform: input.platform,
      connectionId: input.connectionId,
      subjectType: subject.type,
      subjectId: subject.id,
      assignee: null,
      ...snapshotOf(issue),
      syncStatus: 'synced',
      syncError: null,
      syncedAt: now,
      createdAt: now,
      updatedAt: now,
    };
    try {
      await transaction.query.insertInto('issueLinks').values(row).execute();
    } catch (error) {
      if (isUniqueConstraintViolation(error)) throw this.alreadyLinked('', '');
      throw error;
    }
    return toLinkRecord(row);
  }

  private alreadyLinked(subjectId: string, linkId: string) {
    return new IssueTrackingError(
      'ISSUE_ALREADY_LINKED',
      'Another record already follows this issue.',
      { subjectId, linkId },
    );
  }

  public async follow(
    subject: IssueSubject,
    input: FollowInput,
    transaction?: DatabaseConnection,
  ): Promise<{ readonly link: IssueLinkRecord; readonly issue: TrackedIssue }> {
    const issue = await this.read(input);
    const write = (connection: DatabaseConnection) =>
      this.link(connection, subject, { ...input, issue });
    const link = transaction
      ? await write(transaction)
      : await this.db().transaction(write);
    return { link, issue };
  }

  public async prepare(ref: IssueConnectionRef): Promise<PreparedTracker> {
    const tracker = this.trackerOf(ref.platform);
    const connection = await this.openConnection(ref);
    return {
      tracker,
      create: async (input, transaction) => {
        if (!tracker.validContainer(input.container))
          throw new IssueTrackingError(
            'INVALID_CONTAINER',
            `That is not where an issue can go on ${ref.platform}.`,
          );
        if (input.files?.length && !tracker.supportsFiles)
          throw new IssueTrackingError(
            'FILES_NOT_SUPPORTED',
            `A new issue on ${ref.platform} takes no files.`,
          );
        const issue = await tracker.create(
          connection,
          input.container.trim(),
          {
            title: input.title,
            body: tracker.supportsFiles
              ? input.body
              : withoutAttachments(input.body),
            ...(input.assignee ? { assignee: input.assignee } : {}),
            ...(input.files?.length ? { files: input.files } : {}),
            ...(input.ownerEmail ? { ownerEmail: input.ownerEmail } : {}),
          },
          transaction ? { transaction } : {},
        );
        return { ...issue, body: withoutAttachments(issue.body) };
      },
    };
  }

  public async create(
    input: OpenInput,
    transaction?: DatabaseConnection,
  ): Promise<TrackedIssue> {
    return (await this.prepare(input)).create(input, transaction);
  }

  public async open(
    subject: IssueSubject,
    input: OpenInput,
    transaction?: DatabaseConnection,
  ): Promise<{ readonly link: IssueLinkRecord; readonly issue: TrackedIssue }> {
    const issue = await this.create(input, transaction);
    const write = (connection: DatabaseConnection) =>
      this.link(connection, subject, { ...input, issue });
    const link = transaction
      ? await write(transaction)
      : await this.db().transaction(write);
    return { link, issue };
  }

  public async unlink(
    linkId: string,
    transaction?: DatabaseConnection,
  ): Promise<IssueLinkRecord | undefined> {
    const connection = transaction ?? this.db();
    const link = await this.get(linkId, connection);
    if (!link) return undefined;
    await connection.query
      .deleteFrom('issueComments')
      .where('linkId', '=', linkId)
      .execute();
    await connection.query
      .deleteFrom('issueLinks')
      .where('id', '=', linkId)
      .execute();
    return link;
  }

  // Reading links

  public async get(
    linkId: string,
    transaction?: DatabaseConnection,
  ): Promise<IssueLinkRecord | undefined> {
    const row = await (transaction ?? this.db()).query
      .selectFrom('issueLinks')
      .selectAll()
      .where('id', '=', linkId)
      .executeTakeFirst();
    return row ? toLinkRecord(row) : undefined;
  }

  public async links(
    subject: IssueSubject,
    transaction?: DatabaseConnection,
  ): Promise<readonly IssueLinkRecord[]> {
    return (
      (await this.linksOf(subject.type, [subject.id], transaction)).get(
        subject.id,
      ) ?? []
    );
  }

  public async linksOf(
    subjectType: string,
    subjectIds: readonly string[],
    transaction?: DatabaseConnection,
  ): Promise<ReadonlyMap<string, readonly IssueLinkRecord[]>> {
    const result = new Map<string, IssueLinkRecord[]>();
    if (!subjectIds.length) return result;
    const rows = await (transaction ?? this.db()).query
      .selectFrom('issueLinks')
      .selectAll()
      .where('subjectType', '=', subjectType)
      .where('subjectId', 'in', [...new Set(subjectIds)])
      .orderBy('createdAt', 'asc')
      .orderBy('id', 'asc')
      .execute();
    for (const row of rows as Row[]) {
      const link = toLinkRecord(row);
      const list = result.get(link.subjectId) ?? [];
      list.push(link);
      result.set(link.subjectId, list);
    }
    return result;
  }

  public async comments(
    linkId: string,
    transaction?: DatabaseConnection,
  ): Promise<readonly IssueCommentRecord[]> {
    const rows = await (transaction ?? this.db()).query
      .selectFrom('issueComments')
      .selectAll()
      .where('linkId', '=', linkId)
      .orderBy('externalCreatedAt', 'asc')
      .orderBy('id', 'asc')
      .execute();
    return (rows as Row[]).map(toCommentRecord);
  }

  // Containers and assignees, kept per connection and its last change.

  private async kept<T>(
    cache: Map<string, Kept<T>>,
    key: string,
    load: () => Promise<T>,
  ): Promise<T> {
    const now = Date.now();
    const found = cache.get(key);
    if (found && now - found.at < LISTS_KEPT_MS) return found.list;
    const list = await load();
    for (const [other, entry] of cache)
      if (now - entry.at >= LISTS_KEPT_MS) cache.delete(other);
    cache.set(key, { at: now, list });
    return list;
  }

  /** Changes whenever the connection is saved, so new credentials are asked afresh. */
  private cacheKey(connection: OpenConnection, ...rest: string[]): string {
    return createHash('sha256')
      .update(
        [
          connection.id,
          connection.updatedAt.toISOString(),
          JSON.stringify(connection.secrets),
          ...rest,
        ].join('\n'),
      )
      .digest('hex');
  }

  public async containers(
    input: IssueConnectionRef,
  ): Promise<readonly IssueContainer[]> {
    const tracker = this.trackerOf(input.platform);
    const connection = await this.openConnection(input);
    return this.kept(this.containerLists, this.cacheKey(connection), () =>
      tracker.containers(connection),
    );
  }

  public async assignees(
    input: IssueConnectionRef & { readonly container: string },
  ): Promise<readonly IssueAssignee[]> {
    const tracker = this.trackerOf(input.platform);
    const container = input.container.trim();
    if (!tracker.validContainer(container))
      throw new IssueTrackingError(
        'INVALID_CONTAINER',
        `That is not where an issue can go on ${input.platform}.`,
      );
    const connection = await this.openConnection(input);
    return this.kept(
      this.assigneeLists,
      this.cacheKey(connection, container.toLowerCase()),
      () => tracker.assignees(connection, container),
    );
  }

  // Keeping links current

  /** Of these links, those whose subjects are frozen. */
  private async frozenIds(
    links: readonly IssueLinkRecord[],
  ): Promise<Set<string>> {
    const frozen = new Set<string>();
    const byType = new Map<string, IssueLinkRecord[]>();
    for (const link of links) {
      const list = byType.get(link.subjectType) ?? [];
      list.push(link);
      byType.set(link.subjectType, list);
    }
    for (const [type, list] of byType) {
      const handler = this.handlers.get(type);
      if (!handler?.frozen) continue;
      const ids = new Set(
        await handler.frozen([...new Set(list.map((link) => link.subjectId))]),
      );
      for (const link of list) if (ids.has(link.subjectId)) frozen.add(link.id);
    }
    return frozen;
  }

  /**
   * Brings a link to what its issue says, and tells its handler, in one transaction. An answer older than the snapshot
   * changes nothing but when the link was read.
   */
  private async apply(linkId: string, issue: TrackedIssue): Promise<void> {
    await this.db().transaction(async (transaction) => {
      const link = await this.get(linkId, transaction);
      if (!link) return;
      const now = this.now();
      const read = {
        syncStatus: 'synced',
        syncError: null,
        syncedAt: now,
      };
      if (link.externalUpdatedAt && issue.updatedAt < link.externalUpdatedAt) {
        await transaction.query
          .updateTable('issueLinks')
          .set(read)
          .where('id', '=', linkId)
          .execute();
        return;
      }
      await transaction.query
        .updateTable('issueLinks')
        .set({ ...snapshotOf(issue), ...read, updatedAt: now })
        .where('id', '=', linkId)
        .execute();
      await this.handlers
        .get(link.subjectType)
        ?.onChanged(transaction, link, issue, changeOf(link, issue));
    });
  }

  /**
   * Keeps what was read of a link's comments, in one transaction: a new one is added, and told to the handler when it
   * was written after the link was; an edited one is brought up to date; an older answer changes nothing.
   */
  private async keepComments(
    linkId: string,
    comments: readonly IssueComment[],
  ): Promise<void> {
    if (!comments.length) return;
    await this.db().transaction(async (transaction) => {
      const link = await this.get(linkId, transaction);
      if (!link) return;
      const handler = this.handlers.get(link.subjectType);
      const now = this.now();
      for (const comment of comments) {
        const externalId = comment.id.slice(0, 64);
        const values = {
          author: comment.author?.slice(0, 255) ?? null,
          body: comment.body,
          url: webUrlOf(comment.url),
          externalUpdatedAt: comment.updatedAt,
        };
        const kept = await transaction.query
          .selectFrom('issueComments')
          .select(['id', 'externalUpdatedAt'])
          .where('linkId', '=', linkId)
          .where('externalId', '=', externalId)
          .executeTakeFirst();
        if (kept) {
          const keptAt = dateOf(kept.externalUpdatedAt);
          if (keptAt && comment.updatedAt <= keptAt) continue;
          await transaction.query
            .updateTable('issueComments')
            .set({ ...values, updatedAt: now })
            .where('id', '=', str(kept.id))
            .execute();
          continue;
        }
        await transaction.query
          .insertInto('issueComments')
          .values({
            id: randomUUID(),
            linkId,
            externalId,
            ...values,
            externalCreatedAt: comment.createdAt,
            createdAt: now,
            updatedAt: now,
          })
          .execute();
        // What was said before the record followed the issue is kept to be read, not told as news.
        if (comment.createdAt >= link.createdAt)
          await handler?.onComment?.(transaction, link, comment);
      }
    });
  }

  /** Reads a link's comments changed since the latest one kept, where its tracker reads comments. */
  private async readComments(
    tracker: IssueTracker,
    connection: OpenConnection,
    link: IssueLinkRecord,
    ref: unknown,
  ): Promise<void> {
    if (!tracker.comments) return;
    const latest = await this.db()
      .query.selectFrom('issueComments')
      .select('externalUpdatedAt')
      .where('linkId', '=', link.id)
      .orderBy('externalUpdatedAt', 'desc')
      .limit(1)
      .executeTakeFirst();
    const since = latest ? dateOf(latest.externalUpdatedAt) : null;
    let comments: readonly IssueComment[];
    try {
      comments = await tracker.comments(connection, ref, since);
    } catch (error) {
      // The issue was just read: comments out of reach leave it as read. Anything else is the connection's trouble.
      if (error instanceof IssueGoneError) return;
      throw error;
    }
    await this.keepComments(link.id, comments);
  }

  /** The issue is gone or out of reach: the link says so, and its handler hears once. */
  private async lose(linkId: string, code: string): Promise<void> {
    await this.db().transaction(async (transaction) => {
      const link = await this.get(linkId, transaction);
      if (!link) return;
      await transaction.query
        .updateTable('issueLinks')
        .set({
          syncStatus: 'failed',
          syncError: code.slice(0, 64),
          syncedAt: this.now(),
        })
        .where('id', '=', linkId)
        .execute();
      if (link.syncStatus === 'failed') return;
      await this.handlers
        .get(link.subjectType)
        ?.onLost?.(transaction, link, code);
    });
  }

  /** Reads one link's issue and applies it; an `IssueGoneError` marks it lost, anything else is thrown. */
  private async readLink(
    tracker: IssueTracker,
    connection: OpenConnection,
    link: IssueLinkRecord,
  ): Promise<'read' | 'lost'> {
    const ref = tracker.refOf(link.key);
    if (ref === null) {
      await this.lose(link.id, 'INVALID_REF');
      return 'lost';
    }
    let issue: TrackedIssue;
    try {
      issue = await tracker.read(connection, ref);
    } catch (error) {
      if (error instanceof IssueGoneError) {
        await this.lose(link.id, error.code);
        return 'lost';
      }
      throw error;
    }
    await this.apply(link.id, issue);
    await this.readComments(tracker, connection, link, ref);
    return 'read';
  }

  public async refresh(
    linkId: string,
    freshMs: number = REFRESH_FRESH_MS,
  ): Promise<boolean> {
    const link = await this.get(linkId);
    if (!link) return false;
    if (
      link.syncedAt &&
      this.now().getTime() - link.syncedAt.getTime() < freshMs
    )
      return false;
    if ((await this.frozenIds([link])).size) return false;
    const tracker = this.registered.get(link.platform);
    if (!tracker) return false;
    let connection: OpenConnection;
    try {
      connection = await this.openConnection(link);
    } catch {
      return false;
    }
    try {
      await this.readLink(tracker, connection, link);
      return true;
    } catch (error) {
      this.options.logger.warn(
        {
          linkId,
          error: error instanceof Error ? error.message : String(error),
        },
        'An issue could not be read on demand; the schedule reads it later.',
      );
      return false;
    }
  }

  public async received(
    connectionId: string,
    changes: readonly IssueReceived[],
  ): Promise<void> {
    for (const change of changes) {
      const rows = await this.db()
        .query.selectFrom('issueLinks')
        .selectAll()
        .where('connectionId', '=', connectionId)
        .where('key', '=', change.key)
        .execute();
      const links = (rows as Row[]).map(toLinkRecord);
      if (!links.length) continue;
      const frozen = await this.frozenIds(links);
      const live = links.filter((link) => !frozen.has(link.id));
      if (!live.length) continue;
      if (change.deleted) {
        const code =
          change.code ?? `${live[0].platform.toUpperCase()}_NOT_FOUND`;
        for (const link of live) await this.lose(link.id, code);
        continue;
      }
      let issue = change.issue;
      if (!issue) {
        const tracker = this.trackerOf(live[0].platform);
        const ref = tracker.refOf(change.key);
        if (ref === null) continue;
        const connection = await this.openConnection(live[0]);
        try {
          issue = await tracker.read(connection, ref);
        } catch (error) {
          if (!(error instanceof IssueGoneError)) throw error;
          for (const link of live) await this.lose(link.id, error.code);
          continue;
        }
      }
      for (const link of live) {
        await this.apply(link.id, issue);
        if (change.comments) await this.keepComments(link.id, change.comments);
        if (change.deletedComments?.length)
          await this.db()
            .query.deleteFrom('issueComments')
            .where('linkId', '=', link.id)
            .where(
              'externalId',
              'in',
              change.deletedComments.map((id) => id.slice(0, 64)),
            )
            .execute();
      }
    }
  }

  /** The links due on a connection, oldest read first, frozen ones left out. */
  private async dueLinks(connectionId: string): Promise<IssueLinkRecord[]> {
    const due = new Date(this.now().getTime() - RESYNC_AFTER_MS);
    const found: IssueLinkRecord[] = [];
    for (let offset = 0; found.length < SYNC_BATCH; offset += DUE_PAGE) {
      const rows = await this.db()
        .query.selectFrom('issueLinks')
        .selectAll()
        .where('connectionId', '=', connectionId)
        .where((eb) =>
          eb.or([eb('syncedAt', 'is', null), eb('syncedAt', '<', due)]),
        )
        .orderBy('syncedAt', 'asc')
        .orderBy('id', 'asc')
        .limit(DUE_PAGE)
        .offset(offset)
        .execute();
      const links = (rows as Row[]).map(toLinkRecord);
      const frozen = await this.frozenIds(links);
      for (const link of links)
        if (!frozen.has(link.id) && found.length < SYNC_BATCH) found.push(link);
      if (rows.length < DUE_PAGE) break;
    }
    return found;
  }

  public async sync(
    connectionId: string,
  ): Promise<ConnectionRunOutcome | null> {
    const record = await this.options.connections().get(connectionId);
    if (!record?.enabled) return null;
    const tracker = this.registered.get(record.platform);
    if (!tracker) return null;
    if (!(await this.dueLinks(connectionId)).length) return null;
    return this.options
      .connections()
      .run(connectionId, 'sync', async (connection) => {
        const counts = { read: 0, lost: 0 };
        // Read again inside the run: another process may have read some meanwhile.
        for (const link of await this.dueLinks(connectionId))
          counts[await this.readLink(tracker, connection, link)] += 1;
        return { counts };
      });
  }

  public async syncAll(): Promise<void> {
    for (const tracker of this.registered.values())
      for (const record of await this.options
        .connections()
        .list(tracker.platform))
        if (record.enabled)
          try {
            await this.sync(record.id);
          } catch (error) {
            this.options.logger.warn(
              {
                connectionId: record.id,
                error: error instanceof Error ? error.message : String(error),
              },
              'Issue links could not be read.',
            );
          }
  }
}
