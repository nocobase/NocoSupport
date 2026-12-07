import type {
  ConnectionRunOutcome,
  OpenConnection,
} from '@nocobase/app-plugin-connections/server';
import type { DatabaseConnection } from '@nocobase/db';
import {
  createServiceToken,
  type ServiceToken,
} from '@nocobase/service-provider';

/** The business record a link belongs to, such as `{ type: 'task', id }`. */
export interface IssueSubject {
  readonly type: string;
  readonly id: string;
}

export type IssueKind = 'issue' | 'pull';

/** An issue as its platform says it now. */
export interface TrackedIssue {
  /** What identifies it on its platform for good, in lower case where the platform's names are not case sensitive. */
  readonly key: string;
  /** How the platform writes it, for people to read, such as `Owner/Repo#12` or `ENG-123`. */
  readonly label: string;
  readonly url: string;
  /** A pull request rather than an issue; only some platforms have them. */
  readonly kind: IssueKind;
  readonly title: string;
  readonly body: string | null;
  /** Done on its platform (closed, merged, completed, cancelled). */
  readonly closed: boolean;
  /**
   * Who it is assigned to there, as the platform names them (several joined); null for nobody. Left out where the
   * answer does not say, such as a webhook that leaves it out: what the link holds stays.
   */
  readonly assignee?: string | null;
  readonly updatedAt: Date;
}

/** A comment on an issue, as its platform says it now. */
export interface IssueComment {
  /** Its id on the platform. */
  readonly id: string;
  /** Who wrote it there, as the platform names them; null where it does not say. */
  readonly author: string | null;
  readonly body: string;
  /** Where it is read on the platform, where it has an address of its own. */
  readonly url: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

/**
 * Where a new issue can go: a GitHub repository, a Linear team, a Jira project. `fullName` is what is stored and typed;
 * `name`, what people read where it differs.
 */
export interface IssueContainer {
  readonly fullName: string;
  readonly private: boolean;
  readonly name?: string;
}

/** Someone a new issue can be given to on its platform: their id there, and how they read. */
export interface IssueAssignee {
  readonly id: string;
  readonly name: string;
  /** What tells two of one name apart, such as an email. */
  readonly detail?: string | null;
}

/**
 * A file a new issue carries. The body links it as `[name](attachment://<id>)` or `![name](attachment://<id>)`; a
 * platform that takes files puts its own address in the link's place, and the service reduces any link it did not
 * replace to the name alone.
 */
export interface IssueFile {
  readonly id: string;
  readonly filename: string;
  readonly contentType: string;
  readonly bytes: Uint8Array;
}

/** A new issue's words, and who it is given to on its platform, if anyone. */
export interface NewIssue {
  readonly title: string;
  readonly body: string | null;
  /** An `IssueAssignee` id, as `assignees` lists them for the container; left out, the platform decides. */
  readonly assignee?: string | null;
  /** Only where the tracker `supportsFiles`. */
  readonly files?: readonly IssueFile[];
  /** The email of the person the issue is for, for a platform that names a new issue's owner (NocoBase Studio). */
  readonly ownerEmail?: string | null;
}

/** What a tracker's calls may be given besides the connection. */
export interface IssueTrackerContext {
  /** The transaction the caller is in, for a business hook that reads through it (such as a demonstration's numbering). */
  readonly transaction?: DatabaseConnection;
}

/** A platform as an issue tracker, registered by its plugin. */
export interface IssueTracker<Ref = unknown> {
  /** The connection platform's id, such as `github`. */
  readonly platform: string;
  /** Whether a new issue can take files (`NewIssue.files`). */
  readonly supportsFiles: boolean;
  /** A pasted link or the platform's short form; null for anything else, so only the platform is ever asked. */
  parseRef(text: string): Ref | null;
  /** The key a link stores for a reference. */
  keyOf(ref: Ref): string;
  /** The reference a stored key is read again by. */
  refOf(key: string): Ref | null;
  /** How a stored link reads to people, from its address and key. */
  labelOf(url: string, key: string): string;
  /** Whether a container is written as the platform writes one (`owner/repo`, a team key…). */
  validContainer(name: string): boolean;
  /** The issue now. Throws `IssueGoneError` for one gone or out of reach, `IssueTrackerError` otherwise. */
  read(
    connection: OpenConnection,
    ref: Ref,
    context?: IssueTrackerContext,
  ): Promise<TrackedIssue>;
  /** Where the connection can open an issue. */
  containers(connection: OpenConnection): Promise<readonly IssueContainer[]>;
  /** One container as the platform names it, and whether it takes issues. */
  container(
    connection: OpenConnection,
    name: string,
  ): Promise<{ readonly fullName: string; readonly hasIssues: boolean }>;
  /** Who a new issue in the container can be given to. */
  assignees(
    connection: OpenConnection,
    container: string,
  ): Promise<readonly IssueAssignee[]>;
  create(
    connection: OpenConnection,
    container: string,
    input: NewIssue,
    context?: IssueTrackerContext,
  ): Promise<TrackedIssue>;
  /**
   * The issue's comments changed at or after `since` (all of them when null), oldest first, at most a hundred. Left out
   * where the platform's comments are not read.
   */
  comments?(
    connection: OpenConnection,
    ref: Ref,
    since: Date | null,
    context?: IssueTrackerContext,
  ): Promise<readonly IssueComment[]>;
}

export type IssueSyncStatus = 'synced' | 'failed';

/** A link as the service reads it. */
export interface IssueLinkRecord {
  readonly id: string;
  readonly platform: string;
  readonly connectionId: string;
  readonly key: string;
  readonly label: string;
  readonly url: string;
  readonly subjectType: string;
  readonly subjectId: string;
  readonly title: string;
  readonly body: string | null;
  readonly closed: boolean;
  readonly kind: IssueKind;
  readonly assignee: string | null;
  readonly externalUpdatedAt: Date | null;
  readonly syncStatus: IssueSyncStatus;
  /** The platform's code for why the last read failed. */
  readonly syncError: string | null;
  readonly syncedAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

/** A comment as the service keeps it, on one link. */
export interface IssueCommentRecord extends IssueComment {
  readonly linkId: string;
}

/** What an applied answer changed against the snapshot. */
export interface IssueChange {
  /** The new title, when it changed. */
  readonly title?: string;
  /** The new body, when it changed. */
  readonly body?: string | null;
  readonly state?: 'closed' | 'reopened';
}

/** What a business does with its records' links, one handler per subject type. */
export interface IssueLinkHandler {
  readonly subjectType: string;
  /**
   * An answer no older than the snapshot was read, inside the transaction that writes it; `link` is the link as it was
   * before. Called for every such answer, even one that changes nothing, so the business can bring its record to the
   * issue. A throw rolls the snapshot back too.
   */
  onChanged(
    transaction: DatabaseConnection,
    link: IssueLinkRecord,
    issue: TrackedIssue,
    change: IssueChange,
  ): Promise<void>;
  /** The issue is gone or out of reach: called once, when the link first fails. */
  onLost?(
    transaction: DatabaseConnection,
    link: IssueLinkRecord,
    code: string,
  ): Promise<void>;
  /**
   * A comment written on the issue after the subject began following it, read for the first time, inside the
   * transaction that keeps it. Called once per comment; a later edit or deletion is not told. A throw rolls it back, so
   * it is told again on the next read.
   */
  onComment?(
    transaction: DatabaseConnection,
    link: IssueLinkRecord,
    comment: IssueComment,
  ): Promise<void>;
  /** Of these subjects, those whose links are never read, such as a demonstration's. */
  frozen?(subjectIds: readonly string[]): Promise<readonly string[]>;
}

/** What a webhook says of one issue. */
export interface IssueReceived {
  readonly key: string;
  /** The issue's new state, from the delivery. Left out (and not deleted), the service reads it, if anything follows it. */
  readonly issue?: TrackedIssue;
  /** The issue was deleted on the platform. */
  readonly deleted?: boolean;
  /** With `deleted`, the platform's code the links fail with; `<PLATFORM>_NOT_FOUND` when left out. */
  readonly code?: string;
  /** Comments written or edited, from the delivery. */
  readonly comments?: readonly IssueComment[];
  /** The platform's ids of comments deleted there. */
  readonly deletedComments?: readonly string[];
}

/** Which tracker and connection a call goes through. */
export interface IssueConnectionRef {
  readonly platform: string;
  readonly connectionId: string;
}

export interface FollowInput extends IssueConnectionRef {
  /** A pasted link, or the platform's short form. */
  readonly text: string;
}

export interface OpenInput extends IssueConnectionRef, NewIssue {
  readonly container: string;
}

/**
 * A tracker with its connection opened ahead, for a caller that opens an issue inside a transaction of its own: the
 * connection is read outside it, as the connections service reads through the application's own database connection.
 */
export interface PreparedTracker {
  readonly tracker: IssueTracker;
  /** Opens a new issue; `transaction` reaches the tracker's business hooks. */
  create(
    input: NewIssue & { readonly container: string },
    transaction?: DatabaseConnection,
  ): Promise<TrackedIssue>;
}

export interface IssueTrackingService {
  /** Adds a platform's tracker; a platform plugin calls it from its provider's `boot()`. */
  addTracker<Ref>(tracker: IssueTracker<Ref>): void;
  tracker(platform: string): IssueTracker | undefined;
  trackers(): readonly IssueTracker[];
  /** Registers what a subject type's links mean to the business; one per subject type. */
  handle(handler: IssueLinkHandler): void;

  /**
   * The issue a pasted link or short form names, read now. Throws `IssueTrackingError` (`PLATFORM_NOT_REGISTERED`,
   * `CONNECTION_NOT_FOUND`, `INVALID_REF`), `IssueGoneError`, or the platform's `IssueTrackerError`.
   */
  read(input: FollowInput): Promise<TrackedIssue>;
  /**
   * Links the subject to an issue just read, in the caller's transaction. Throws `ISSUE_ALREADY_LINKED` when the issue
   * has a subject of this type, naming it in `details.subjectId`.
   */
  link(
    transaction: DatabaseConnection,
    subject: IssueSubject,
    input: IssueConnectionRef & { readonly issue: TrackedIssue },
  ): Promise<IssueLinkRecord>;
  /** `read`, then `link`: in the caller's transaction, or one of its own. */
  follow(
    subject: IssueSubject,
    input: FollowInput,
    transaction?: DatabaseConnection,
  ): Promise<{ readonly link: IssueLinkRecord; readonly issue: TrackedIssue }>;
  /** The tracker with its connection opened, to open issues with later. Throws `CONNECTION_NOT_FOUND`. */
  prepare(ref: IssueConnectionRef): Promise<PreparedTracker>;
  /**
   * Opens a new issue on the platform: `prepare`, then its `create`. Throws `INVALID_CONTAINER`, `FILES_NOT_SUPPORTED`,
   * `CONNECTION_NOT_FOUND` or the platform's error. Called inside a transaction, it opens the connection outside it
   * first only through `prepare`; `transaction` is passed on to the tracker's business hooks.
   */
  create(
    input: OpenInput,
    transaction?: DatabaseConnection,
  ): Promise<TrackedIssue>;
  /** `create`, then `link`. */
  open(
    subject: IssueSubject,
    input: OpenInput,
    transaction?: DatabaseConnection,
  ): Promise<{ readonly link: IssueLinkRecord; readonly issue: TrackedIssue }>;
  /** Removes a link; nothing changes on the platform. Answers the link as it was, or undefined when there was none. */
  unlink(
    linkId: string,
    transaction?: DatabaseConnection,
  ): Promise<IssueLinkRecord | undefined>;
  /**
   * Reads a link's issue again now, unless it was read within `freshMs` (15 seconds by default), its subject is frozen
   * or its connection is off. True when it was read, or marked lost; a connection's trouble is logged and left to the
   * schedule.
   */
  refresh(linkId: string, freshMs?: number): Promise<boolean>;
  get(
    linkId: string,
    transaction?: DatabaseConnection,
  ): Promise<IssueLinkRecord | undefined>;
  /** A subject's links, oldest first. */
  links(
    subject: IssueSubject,
    transaction?: DatabaseConnection,
  ): Promise<readonly IssueLinkRecord[]>;
  /** The links of several subjects of one type, by subject id. */
  linksOf(
    subjectType: string,
    subjectIds: readonly string[],
    transaction?: DatabaseConnection,
  ): Promise<ReadonlyMap<string, readonly IssueLinkRecord[]>>;
  /** A link's comments as last read, oldest first. */
  comments(
    linkId: string,
    transaction?: DatabaseConnection,
  ): Promise<readonly IssueCommentRecord[]>;
  /** Where the connection can open an issue, kept for a few minutes. */
  containers(input: IssueConnectionRef): Promise<readonly IssueContainer[]>;
  /** Who a new issue in the container can be given to, kept for a few minutes. */
  assignees(
    input: IssueConnectionRef & { readonly container: string },
  ): Promise<readonly IssueAssignee[]>;
  /** What a platform's webhook says of issues on the connection; links of frozen subjects are left alone. */
  received(
    connectionId: string,
    changes: readonly IssueReceived[],
  ): Promise<void>;
  /**
   * One pass of the schedule on one connection: a run of kind `sync` reading the links due, or null when none is due.
   */
  sync(connectionId: string): Promise<ConnectionRunOutcome | null>;
  /** One pass of the schedule on every connection of every registered tracker. */
  syncAll(): Promise<void>;
}

export const issueTrackingToken: ServiceToken<IssueTrackingService> =
  createServiceToken<IssueTrackingService>(
    '@nocobase/app-plugin-issue-tracking/service',
  );
