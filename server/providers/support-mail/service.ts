import { createHash, randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import type { MailService } from '@nocobase/app-plugin-mail/server';
import type { MailComposeInput, MailMessage } from '@nocobase/app-plugin-mail';
import type { ServerFileRepositoryManager } from '@nocobase/app-plugin-file/server';
import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';
import type { FilterBuilder, FilterNode } from '@nocobase/repository-input';
import type { LifecycleRuntime } from '@nocobase/lifecycle';
import { ApiError } from '@nocobase/app-server/router';
import {
  appendEntry,
  createTicket,
  updateTicketIf,
  repliedVia,
} from '../../support/tickets.js';
import { reopenUntil, TICKET_LIFECYCLE } from '../../lifecycles/tickets.js';
import { slaOnCustomerMessage } from '../../support/sla.js';
import {
  slaPolicyOfRow,
  slaRecordOf,
  slaValues,
} from '../../support/ticket-rows.js';
import {
  deleteFiles,
  FILES_ACCESS_PATH,
  FILES_COLLECTION,
  FILES_DISK,
  filesRuntime,
  servedMimeType,
  uploadRefusal,
  UPLOAD_POLICY,
} from '../../support/files.js';
import { readSetting } from '../../support/settings.js';
import { leaveGroups } from '../../support/agent-runs.js';
import {
  ackLanguageOf,
  type AckLanguage,
  completeAcks,
  legacyAck,
  ownAcks,
} from '../../support/acknowledgements.js';
import { readMailRecipients } from '../../support/mail-recipients.js';
import { mailSearchText } from '../../support/mail-search.js';
import { contactPhoneFields, type Priority } from '../../support/values.js';
import { quotingMail, replyMail } from './mail-body.js';
import {
  mailSubject,
  shownMailBody,
  shownReplyBody,
  mailTitle,
  noSubjectTitle,
  mailDedupKey,
  normalizeMessageId,
  type IncomingMail,
  automaticMail,
  ignoredSenderRule,
  IGNORED_SENDER,
  envelopeOf,
} from './contracts.js';

type Row = Record<string, unknown>;
/** An attachment left out of a ticket, and why: the upload policy refuses it, or the mail carries more than it allows. */
/** How many of a mailbox's latest sync runs and sends its page lists. */
const MOST_LOG_ROWS = 50;

export type RefusedFile = {
  readonly name: string;
  readonly reason:
    | 'FILE_TYPE_BLOCKED'
    | 'FILE_TOO_LARGE'
    | 'FILE_TYPE_MISMATCH'
    | 'MAIL_TOO_MANY_ATTACHMENTS';
};
/** A mail's attachments as fetched for its ticket: those that go in, and those the upload policy leaves out. */
export type IncomingFiles = {
  readonly files: readonly File[];
  readonly refused: readonly RefusedFile[];
};
const NO_FILES: IncomingFiles = { files: [], refused: [] };
// How many of a mail's attachments are fetched at once: each opens its own connection to the provider.
const ATTACHMENT_FETCHES = 3;
/** `items` mapped by `run`, at most `limit` at a time, in their order. */
async function mapLimited<T, R>(
  items: readonly T[],
  limit: number,
  run: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await run(items[index]);
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, worker),
  );
  return results;
}
const extensionOf = (name: string): string => {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
};
/**
 * Which of a mail's attachments the upload policy leaves out before any is fetched, by name, declared size and count:
 * what a pending mail says of its attachments, and what processing does not fetch. Content checks come on upload.
 */
export function refusedByPolicy(
  attachments: readonly {
    readonly id: string;
    readonly fileName?: string | null;
    readonly size?: number | null;
  }[],
  policy: {
    readonly maxFiles: number;
    readonly maxFileSizeMb: number;
    readonly blockedExtensions: readonly string[];
  },
): Map<string, RefusedFile['reason']> {
  const refused = new Map<string, RefusedFile['reason']>();
  let taken = 0;
  for (const attachment of attachments) {
    const reason: RefusedFile['reason'] | null =
      policy.blockedExtensions.includes(extensionOf(str(attachment.fileName)))
        ? 'FILE_TYPE_BLOCKED'
        : Number(attachment.size) > policy.maxFileSizeMb * 1024 * 1024
          ? 'FILE_TOO_LARGE'
          : taken >= policy.maxFiles
            ? 'MAIL_TOO_MANY_ATTACHMENTS'
            : null;
    if (reason) refused.set(attachment.id, reason);
    else taken += 1;
  }
  return refused;
}
/** How a mail names a ticket: the mail it answers, earlier mail of its thread, or the subject's `[#number]`. */
type Via = 'reply' | 'thread' | 'subject';
const str = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : typeof value === 'number' || typeof value === 'boolean'
      ? String(value)
      : value instanceof Date
        ? value.toISOString()
        : '';
const address = (value: string) => value.trim().toLowerCase();
const dateOf = (value: string | undefined): Date | null => {
  const at = value ? new Date(value) : null;
  return at && Number.isFinite(at.getTime()) ? at : null;
};

// A mailbox's check waits briefly for the provider synchronization it started: a fresh run lists new mail first, within
// about a second, so that mail is taken in by this check rather than the next one. A run still going after this, such
// as one checking every copy over IMAP for tens of seconds, is left to finish on its own; the mail it has stored is
// taken in now and the rest by the next check, rather than waiting for the whole run.
const SYNC_WAIT_MS = 5_000;
const SYNC_CHECK_MS = 1_000;

// These failures need a correction before a person retries. A paused mailbox or an
// uncertain handoff can recover on its own, using the original Mail key.
const PERMANENT_DELIVERY_ERRORS = new Set([
  'MAIL_RECIPIENT_UNAVAILABLE',
  'TICKET_NOT_FOUND',
  'MAIL_FILES_UNAVAILABLE',
  'MAILBOX_NOT_FOUND',
  'MAIL_IDEMPOTENCY_CONFLICT',
  'INVALID_MAIL_REQUEST',
]);
const FIRST_RETRY_MS = 30_000;
const MAX_RETRY_MS = 60 * 60_000;

function deliveryError(error: unknown): string {
  if (error instanceof ApiError) return error.reason;
  // Mail service errors can carry a reason without an HTTP ApiError wrapper.
  // Only store known codes, never provider messages or arbitrary error details.
  if (
    error instanceof Error &&
    'reason' in error &&
    typeof error.reason === 'string' &&
    PERMANENT_DELIVERY_ERRORS.has(error.reason)
  )
    return error.reason;
  return 'MAIL_SUBMIT_UNCERTAIN';
}

function dueDelivery(f: FilterBuilder): FilterNode {
  return f.and([
    f.string('submissionId').eq(null),
    f.string('status').eq('unsubmitted'),
    f.or([
      f.date('nextAttemptAt').empty(),
      f.date('nextAttemptAt').notAfter(new Date()),
    ]),
  ]);
}

/** Mail not gone into a ticket: waiting, or ignored other than a support mailbox's own sent copy. */
function undecided(f: FilterBuilder): FilterNode {
  return f.or([
    f.string('state').eq('pending'),
    f.string('state').eq('retry'),
    f.and([
      f.string('state').eq('ignored'),
      f.or([f.string('reason').empty(), f.string('reason').ne('MAIL_SENT')]),
    ]),
  ]);
}
/**
 * Whether a message is in the trash or spam. Anywhere else it is also listed does not keep it: a deletion over IMAP
 * copies the message to the trash at once, while Mail drops its old place only when a whole synchronization run ends,
 * which can be long after.
 */
function inDiscarded(
  message: Pick<MailMessage, 'folderIds'>,
  discarded: ReadonlySet<string>,
): boolean {
  return message.folderIds.some((id) => discarded.has(id));
}
// How many bodies Mail left out (too large to synchronize) one check loads in full.
const BODY_LOADS_PER_CHECK = 1;
const pause = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms).unref?.());
export function json<T>(value: unknown): T {
  return (typeof value === 'string' ? JSON.parse(value) : value) as T;
}
export function mailError(
  reason: string,
  status:
    | 'FAILED_PRECONDITION'
    | 'NOT_FOUND'
    | 'ALREADY_EXISTS'
    | 'INVALID_ARGUMENT' = 'FAILED_PRECONDITION',
): ApiError {
  return new ApiError({ status, domain: 'support', reason, message: reason });
}

/** What Mail's service refuses as things stand (a run already over, an inactive account), said as a refusal of ours. */
function refusedByMail(error: unknown): never {
  const { status, reason } = (error ?? {}) as Record<string, unknown>;
  if (status === 'FAILED_PRECONDITION' && typeof reason === 'string')
    throw mailError(reason);
  throw error;
}
export interface MailboxInput {
  serviceUserId: string;
  accountId: string;
  identityId: string;
  displayName: string;
  enabled: boolean;
  serviceId: string | null;
  priority: Priority;
  tagIds: string[];
  acknowledge: boolean;
  /** The acknowledgement by language; a language left out is as shipped. */
  acks: Partial<Record<AckLanguage, string>>;
  ignoredSenders: string[];
}

/** The application stores business associations only. Mail owns credentials, synchronization and its sending outbox. */
export class SupportMailService {
  constructor(
    readonly database: DatabaseManager,
    readonly runtime: () => LifecycleRuntime,
    readonly mail: MailService,
    readonly files: ServerFileRepositoryManager,
  ) {}

  /**
   * The language a ticket's customer reads, to send its acknowledgement in: the agents' (`SupportAgentService`), set by
   * their provider, since they depend on this service and not the other way round. Absent, or null, it goes in
   * English.
   */
  private acknowledgementLanguage?: (
    ticketId: string,
  ) => Promise<string | null>;

  languageAcknowledgementsWith(
    language: (ticketId: string) => Promise<string | null>,
  ): void {
    this.acknowledgementLanguage = language;
  }

  /** An acknowledgement's texts, by language: the web form's or a mailbox's. */
  private async acknowledgementTexts(
    connection: DatabaseConnection,
    form: boolean,
    mailbox: Row,
  ) {
    if (!form)
      return completeAcks('mail', mailbox.acks, legacyAck(mailbox.ack));
    const values = (await readSetting(connection, 'webForm')).values;
    return completeAcks('webForm', values.acks, legacyAck(values.ack));
  }

  /**
   * The text an acknowledgement goes in until the customer's language is known: the English one, as a customer whose
   * language cannot be told is likelier to read English than the team's own.
   */
  private async fallbackAcknowledgement(
    connection: DatabaseConnection,
    form: boolean,
    mailbox: Row,
  ): Promise<string> {
    return (await this.acknowledgementTexts(connection, form, mailbox))[
      'en-US'
    ];
  }

  /**
   * The acknowledgement in the customer's language, as kept for it, picked as the mail is put together: the text
   * recorded with it (`fallback`, the English one) when that language is not known in time or is none of the twelve. Never
   * translated as it is sent.
   */
  private async acknowledgementText(
    ticket: Row,
    form: boolean,
    mailbox: Row,
    fallback: string,
  ): Promise<string> {
    if (!this.acknowledgementLanguage) return fallback;
    let tag: string | null;
    try {
      tag = await this.acknowledgementLanguage(str(ticket.id));
    } catch {
      return fallback;
    }
    const language = ackLanguageOf(tag);
    if (!language) return fallback;
    const texts = await this.acknowledgementTexts(this.root(), form, mailbox);
    return texts[language].replaceAll('{{number}}', str(ticket.number));
  }

  async drain(): Promise<void> {
    await Promise.allSettled([
      ...this.consuming.values(),
      ...this.submitting.values(),
    ]);
  }
  private root() {
    return this.database.connection();
  }
  async mailbox(id: string, connection = this.root()): Promise<Row> {
    const row = await connection
      .repository('supportMailboxes')
      .findOne({ filter: { id } });
    if (!row) throw mailError('MAILBOX_NOT_FOUND', 'NOT_FOUND');
    return row;
  }
  async serviceActor(userId: string): Promise<string> {
    const user = await this.root()
      .repository('user')
      .findOne({ filter: { id: userId } });
    if (!user || user.kind !== 'service' || user.disabledAt || user.deletedAt)
      throw mailError('MAIL_SERVICE_USER_REQUIRED', 'INVALID_ARGUMENT');
    return str(user.id);
  }
  async prepareMailbox(input: MailboxInput, id?: string) {
    const previous = id ? await this.mailbox(id) : undefined;
    if (
      previous &&
      (previous.accountId !== input.accountId ||
        previous.serviceUserId !== input.serviceUserId)
    )
      throw mailError('MAIL_ACCOUNT_IMMUTABLE');
    // An administrator must still be able to disable an unavailable account or a disabled service identity.
    if (previous && !input.enabled)
      return {
        ...input,
        acks: ownAcks('mail', input.acks),
        address: str(previous.address),
        cursor: str(previous.cursor) || null,
        enabledAt: previous.enabledAt
          ? new Date(str(previous.enabledAt))
          : null,
        updatedAt: new Date(),
        syncError: str(previous.syncError) || null,
      };

    // The demo's mailbox has no account to check; what can change on it is what makes tickets.
    const demo = previous ? await this.isDemoMailbox(str(previous.id)) : false;
    if (!demo) await this.serviceActor(input.serviceUserId);
    const ctx = { actorId: input.serviceUserId };
    const account = demo
      ? { address: str(previous!.address) }
      : await this.liveAccount(ctx, input);
    if (
      input.serviceId &&
      !(await this.root()
        .repository('services')
        .exists({ filter: { id: input.serviceId, enabled: true } }))
    )
      throw mailError('MAIL_SERVICE_INVALID', 'INVALID_ARGUMENT');
    for (const tagId of input.tagIds)
      if (
        !(await this.root()
          .repository('tags')
          .exists({ filter: { id: tagId, enabled: true } }))
      )
        throw mailError('MAIL_TAG_INVALID', 'INVALID_ARGUMENT');
    let cursor = previous?.cursor ? str(previous.cursor) : null;
    let enabledAt = previous?.enabledAt
      ? new Date(str(previous.enabledAt))
      : null;
    if (input.enabled && !previous?.enabled) {
      cursor = null;
      enabledAt = new Date();
    }
    return {
      ...input,
      acks: ownAcks('mail', input.acks),
      ignoredSenders: [...new Set(input.ignoredSenders)],
      address: address(account.address),
      cursor,
      enabledAt,
      updatedAt: new Date(),
      syncError: null,
    };
  }

  /** The Mail account a mailbox connects through, checked to be the service account's and able to send. */
  private async liveAccount(
    ctx: { actorId: string },
    input: MailboxInput,
  ): Promise<{ address: string }> {
    const account = (await this.mail.listAccounts(ctx)).find(
      (a) => a.id === input.accountId,
    );
    // Mail refuses to list the identities of an account that is not there with a bare error.
    const identity = account
      ? (await this.mail.listIdentities(ctx, input.accountId)).find(
          (i) => i.id === input.identityId && i.canSend,
        )
      : undefined;
    if (
      !account ||
      account.userId !== input.serviceUserId ||
      !identity ||
      address(identity.address) !== address(account.address)
    )
      throw mailError('MAIL_ACCOUNT_INVALID', 'INVALID_ARGUMENT');
    if (input.enabled && account.status !== 'active')
      throw mailError('MAIL_ACCOUNT_INACTIVE');
    return account;
  }

  async syncMailboxIdentity(id: string): Promise<void> {
    // The demo's mailbox has no identity at Mail: its sender name is only its own.
    if (await this.isDemoMailbox(id)) return;
    const row = await this.mailbox(id);
    await this.mail.updateIdentity(
      { actorId: str(row.serviceUserId) },
      {
        accountId: str(row.accountId),
        identityId: str(row.identityId),
        displayName: str(row.displayName),
      },
    );
  }

  /**
   * A mailbox the demo dataset created (`server/support/demo/mail.ts`): no Mail account is behind it, so it is never
   * synchronized, its mail is read from what was stored, and what it sends is recorded as accepted without sending.
   */
  async isDemoMailbox(id: string): Promise<boolean> {
    const row = await this.root()
      .query.selectFrom('supportDemoRecords')
      .select('id')
      .where('collection', '=', 'supportMailboxes')
      .where('recordId', '=', id)
      .executeTakeFirst();
    return Boolean(row);
  }
  /** The message as Mail has it now; nothing for the demo's mailbox, whose mail is only what was stored. */
  private async freshMessage(
    mailbox: Row,
    messageId: string,
  ): Promise<MailMessage | null | undefined> {
    if (await this.isDemoMailbox(str(mailbox.id))) return null;
    return this.mail.getMessage(
      { actorId: str(mailbox.serviceUserId) },
      str(mailbox.accountId),
      messageId,
    );
  }
  /**
   * The message with its body, for what a person asks for (a retry, a claim, a restore): Mail's synchronization leaves a
   * large body (or one it failed to read) undownloaded and never loads it again by itself, so it is loaded here, as the
   * mailbox's service user, without the background size limit.
   */
  private async loadedMessage(
    mailbox: Row,
    messageId: string,
  ): Promise<MailMessage | null | undefined> {
    const message = await this.freshMessage(mailbox, messageId);
    if (!message?.contentStatus || message.contentStatus === 'complete')
      return message;
    return this.mail.retryMessageContent(
      { actorId: str(mailbox.serviceUserId) },
      str(mailbox.accountId),
      messageId,
    );
  }
  /** One public keyset page per enabled mailbox each check; completed scans restart at the newest message. */
  private readonly submitting = new Map<string, Promise<void>>();
  private readonly consuming = new Map<string, Promise<void>>();
  async poll(accountId?: string): Promise<void> {
    const rows = await this.root()
      .repository('supportMailboxes')
      .findMany({
        filter: { enabled: true, ...(accountId ? { accountId } : {}) },
      });
    let failure: unknown;
    for (const row of rows) {
      const id = str(row.id);
      // The demo's mailbox has no account to synchronize: its mail is the dataset's.
      if (await this.isDemoMailbox(id)) continue;
      let running = this.consuming.get(id);
      if (!running) {
        running = this.consume(row).finally(() => {
          this.consuming.delete(id);
        });
        this.consuming.set(id, running);
      }
      try {
        await running;
      } catch (error) {
        failure = error;
      }
    }
    if (failure)
      throw failure instanceof Error
        ? failure
        : new Error('Mail consumption failed.', { cause: failure });
  }
  /** Until Mail's synchronization run is over, or SYNC_WAIT_MS has passed, or its state cannot be read. */
  private async synchronized(
    ctx: { actorId: string },
    run: { id: string; status: string } | undefined,
  ): Promise<void> {
    const until = Date.now() + SYNC_WAIT_MS;
    let current = run;
    while (
      current &&
      (current.status === 'pending' || current.status === 'running') &&
      Date.now() < until
    ) {
      await pause(SYNC_CHECK_MS);
      try {
        current = await this.mail.getSyncRun(ctx, current.id);
      } catch {
        return;
      }
    }
  }
  /** The mailbox's trash and spam folders, as a message's `folderIds` name them: by the provider's folder id. */
  private async discardedFolders(
    ctx: { actorId: string },
    accountId: string,
  ): Promise<ReadonlySet<string>> {
    const folders = await this.mail.listFolders(ctx, accountId);
    return new Set(
      folders
        .filter((folder) => folder.type === 'trash' || folder.type === 'junk')
        .map((folder) => folder.providerFolderId),
    );
  }
  /**
   * Waiting or ignored mail deleted in the mailbox, or moved to its trash or spam: someone decided about it there, so
   * it leaves pending mail, record and all. Nothing went into a ticket yet, and should the mail come back to the inbox,
   * the next check takes it in as new: filtered again if it is automatic, waiting again otherwise. The mailbox's own
   * sent copies stay, since replies are mapped through them. A message Mail cannot be asked about now is left as it is.
   */
  private async dropDiscarded(
    mailbox: Row,
    ctx: { actorId: string },
    accountId: string,
    discarded: ReadonlySet<string>,
  ): Promise<void> {
    const waiting = await this.root()
      .repository('supportMailMessages')
      .findMany({
        filter: (f) =>
          f.and([f.string('mailboxId').eq(str(mailbox.id)), undecided(f)]),
        select: (s) => s.fields('id', 'messageId'),
        // The latest first: what someone may just have deleted.
        sort: (s) => [s.field('createdAt').desc(), s.field('id').desc()],
        limit: 200,
      });
    for (const row of waiting) {
      let message: MailMessage | undefined;
      try {
        message = await this.mail.getMessage(
          ctx,
          accountId,
          str(row.messageId),
        );
      } catch {
        continue;
      }
      if (message && !inDiscarded(message, discarded)) continue;
      await this.root()
        .repository('supportMailMessages')
        .deleteMany({
          filter: (f) => f.and([f.string('id').eq(str(row.id)), undecided(f)]),
        });
    }
  }
  private async consume(mailbox: Row): Promise<void> {
    try {
      const ctx = { actorId: str(mailbox.serviceUserId) };
      const accountId = str(mailbox.accountId);
      // Mail owns provider synchronization and coalesces requests with its active run.
      const run = await this.mail.startSync(ctx, {
        accountId,
        mode: 'incremental',
      });
      await this.synchronized(ctx, run);
      // Mail in the trash or among spam was set aside in the mailbox: it is neither taken in nor kept waiting.
      const discarded = await this.discardedFolders(ctx, accountId);
      await this.dropDiscarded(mailbox, ctx, accountId, discarded);
      const page = await this.mail.listMessages(ctx, {
        accountIds: [accountId],
        cursor: str(mailbox.cursor) || undefined,
        limit: 100,
      });
      const boundary = new Date(str(mailbox.enabledAt)).getTime();
      await this.submitDue('mailboxId', str(mailbox.id));
      const known = page.items.length
        ? await this.root()
            .repository('supportMailMessages')
            .findMany({
              filter: (f) =>
                f.and([
                  f.string('mailboxId').eq(str(mailbox.id)),
                  f.or(
                    page.items.map((m) => f.string('dedupKey').eq(this.key(m))),
                  ),
                ]),
            })
        : [];
      const completed = new Set(
        known
          .filter(
            // A reply whose thread was not found is looked at again only while it waits, not once ignored.
            (r) =>
              r.state !== 'retry' &&
              !(r.state === 'pending' && r.reason === 'MAIL_THREAD_NOT_FOUND'),
          )
          .map((r) => str(r.dedupKey)),
      );
      const seen = new Set(known.map((r) => str(r.dedupKey)));
      // Bodies Mail left out, loaded in full before processing: one each check, to bound the memory a check uses.
      let loads = BODY_LOADS_PER_CHECK;
      // Public lists sort newest first. Process each page oldest first so header-linked replies
      // on that page can find their original message. Cross-page unresolved threads remain pending.
      for (const summary of [...page.items].reverse()) {
        const at = Date.parse(summary.receivedAt ?? summary.sentAt ?? '');
        // beta.21 exposes provider dates, not local insertion order: pre-enable and undated mail is excluded.
        if (
          !Number.isFinite(at) ||
          at < boundary ||
          summary.draft ||
          completed.has(this.key(summary)) ||
          inDiscarded(summary, discarded)
        )
          continue;
        try {
          let message = await this.mail.getMessage(ctx, accountId, summary.id);
          if (!message) continue;
          // Mail's synchronization leaves a large body (or one it could not read) out and never loads it by itself.
          // Mail seen for the first time has it loaded here; one whose load already failed waits in pending mail for
          // a person's retry. Beyond this check's loads, it is left for the next check rather than set aside.
          if (
            message.contentStatus &&
            message.contentStatus !== 'complete' &&
            !seen.has(this.key(summary))
          ) {
            if (!loads) continue;
            loads -= 1;
            try {
              message = await this.mail.retryMessageContent(
                ctx,
                accountId,
                summary.id,
              );
            } catch {
              // Recorded as incomplete below.
            }
          }
          await this.ingest(mailbox, {
            message,
            ready:
              !message.contentStatus || message.contentStatus === 'complete',
          });
        } catch (error) {
          // One bad message must not prevent its neighbours from being consumed. Retain a durable,
          // individually reachable retry even when public detail loading failed before ingest.
          const message = {
            ...summary,
            references: [],
            replyTo: [],
            attachments: [],
          };
          const reason =
            error instanceof ApiError ? error.reason : 'MAIL_PROCESSING_FAILED';
          await this.root()
            .repository('supportMailMessages')
            .upsertOne({
              filter: {
                mailboxId: str(mailbox.id),
                dedupKey: this.key(summary),
              },
              create: {
                id: randomUUID(),
                mailboxId: str(mailbox.id),
                dedupKey: this.key(summary),
                messageId: summary.id,
                internetMessageId:
                  normalizeMessageId(summary.internetMessageId) || null,
                state: 'retry',
                reason,
                snapshot: { message, ready: false },
                searchText: mailSearchText(message),
                createdAt: new Date(),
              },
              update: { reason },
            });
        }
      }
      const last = page.items.at(-1);
      const oldest = Date.parse(last?.receivedAt ?? last?.sentAt ?? '');
      // Restart the date-bounded scan instead of treating a page cursor as an append-only feed.
      // This also revisits late-synced eligible mail and deferred bodies on subsequent cycles.
      const nextCursor = oldest < boundary ? null : (page.nextCursor ?? null);
      if (nextCursor !== mailbox.cursor || mailbox.syncError)
        await this.root()
          .repository('supportMailboxes')
          .updateOne({
            filter: (f) =>
              f.and([
                f.string('id').eq(str(mailbox.id)),
                f.date('enabledAt').notBefore(new Date(str(mailbox.enabledAt))),
                f.date('enabledAt').notAfter(new Date(str(mailbox.enabledAt))),
              ]),
            values: { cursor: nextCursor, syncError: null },
          });
    } catch (error) {
      const reason =
        error instanceof ApiError ? error.reason : 'MAIL_SYNC_FAILED';
      if (mailbox.syncError !== reason)
        await this.root()
          .repository('supportMailboxes')
          .updateOne({
            filter: { id: str(mailbox.id) },
            values: { syncError: reason },
          });
      throw error;
    }
  }
  private key(
    message: Pick<MailMessage, 'internetMessageId' | 'providerMessageId'>,
  ) {
    return mailDedupKey(message);
  }
  private async contact(
    email: string,
    connection: DatabaseConnection,
  ): Promise<Row | undefined> {
    // SQL lower(), rather than walking the contact table; duplicate addresses deliberately require a person to choose.
    const rows = await connection.query
      .selectFrom('contacts')
      .selectAll()
      .where((eb) => eb(eb.fn.lower('email'), '=', address(email)))
      .limit(2)
      .execute();
    return rows.length === 1 ? rows[0] : undefined;
  }
  /** Whether any contact has this address, however many: the ignore list never sets a contact's mail aside. */
  private async isContact(
    email: string,
    connection = this.root(),
  ): Promise<boolean> {
    const rows = await connection.query
      .selectFrom('contacts')
      .select('id')
      .where((eb) => eb(eb.fn.lower('email'), '=', address(email)))
      .limit(1)
      .execute();
    return rows.length > 0;
  }
  ignoredSenders(mailbox: Row): string[] {
    return json<string[] | null>(mailbox.ignoredSenders) ?? [];
  }
  /**
   * Ignoring a mail, a person may have its mailbox ignore its sender from now on: its address, or its domain. That
   * sender's other mail still waiting as from an unknown sender is set aside with it; the number of those is returned.
   * A contact's address is never added.
   */
  async ignoreSender(
    connection: DatabaseConnection,
    row: Row,
    by: 'address' | 'domain',
  ): Promise<{ rule: string; ignored: number } | undefined> {
    const sender = address(
      json<IncomingMail>(row.snapshot).message.from?.address ?? '',
    );
    const at = sender.lastIndexOf('@');
    if (at < 1) return undefined;
    const rule = by === 'domain' ? sender.slice(at) : sender;
    if (
      !IGNORED_SENDER.test(rule) ||
      (await this.isContact(sender, connection))
    )
      return undefined;
    const mailbox = await this.mailbox(str(row.mailboxId), connection);
    const rules = this.ignoredSenders(mailbox);
    if (!rules.includes(rule))
      await connection.repository('supportMailboxes').updateOne({
        filter: { id: str(mailbox.id) },
        values: { ignoredSenders: [...rules, rule], updatedAt: new Date() },
      });
    const waiting = await connection
      .repository('supportMailMessages')
      .findMany({
        filter: (f) =>
          f.and([
            f.string('mailboxId').eq(str(mailbox.id)),
            f.string('id').ne(str(row.id)),
            f.string('state').eq('pending'),
            f.string('reason').eq('MAIL_SENDER_UNKNOWN'),
          ]),
        limit: 500,
      });
    const same = waiting.filter((other) =>
      ignoredSenderRule(
        [rule],
        json<IncomingMail>(other.snapshot).message.from?.address ?? '',
      ),
    );
    for (const other of same)
      await connection.repository('supportMailMessages').updateMany({
        filter: (f) =>
          f.and([
            f.string('id').eq(str(other.id)),
            f.string('state').eq('pending'),
          ]),
        values: {
          state: 'ignored',
          reason: 'MAIL_SENDER_IGNORED',
          ignoredAt: new Date(),
        },
      });
    return { rule, ignored: same.length };
  }
  private async canonical(
    connection: DatabaseConnection,
    id: string,
  ): Promise<Row | undefined> {
    const visited = new Set<string>();
    while (!visited.has(id)) {
      visited.add(id);
      const ticket = await connection
        .repository('tickets')
        .findOne({ filter: { id } });
      if (!ticket || !ticket.mergedIntoId) return ticket;
      id = str(ticket.mergedIntoId);
    }
    throw mailError('MAIL_MERGE_CYCLE');
  }
  private async target(
    connection: DatabaseConnection,
    mailbox: Row,
    message: MailMessage,
    contact: Row,
    // Of the tickets a conflicting thread names, the one a person chose.
    chosen?: string,
  ): Promise<{
    ticket?: Row;
    reason?: string;
    candidates?: Row[];
    /** The merged ticket the mail answered, when it was taken to the ticket that one went into. */
    repliedOn?: Row;
  }> {
    // Each ticket named, and how: the mail answers one of its messages (In-Reply-To), has one in the thread's earlier
    // mail (References), or carries its number in the subject.
    const candidates = new Map<string, Set<Via>>();
    const name = (id: string, via: Via) =>
      candidates.set(id, (candidates.get(id) ?? new Set()).add(via));
    const refs = [
      ...message.references,
      ...(message.inReplyTo ? [message.inReplyTo] : []),
    ]
      .map(normalizeMessageId)
      .filter(Boolean);
    if (refs.length) {
      const links = await connection
        .repository('supportMailMessages')
        .findMany({
          filter: (f) =>
            f.and([
              f.string('mailboxId').eq(str(mailbox.id)),
              f.or(
                refs.map((ref) =>
                  f
                    .string('dedupKey')
                    .eq(
                      createHash('sha256').update(`mid:${ref}`).digest('hex'),
                    ),
                ),
              ),
            ]),
        });
      const answered = normalizeMessageId(message.inReplyTo ?? undefined);
      const replyKey = answered
        ? createHash('sha256').update(`mid:${answered}`).digest('hex')
        : null;
      for (const link of links)
        if (link.ticketId)
          name(
            str(link.ticketId),
            link.dedupKey === replyKey ? 'reply' : 'thread',
          );
    }
    const number = message.subject.match(/\[#(\d+)\]/)?.[1];
    if (number) {
      const ticket = await connection
        .repository('tickets')
        .findOne({ filter: { number: Number(number) } });
      if (ticket) name(str(ticket.id), 'subject');
      // A number naming no ticket (edited or mistyped by the customer) gives way to the thread headers,
      // which the mail client sets; with nothing in them, the mail waits.
      else if (!candidates.size) return { reason: 'MAIL_THREAD_NOT_FOUND' };
    }
    // Merged tickets count as the ticket they went into, named however any of theirs was.
    const resolved = new Map<string, Row>();
    const named = new Map<string, Set<Via>>();
    // Which merged ticket each was named through, for its message to say where it was written.
    const through = new Map<string, string>();
    for (const [id, via] of candidates) {
      const ticket = await this.canonical(connection, id);
      if (!ticket) continue;
      const key = str(ticket.id);
      if (key !== id && !through.has(key)) through.set(key, id);
      resolved.set(key, ticket);
      named.set(key, new Set([...(named.get(key) ?? []), ...via]));
    }
    // Several tickets named (the subject's number and the replied-to mail disagree): the mail waits for a person to
    // choose one of them, which is then taken as if it were the only one.
    if (resolved.size > 1 && !(chosen && resolved.has(chosen)))
      return {
        reason: 'MAIL_THREAD_CONFLICT',
        candidates: [...resolved.entries()].map(([key, ticket]) => ({
          ...ticket,
          via: [...(named.get(key) ?? [])],
        })),
      };
    const ticket = chosen ? resolved.get(chosen) : [...resolved.values()][0];
    if (!ticket) return refs.length ? { reason: 'MAIL_THREAD_NOT_FOUND' } : {};
    const belongs =
      ticket.contactId === contact.id ||
      (await connection.repository('supportMailFollowers').exists({
        filter: { ticketId: str(ticket.id), contactId: str(contact.id) },
      }));
    const hasMailbox = await connection
      .repository('supportMailThreads')
      .exists({
        filter: { ticketId: str(ticket.id), mailboxId: str(mailbox.id) },
      });
    // Refused, the ticket is still named: a person may add the sender to it (`claim`'s `thread: 'join'`).
    const mergedId = through.get(str(ticket.id));
    const repliedOn = mergedId
      ? await connection
          .repository('tickets')
          .findOne({ filter: { id: mergedId } })
      : undefined;
    return belongs && hasMailbox
      ? { ticket, ...(repliedOn ? { repliedOn } : {}) }
      : { ticket, reason: 'MAIL_THREAD_FORBIDDEN' };
  }
  /** The tickets a mail's thread names when they disagree (`MAIL_THREAD_CONFLICT`), for a person to choose from. */
  async threadTickets(mailboxId: string, message: MailMessage): Promise<Row[]> {
    const connection = this.root();
    const mailbox = await this.mailbox(mailboxId, connection);
    // The contact is looked at only once a single ticket is named. By number, so they are listed alike each time.
    return (
      (await this.target(connection, mailbox, message, {})).candidates ?? []
    ).sort((a, b) => Number(a.number) - Number(b.number));
  }
  private async ingest(
    mailbox: Row,
    item: IncomingMail,
    // A person asked for it: mail the automatic filter set aside is processed like any other.
    options: { unfiltered?: boolean } = {},
  ): Promise<void> {
    const { message } = item;
    if (message.accountId !== mailbox.accountId)
      throw mailError('MAIL_ACCOUNT_MISMATCH');
    const dedupKey = this.key(message);
    const previous = await this.root()
      .repository('supportMailMessages')
      .findOne({ filter: { mailboxId: str(mailbox.id), dedupKey } });
    if (
      previous?.state === 'pending' &&
      previous.reason === 'MAIL_THREAD_NOT_FOUND'
    ) {
      await this.root()
        .repository('supportMailMessages')
        .updateOne({
          filter: { id: str(previous.id) },
          values: { state: 'retry' },
        });
      previous.state = 'retry';
    }
    if (previous && previous.state !== 'retry') {
      if (previous.ticketId) await this.submitTicket(str(previous.ticketId));
      return;
    }
    const own = await this.root()
      .repository('supportMailboxes')
      .findMany({ select: (s) => s.fields('address') });
    const sender = address(message.from?.address ?? '');
    // Outgoing changes fill Message-ID mappings for replies to the actual provider-generated header.
    let delivery = await this.root()
      .repository('supportMailDeliveries')
      .findOne({
        filter: {
          mailboxId: str(mailbox.id),
          providerMessageId: message.providerMessageId,
        },
      });
    if (!delivery && own.some((row) => address(str(row.address)) === sender)) {
      // Queued submissions acquire provider IDs after sendMessage returns. Resolve the public history before
      // filtering our sent copy, so a header-only customer reply can find its ticket without the subject marker.
      for (let offset = 0; offset < 1000 && !delivery; offset += 100) {
        const page = await this.mail.listSubmissionsPage(
          { actorId: str(mailbox.serviceUserId) },
          false,
          offset,
          false,
          100,
        );
        const submitted = page.items.find(
          (entry) => entry.providerMessageId === message.providerMessageId,
        );
        if (submitted)
          delivery = await this.root()
            .repository('supportMailDeliveries')
            .findOne({
              filter: {
                mailboxId: str(mailbox.id),
                submissionId: submitted.id,
              },
            });
        if (offset + 100 >= page.total) break;
      }
    }
    // A support mailbox's own sent copy is not mail that came in: it only maps replies, and is listed nowhere.
    const sent = own.some((row) => address(str(row.address)) === sender);
    const automatic = !options.unfiltered && automaticMail(message);
    // A sender the mailbox ignores, unless a contact: a customer's mail always reaches support.
    const listed =
      !options.unfiltered &&
      !sent &&
      !automatic &&
      Boolean(sender) &&
      Boolean(ignoredSenderRule(this.ignoredSenders(mailbox), sender)) &&
      !(await this.isContact(sender));
    const filtered = (!options.unfiltered && (sent || automatic)) || listed;
    const reason = sent
      ? 'MAIL_SENT'
      : listed
        ? 'MAIL_SENDER_IGNORED'
        : filtered
          ? 'MAIL_FILTERED'
          : null;
    const id = previous ? str(previous.id) : randomUUID();
    if (!previous)
      await this.root()
        .repository('supportMailMessages')
        .createOne({
          values: {
            id,
            mailboxId: str(mailbox.id),
            dedupKey,
            messageId: message.id,
            internetMessageId:
              normalizeMessageId(message.internetMessageId) || null,
            state: delivery ? 'processed' : filtered ? 'ignored' : 'retry',
            reason: delivery || filtered ? reason : null,
            ignoredAt: !delivery && filtered ? new Date() : null,
            snapshot: { ...item },
            searchText: mailSearchText(item.message),
            ticketId: delivery?.ticketId ?? null,
            entryId: delivery?.entryId ?? null,
            createdAt: new Date(),
          },
        });
    if (previous && (delivery || filtered)) {
      await this.root()
        .repository('supportMailMessages')
        .updateOne({
          filter: { id },
          values: {
            state: delivery ? 'processed' : 'ignored',
            reason,
            ignoredAt: delivery ? null : new Date(),
            ticketId: delivery?.ticketId ?? null,
            entryId: delivery?.entryId ?? null,
            snapshot: { ...item },
          },
        });
      return;
    }
    if (!item.ready && !filtered && !delivery) {
      await this.root()
        .repository('supportMailMessages')
        .updateOne({
          filter: { id },
          values: {
            state: 'retry',
            reason: 'MAIL_CONTENT_INCOMPLETE',
            snapshot: { ...item },
          },
        });
      return;
    }
    try {
      const files =
        delivery || filtered
          ? NO_FILES
          : await this.downloadIncoming(mailbox, message);
      await this.database.transaction(async (connection) => {
        const currentMailbox = await this.mailbox(str(mailbox.id), connection);
        if (!currentMailbox.enabled) throw mailError('MAILBOX_DISABLED');
        const claimed = await connection
          .repository('supportMailMessages')
          .updateMany({
            filter: { id, state: 'retry' },
            values: { state: 'processing' },
          });
        if (!claimed.updatedCount) return;
        if (previous)
          await connection
            .repository('supportMailMessages')
            .updateOne({ filter: { id }, values: { snapshot: { ...item } } });
        if (delivery || filtered) return;
        const contact = sender
          ? await this.contact(sender, connection)
          : undefined;
        if (!contact) {
          await connection.repository('supportMailMessages').updateOne({
            filter: { id },
            values: { state: 'pending', reason: 'MAIL_SENDER_UNKNOWN' },
          });
          return;
        }
        const target = await this.target(connection, mailbox, message, contact);
        if (target.reason) {
          await connection.repository('supportMailMessages').updateOne({
            filter: { id },
            values: {
              state: 'pending',
              reason: target.reason,
              // The ticket it replies to, when it names one it may not join on its own.
              ticketId: target.ticket ? str(target.ticket.id) : null,
            },
          });
          return;
        }
        await this.convert(
          connection,
          mailbox,
          id,
          item,
          contact,
          target.ticket,
          files,
          null,
          undefined,
          null,
          false,
          target.repliedOn,
        );
      });
    } catch (error) {
      await this.root()
        .repository('supportMailMessages')
        .updateOne({
          filter: { id },
          values: {
            reason:
              error instanceof ApiError
                ? error.reason
                : 'MAIL_PROCESSING_FAILED',
          },
        });
      throw error;
    }
    const recorded = await this.root()
      .repository('supportMailMessages')
      .findOne({ filter: { id } });
    if (recorded?.ticketId) await this.submitTicket(str(recorded.ticketId));
  }
  private async followers(
    connection: DatabaseConnection,
    ticketId: string,
    message: MailMessage,
  ) {
    const own = await connection
      .repository('supportMailboxes')
      .findMany({ select: (s) => s.fields('address') });
    for (const cc of message.cc) {
      if (own.some((row) => address(str(row.address)) === address(cc.address)))
        continue;
      const contact = await this.contact(cc.address, connection);
      if (!contact || !contact.employed) continue;
      if (
        !(await connection
          .repository('supportMailFollowers')
          .exists({ filter: { ticketId, contactId: str(contact.id) } }))
      )
        await connection.repository('supportMailFollowers').createOne({
          values: { id: randomUUID(), ticketId, contactId: str(contact.id) },
        });
    }
  }
  /**
   * A mail's attachments, fetched for its ticket. One the upload policy refuses is left out rather than refusing the
   * whole mail, as a customer's mail is still theirs to be answered: what it is called and why it was left out goes
   * with the ticket. A type or size the policy refuses by name or declared size is not even fetched.
   */
  private async downloadIncoming(
    mailbox: Row,
    message: MailMessage,
  ): Promise<IncomingFiles> {
    const policy = UPLOAD_POLICY;
    const cap = policy.maxFileSizeMb * 1024 * 1024;
    const planned = refusedByPolicy(message.attachments, policy);
    // Each attachment is a connection of its own to the provider, seconds apart from the server: a few at a time.
    const fetched = await mapLimited(
      message.attachments,
      ATTACHMENT_FETCHES,
      async (attachment): Promise<File | RefusedFile> => {
        const name = str(attachment.fileName) || str(attachment.id);
        const reason = planned.get(attachment.id);
        if (reason) return { name, reason };
        const content = await this.mail.getAttachment(
          { actorId: str(mailbox.serviceUserId) },
          str(mailbox.accountId),
          message.id,
          attachment.id,
        );
        const chunks: Uint8Array[] = [];
        let size = 0;
        const reader = content.stream.getReader();
        try {
          while (true) {
            const part = await reader.read();
            if (part.done) break;
            size += part.value.byteLength;
            if (size > cap) break;
            chunks.push(part.value);
          }
        } finally {
          await reader.cancel();
          reader.releaseLock();
        }
        if (size > cap) return { name, reason: 'FILE_TOO_LARGE' };
        return new File([Buffer.concat(chunks)], content.fileName, {
          type: content.contentType,
        });
      },
    );
    const files = fetched.filter((item): item is File => item instanceof File);
    const refused = fetched.filter(
      (item): item is RefusedFile => !(item instanceof File),
    );
    return { files, refused };
  }
  private async incomingFiles(
    connection: DatabaseConnection,
    mailbox: Row,
    files: readonly File[],
    entryId: string,
  ): Promise<RefusedFile[]> {
    const policy = UPLOAD_POLICY;
    const refused: RefusedFile[] = [];
    for (const file of files) {
      const repository = this.files.repository(FILES_COLLECTION, {
        transaction: connection,
        disk: FILES_DISK,
        accessPath: FILES_ACCESS_PATH,
        policy: {
          read: true,
          create: {
            scope: true,
            defaults: { uploadedById: str(mailbox.serviceUserId) },
          },
          update: false,
          delete: false,
        },
      });
      const { record } = await repository.uploadOne({
        file,
      });
      const refusal = await uploadRefusal(record as unknown as Row, policy);
      if (refusal) {
        await deleteFiles(connection, [record as unknown as Row]);
        refused.push({
          name: file.name,
          reason: refusal.reason as RefusedFile['reason'],
        });
        continue;
      }
      // The type is the server's, from the extension, not what the mail said.
      await connection.repository(FILES_COLLECTION).updateOne({
        filter: { id: record.id },
        values: {
          ownerType: 'ticketEntry',
          ownerId: entryId,
          attachedAt: new Date(),
          mimeType: servedMimeType(str((record as unknown as Row).ext)),
        },
      });
    }
    return refused;
  }
  private async convert(
    connection: DatabaseConnection,
    mailbox: Row,
    id: string,
    item: IncomingMail,
    contact: Row,
    existing?: Row,
    incoming: IncomingFiles = NO_FILES,
    // Who turned it into a ticket by hand; nobody when it went in on its own.
    claimedById: string | null = null,
    // The title they gave the new ticket, in place of the subject.
    title?: string,
    // Whom they gave the new ticket to; nobody yet when they did not say.
    ownerId: string | null = null,
    // A person chose to add it to its finished ticket: reopened even past the reopening period, which limits only the
    // customer's own reply, as a person may reopen any ticket.
    reopenAnyway = false,
    // The merged ticket it answered, which the message says it was written on.
    repliedOn?: Row,
  ) {
    const company = await connection
      .repository('companies')
      .findOne({ filter: { id: str(contact.companyId), status: 'active' } });
    if (!company || !contact.employed) {
      await connection.repository('supportMailMessages').updateOne({
        filter: { id },
        values: { state: 'pending', reason: 'MAIL_CONTACT_INACTIVE' },
      });
      return;
    }
    const now = new Date();
    const actorId = str(mailbox.serviceUserId);
    const runtime = this.runtime();
    // A reply joining its ticket keeps what is new in it; a mail opening a ticket keeps all it says, a forwarded mail
    // being the very question.
    const body = existing
      ? shownReplyBody(item.message)
      : { ...shownMailBody(item.message), quoteHidden: false };
    let ticket = existing;
    // A reply to a finished ticket reopens it within the reopening period, closed (by itself after no reply, say) or
    // resolved alike, as a reply in the portal or a chat does; past the period it waits for a person.
    if (ticket?.status === 'done') {
      const parameters = (await runtime.resolveParameters(TICKET_LIFECYCLE, {
        record: ticket as never,
        transactionHandle: connection,
        purpose: 'preview',
      })) as { reopenWithinDays: number };
      const until = reopenUntil(
        ticket.completedAt,
        parameters.reopenWithinDays,
      );
      if (!reopenAnyway && (!until || now > until)) {
        await connection.repository('supportMailMessages').updateOne({
          filter: { id },
          values: {
            state: 'pending',
            reason: 'MAIL_TICKET_CLOSED',
            ticketId: str(ticket.id),
          },
        });
        return;
      }
    }
    const created = !ticket;
    if (!ticket) {
      const result = await createTicket(
        connection,
        runtime,
        {
          title: (
            title?.trim() ||
            mailTitle(item.message.subject) ||
            noSubjectTitle(item.message)
          ).slice(0, 255),
          description: body.text,
          companyId: str(contact.companyId),
          contactId: str(contact.id),
          source: 'email',
          priority: mailbox.priority as Priority,
          tagIds: json<string[]>(mailbox.tagIds),
          ownerId,
        },
        actorId,
        {
          serviceId: str(mailbox.serviceId) || null,
          // The mailbox's service account creates it; the timeline names who did: the customer whose mail went in
          // on its own, or the person who made it a ticket.
          createdBy: claimedById
            ? { type: 'person', id: claimedById }
            : { type: 'customer', id: str(contact.userId) || null },
        },
      );
      ticket = (await connection
        .repository('tickets')
        .findOne({ filter: { id: result.id } }))!;
    }
    const ticketId = str(ticket.id);
    const entry = await appendEntry(connection, {
      ticketId,
      at: now,
      type: 'customerMessage',
      actorType: 'customer',
      actorId: str(contact.userId) || null,
      content: body.text,
      customerVisible: true,
      // Written on a ticket merged into this one: said beside the message, by that ticket's number.
      ...(repliedOn
        ? {
            changes: [
              {
                field: 'repliedOnNumber',
                from: null,
                to: Number(repliedOn.number),
              },
            ],
          }
        : {}),
    });
    const refusedFiles = [
      ...incoming.refused,
      ...(await this.incomingFiles(
        connection,
        mailbox,
        incoming.files,
        str(entry.id),
      )),
    ];
    if (ticket.status === 'paused' || ticket.status === 'done') {
      await runtime.fire(
        TICKET_LIFECYCLE,
        ticketId,
        ticket.status === 'done' ? 'reopen' : 'customerReplied',
        {
          actor: { id: actorId },
          requestId: `email:${id}`,
          transaction: connection,
        },
      );
      ticket = (await connection
        .repository('tickets')
        .findOne({ filter: { id: ticketId } }))!;
    }
    const sla = slaOnCustomerMessage(
      slaPolicyOfRow(ticket),
      slaRecordOf(ticket),
      now,
    );
    if (
      !(await updateTicketIf(
        connection,
        ticketId,
        Number(ticket.lifecycleVersion),
        { ...(sla ? slaValues(sla) : {}), updatedAt: now },
      ))
    )
      throw mailError('RECORD_CHANGED');
    await connection.repository('supportMailThreads').upsertOne({
      filter: { ticketId, mailboxId: str(mailbox.id) },
      create: {
        id: randomUUID(),
        ticketId,
        mailboxId: str(mailbox.id),
        subject: item.message.subject,
        replyMessageId: item.message.id,
      },
      update: { replyMessageId: item.message.id },
    });
    await this.followers(connection, ticketId, item.message);
    await connection.repository('supportMailMessages').updateOne({
      filter: { id },
      values: {
        state: 'processed',
        ticketId,
        entryId: str(entry.id),
        outcome: created ? 'created' : 'added',
        processedAt: new Date(),
        processedById: claimedById,
        fullBodyLength: body.fullLength,
        quoteHidden: body.quoteHidden,
        envelope: envelopeOf(item.message),
        // The attachments left out of the ticket, which says so beside the message.
        refusedFiles: refusedFiles.length ? refusedFiles : null,
        // Made into a ticket by a person without its body (only processing by hand goes ahead without one): the
        // message holds what the provider previewed, if anything, and the ticket says the body is missing.
        reason: item.ready ? null : 'MAIL_CONTENT_INCOMPLETE',
      },
    });
    if (created && mailbox.acknowledge) {
      const template = await this.fallbackAcknowledgement(
        connection,
        false,
        mailbox,
      );
      await this.recordDelivery(
        connection,
        ticketId,
        mailbox,
        null,
        `ack:${id}`,
        template.replaceAll('{{number}}', str(ticket.number)),
      );
    }
  }
  /**
   * Ignored mail, by a person or by the automatic filter, processed again as if it had just arrived, the filter left
   * out: a ticket when its sender is a contact, back to pending mail otherwise.
   */
  async restoreIgnored(id: string): Promise<void> {
    const row = await this.root()
      .repository('supportMailMessages')
      .findOne({ filter: { id } });
    if (!row || row.state !== 'ignored')
      throw mailError('MAIL_PENDING_NOT_FOUND', 'NOT_FOUND');
    const mailbox = await this.mailbox(str(row.mailboxId));
    if (!mailbox.enabled) throw mailError('MAILBOX_DISABLED');
    const fresh = await this.loadedMessage(mailbox, str(row.messageId));
    const item = fresh
      ? {
          message: fresh,
          ready: !fresh.contentStatus || fresh.contentStatus === 'complete',
        }
      : json<IncomingMail>(row.snapshot);
    const reopened = await this.root()
      .repository('supportMailMessages')
      .updateMany({
        filter: (f) =>
          f.and([f.string('id').eq(id), f.string('state').eq('ignored')]),
        values: {
          state: 'retry',
          reason: null,
          ignoredAt: null,
          ignoredById: null,
        },
      });
    if (!reopened.updatedCount)
      throw mailError('MAIL_PENDING_NOT_FOUND', 'NOT_FOUND');
    await this.ingest(mailbox, item, { unfiltered: true });
  }
  async retryIncoming(id: string): Promise<void> {
    const row = await this.root()
      .repository('supportMailMessages')
      .findOne({ filter: { id } });
    if (!row) throw mailError('MAIL_PENDING_NOT_FOUND', 'NOT_FOUND');
    if (row.state === 'processed' || row.state === 'ignored') return;
    if (row.state !== 'retry') throw mailError('MAIL_RETRY_NOT_ELIGIBLE');
    const mailbox = await this.mailbox(str(row.mailboxId));
    if (!mailbox.enabled) throw mailError('MAILBOX_DISABLED');
    // The demo's mail is processed again as it was stored, its body as it was.
    if (await this.isDemoMailbox(str(mailbox.id)))
      return this.ingest(mailbox, json<IncomingMail>(row.snapshot));
    const message = await this.loadedMessage(mailbox, str(row.messageId));
    if (!message) throw mailError('MAIL_PENDING_NOT_FOUND', 'NOT_FOUND');
    await this.ingest(mailbox, {
      message,
      ready: !message.contentStatus || message.contentStatus === 'complete',
    });
  }

  async prepareClaim(
    id: string,
  ): Promise<{ item: IncomingMail; files: IncomingFiles }> {
    const row = await this.root()
      .repository('supportMailMessages')
      .findOne({ filter: { id } });
    if (!row) throw mailError('MAIL_PENDING_NOT_FOUND', 'NOT_FOUND');
    // A settled receipt can replay after Mail has removed the original message. No native read is needed then.
    if (row.state !== 'pending' && row.state !== 'retry')
      return { item: json<IncomingMail>(row.snapshot), files: NO_FILES };
    const mailbox = await this.mailbox(str(row.mailboxId));
    const fresh = await this.loadedMessage(mailbox, str(row.messageId));
    const item = fresh
      ? {
          message: fresh,
          ready: !fresh.contentStatus || fresh.contentStatus === 'complete',
        }
      : json<IncomingMail>(row.snapshot);
    // A body that still cannot be loaded does not stop a person: the ticket is made without it (see `convert`).
    return { item, files: await this.downloadIncoming(mailbox, item.message) };
  }

  async claim(
    connection: DatabaseConnection,
    id: string,
    input: {
      title?: string;
      ownerId?: string | null;
      contactId?: string;
      companyId?: string;
      name?: string;
      phone?: string;
      jobTitle?: string;
      thread?: 'join' | 'new';
      // With `join`: which ticket, of those its thread names when they disagree.
      ticketId?: string;
    },
    prepared: { item: IncomingMail; files: IncomingFiles },
    // The person claiming it, recorded as who turned it into a ticket.
    claimedById: string | null = null,
  ) {
    const row = await connection.repository('supportMailMessages').findOne({
      filter: (f) =>
        f.and([
          f.string('id').eq(id),
          f.or([
            f.string('state').eq('pending'),
            f.string('state').eq('retry'),
          ]),
        ]),
    });
    if (!row) throw mailError('MAIL_PENDING_NOT_FOUND', 'NOT_FOUND');
    const claimed = await connection
      .repository('supportMailMessages')
      .updateMany({
        filter: (f) =>
          f.and([
            f.string('id').eq(id),
            f.or([
              f.string('state').eq('pending'),
              f.string('state').eq('retry'),
            ]),
          ]),
        values: { state: 'processing' },
      });
    if (!claimed.updatedCount) throw mailError('MAIL_ALREADY_CLAIMED');
    const mailbox = await this.mailbox(str(row.mailboxId), connection);
    if (!mailbox.enabled) throw mailError('MAILBOX_DISABLED');
    const { item, files } = prepared;
    const sender = item.message.from?.address ?? '';
    let contact: Row | undefined = input.contactId
      ? await connection
          .repository('contacts')
          .findOne({ filter: { id: input.contactId } })
      : undefined;
    if (contact)
      contact = await this.complete(connection, contact, sender, input);
    else if (input.companyId && input.name) {
      contact = await this.newContact(connection, {
        companyId: input.companyId,
        name: input.name,
        email: sender,
        phone: input.phone,
        jobTitle: input.jobTitle,
      });
    }
    if (
      !contact ||
      address(str(contact.email)) !== address(item.message.from?.address ?? '')
    )
      throw mailError('MAIL_CONTACT_INVALID', 'INVALID_ARGUMENT');
    // As it replies: into the ticket its thread names. Or, as the person chose, into that ticket with its sender made one
    // of the ticket's contacts by mail (`join`), or into a new ticket whatever it replies to (`new`).
    const target: { ticket?: Row; reason?: string; repliedOn?: Row } =
      input.thread === 'new'
        ? {}
        : await this.target(
            connection,
            mailbox,
            item.message,
            contact,
            input.ticketId,
          );
    // A ticket named by the person must be the one the mail goes to: never another its thread happens to name.
    if (input.ticketId && str(target.ticket?.id) !== input.ticketId)
      throw mailError('MAIL_THREAD_CONFLICT');
    if (
      input.thread === 'join' &&
      target.reason === 'MAIL_THREAD_FORBIDDEN' &&
      target.ticket
    ) {
      const ticketId = str(target.ticket.id);
      if (
        target.ticket.contactId !== contact.id &&
        !(await connection.repository('supportMailFollowers').exists({
          filter: { ticketId, contactId: str(contact.id) },
        }))
      )
        await connection.repository('supportMailFollowers').createOne({
          values: { id: randomUUID(), ticketId, contactId: str(contact.id) },
        });
      delete target.reason;
    }
    if (target.reason) throw mailError(target.reason);
    await this.convert(
      connection,
      mailbox,
      id,
      item,
      contact,
      target.ticket,
      files,
      claimedById,
      input.title,
      input.ownerId ?? null,
      input.thread === 'join',
      target.repliedOn,
    );
    const converted = await connection
      .repository('supportMailMessages')
      .findOne({ filter: { id } });
    if (converted?.state !== 'processed')
      throw mailError(str(converted?.reason) || 'MAIL_PROCESSING_FAILED');
    return { id };
  }
  /**
   * An existing contact chosen for a sender, given what it lacks: the sender's address when it has none, so their next
   * mail finds them, and a phone or job title it does not have yet. A different address is not replaced here: it is
   * how they are reached and how they sign in to the portal, which changes on the contact's own page.
   */
  private async complete(
    connection: DatabaseConnection,
    contact: Row,
    sender: string,
    input: { phone?: string; jobTitle?: string },
  ): Promise<Row> {
    const current = str(contact.email);
    if (current && address(current) !== address(sender))
      throw mailError('MAIL_CONTACT_EMAIL_DIFFERS', 'INVALID_ARGUMENT');
    const values: Record<string, unknown> = {};
    if (!current && sender) values.email = address(sender);
    if (!str(contact.phone) && input.phone)
      Object.assign(values, contactPhoneFields(input.phone));
    if (!str(contact.jobTitle) && input.jobTitle)
      values.jobTitle = input.jobTitle;
    if (!Object.keys(values).length) return contact;
    if (values.email) {
      // Another contact of the company already has this address: it would have been the sender's match.
      const taken = await connection.query
        .selectFrom('contacts')
        .select('id')
        .where('companyId', '=', str(contact.companyId))
        .where((eb) => eb(eb.fn.lower('email'), '=', address(sender)))
        .where('id', '!=', str(contact.id))
        .executeTakeFirst();
      if (taken)
        throw mailError('MAIL_CONTACT_EMAIL_TAKEN', 'INVALID_ARGUMENT');
    }
    const { record } = await connection.repository('contacts').updateOne({
      filter: { id: str(contact.id) },
      values: { ...values, updatedAt: new Date() },
    });
    return record;
  }
  /** A contact made for someone who wrote in, on a company a person at support chose. */
  private async newContact(
    connection: DatabaseConnection,
    input: {
      companyId: string;
      name: string;
      email: string;
      phone?: string;
      jobTitle?: string;
    },
  ) {
    const company = await connection
      .repository('companies')
      .findOne({ filter: { id: input.companyId, status: 'active' } });
    if (!company || !input.email)
      throw mailError('MAIL_CONTACT_INVALID', 'INVALID_ARGUMENT');
    const { record } = await connection.repository('contacts').createOne({
      values: {
        id: randomUUID(),
        name: input.name,
        companyId: input.companyId,
        email: address(input.email),
        ...contactPhoneFields(input.phone || null),
        jobTitle: input.jobTitle || null,
        employed: true,
        primary: false,
        portalAccess: false,
        ownerId: str(company.ownerId),
        createdById: str(company.ownerId),
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });
    return record;
  }

  /**
   * What the web form brought in, as a ticket, when a person at support has said whose it is. It starts a mail thread on
   * the form's mailbox, because email is the only way back to someone who filled in a form: their answer then finds the
   * ticket by the number in its subject, as any reply to our mail does.
   */
  async openFromForm(
    connection: DatabaseConnection,
    request: Row,
    input: {
      readonly mailboxId: string;
      readonly contactId?: string;
      readonly companyId?: string;
      readonly name?: string;
      readonly phone?: string;
      readonly jobTitle?: string;
      /** Who made it a ticket. */
      readonly decidedById: string;
    },
  ): Promise<string> {
    const mailbox = await this.mailbox(input.mailboxId, connection);
    if (!mailbox.enabled) throw mailError('MAILBOX_DISABLED');
    const email = str(request.email);
    const details = { phone: input.phone, jobTitle: input.jobTitle };
    let contact: Row | undefined = input.contactId
      ? await connection
          .repository('contacts')
          .findOne({ filter: { id: input.contactId } })
      : input.companyId && input.name
        ? await this.newContact(connection, {
            companyId: input.companyId,
            name: input.name,
            email,
            ...details,
          })
        : undefined;
    // An existing contact gets what it lacks, as claiming mail gives it: this address when it has none, a phone or job
    // title. One with another address is not this person.
    if (
      input.contactId &&
      contact &&
      (!str(contact.email) || address(str(contact.email)) === address(email))
    )
      contact = await this.complete(connection, contact, email, details);
    // Replies go to the contact's address, so it has to be the one who asked.
    if (!contact || address(str(contact.email)) !== address(email))
      throw mailError('MAIL_CONTACT_INVALID', 'INVALID_ARGUMENT');
    const company = await connection
      .repository('companies')
      .findOne({ filter: { id: str(contact.companyId), status: 'active' } });
    if (!company || !contact.employed) throw mailError('MAIL_CONTACT_INACTIVE');
    const created = await createTicket(
      connection,
      this.runtime(),
      {
        title: str(request.title),
        description: str(request.description),
        companyId: str(contact.companyId),
        contactId: str(contact.id),
        source: 'form',
        priority: mailbox.priority as Priority,
        tagIds: json<string[]>(mailbox.tagIds),
        ownerId: null,
      },
      str(mailbox.serviceUserId),
      {
        serviceId: str(mailbox.serviceId) || null,
        // The mailbox's service account creates it; the timeline names the person who made it a ticket.
        createdBy: { type: 'person', id: input.decidedById },
      },
    );
    const ticketId = created.id;
    await connection.repository('supportMailThreads').createOne({
      values: {
        id: randomUUID(),
        ticketId,
        mailboxId: str(mailbox.id),
        subject: str(request.title),
        // Nothing to answer yet: their first reply to our mail fills this in.
        replyMessageId: '',
      },
    });
    // The form's own acknowledgement, set with the form rather than the mailbox, which only sends it.
    const form = (await readSetting(connection, 'webForm')).values;
    if (form.acknowledge) {
      const { number } = (await connection
        .repository('tickets')
        .findOne({ filter: { id: ticketId } }))!;
      const template = await this.fallbackAcknowledgement(
        connection,
        true,
        mailbox,
      );
      await this.recordDelivery(
        connection,
        ticketId,
        mailbox,
        null,
        `ack:form:${str(request.id)}`,
        template.replaceAll('{{number}}', str(number)),
      );
    }
    return ticketId;
  }

  private async recordDelivery(
    connection: DatabaseConnection,
    ticketId: string,
    mailbox: Row,
    entryId: string | null,
    operationKey: string,
    text: string,
  ) {
    if (
      !(await connection
        .repository('supportMailDeliveries')
        .exists({ filter: { operationKey } }))
    )
      await connection.repository('supportMailDeliveries').createOne({
        values: {
          id: randomUUID(),
          ticketId,
          mailboxId: str(mailbox.id),
          entryId,
          operationKey,
          text,
          status: 'unsubmitted',
          createdAt: new Date(),
        },
      });
  }
  async recordReply(
    connection: DatabaseConnection,
    ticketId: string,
    entryId: string,
    text: string,
  ) {
    const thread = await connection
      .repository('supportMailThreads')
      .findOne({ filter: { ticketId }, sort: (s) => [s.field('id').asc()] });
    if (!thread) return;
    await this.recordDelivery(
      connection,
      ticketId,
      await this.mailbox(str(thread.mailboxId), connection),
      entryId,
      `entry:${entryId}`,
      text,
    );
  }
  async submitTicket(ticketId: string): Promise<void> {
    await this.submitDue('ticketId', ticketId);
  }
  private async submitDue(field: 'ticketId' | 'mailboxId', id: string) {
    const deliveries = await this.root()
      .repository('supportMailDeliveries')
      .findMany({
        filter: (f) => f.and([f.string(field).eq(id), dueDelivery(f)]),
        sort: (s) => [s.field('createdAt').asc(), s.field('id').asc()],
        select: (s) => s.fields('id'),
        limit: 100,
      });
    for (const row of deliveries) await this.submit(str(row.id));
  }
  async submit(id: string, manual = false): Promise<void> {
    const current = this.submitting.get(id);
    if (current) return current;
    const running = this.performSubmit(id, manual).finally(() => {
      this.submitting.delete(id);
    });
    this.submitting.set(id, running);
    return running;
  }
  private async performSubmit(id: string, manual: boolean): Promise<void> {
    // A ticket submission may have handled this row since the mailbox selected its batch.
    const row = await this.root()
      .repository('supportMailDeliveries')
      .findOne({
        filter: manual
          ? { id }
          : (f) => f.and([f.string('id').eq(id), dueDelivery(f)]),
      });
    if (!row || row.submissionId) return;
    try {
      const mailbox = await this.mailbox(str(row.mailboxId));
      if (!mailbox.enabled) throw mailError('MAILBOX_DISABLED');
      // The demo's mailbox sends nothing: what it would send is recorded as accepted. An acknowledgement is recorded in
      // the customer's language, as a real mailbox picks it while putting the mail together, so the ticket shows what
      // the customer would have read rather than the English it was queued with.
      if (await this.isDemoMailbox(str(mailbox.id))) {
        const key = str(row.operationKey);
        const ticket = key.startsWith('ack:')
          ? await this.root()
              .repository('tickets')
              .findOne({ filter: { id: str(row.ticketId) } })
          : null;
        const text = ticket
          ? await this.acknowledgementText(
              ticket,
              key.startsWith('ack:form:'),
              mailbox,
              str(row.text),
            )
          : null;
        await this.root()
          .repository('supportMailDeliveries')
          .updateOne({
            filter: { id },
            values: {
              submissionId: `demo:${id}`,
              status: 'accepted',
              error: null,
              nextAttemptAt: null,
              ...(text === null ? {} : { text }),
            },
          });
        return;
      }
      const ctx = { actorId: str(mailbox.serviceUserId) };
      let compose = row.compose
        ? json<MailComposeInput>(row.compose)
        : undefined;
      if (!compose) {
        const ticket = await this.root()
          .repository('tickets')
          .findOne({ filter: { id: str(row.ticketId) } });
        if (!ticket) throw mailError('TICKET_NOT_FOUND');
        const contact = await this.root()
          .repository('contacts')
          .findOne({ filter: { id: str(ticket.contactId), employed: true } });
        if (!contact?.email) throw mailError('MAIL_RECIPIENT_UNAVAILABLE');
        const own = await this.root()
          .repository('supportMailboxes')
          .findMany({ select: (s) => s.fields('address') });
        const excluded = new Set([
          address(str(contact.email)),
          ...own.map((m) => address(str(m.address))),
        ]);
        // An acknowledgement answers one mail: it goes to everyone that mail was copied to, as replying to all does,
        // known contact or not, and quotes it. A reply goes to whom the ticket copies now: by default whom the
        // customer's latest mail was copied to, or whom a person chose since (`readMailRecipients`).
        const key = str(row.operationKey);
        const answered =
          key.startsWith('ack:') && !key.startsWith('ack:form:')
            ? await this.root()
                .repository('supportMailMessages')
                .findOne({ filter: { id: key.slice('ack:'.length) } })
            : null;
        const original = answered
          ? json<IncomingMail>(answered.snapshot).message
          : null;
        // Each with the name it is known by, which the mail's Cc line shows and the ticket shows under the reply.
        const copied: readonly { address: string; name?: string }[] = original
          ? (original.cc ?? [])
          : (await readMailRecipients(this.root(), str(row.ticketId))).cc;
        const cc: { address: string; name?: string }[] = [];
        for (const item of copied) {
          const email = address(item.address);
          if (!email || excluded.has(email)) continue;
          if (cc.some((other) => other.address === email)) continue;
          const name = item.name?.trim();
          cc.push(name ? { address: email, name } : { address: email });
        }
        const thread = await this.root()
          .repository('supportMailThreads')
          .findOne({
            filter: {
              ticketId: str(row.ticketId),
              mailboxId: str(row.mailboxId),
            },
          });
        // A reply to what the customer wrote on a ticket merged into this one goes on in that ticket's mail, under its
        // number and subject, so it reads as the answer to the mail they sent; it still answers their latest mail.
        const via = row.entryId
          ? await repliedVia(this.root(), str(row.ticketId), str(row.entryId))
          : null;
        const viaThread = via
          ? await this.root()
              .repository('supportMailThreads')
              .findOne({
                filter: {
                  ticketId: str(via.id),
                  mailboxId: str(row.mailboxId),
                },
              })
          : null;
        const attachmentIds: string[] = [];
        if (row.entryId) {
          const attachments = await this.root()
            .repository(FILES_COLLECTION)
            .findMany({
              filter: { ownerType: 'ticketEntry', ownerId: str(row.entryId) },
            });
          for (const file of attachments) {
            const disk = filesRuntime.current?.disk();
            if (!disk) throw mailError('MAIL_FILES_UNAVAILABLE');
            const uploaded = await this.mail.uploadAttachment(ctx, {
              fileName: str(file.filename),
              contentType: str(file.mimeType),
              size: Number(file.size),
              stream: Readable.toWeb(
                await disk.getStream(str(file.key)),
              ) as ReadableStream<Uint8Array>,
            });
            attachmentIds.push(uploaded.id);
          }
        }
        // A reply was written in the reply box, in Markdown; an acknowledgement is plain text, the one kept in the
        // customer's language, picked once as the mail is put together and kept so with it.
        const body = key.startsWith('ack:')
          ? quotingMail(
              await this.acknowledgementText(
                ticket,
                key.startsWith('ack:form:'),
                mailbox,
                str(row.text),
              ),
              original && {
                from: envelopeOf(original).from,
                at: dateOf(original.receivedAt ?? original.sentAt),
                text: shownMailBody(original).text.replace(/ {2}\n/g, '\n'),
              },
            )
          : replyMail(str(row.text));
        compose = {
          accountId: str(mailbox.accountId),
          identityId: str(mailbox.identityId),
          signatureId: null,
          to: [
            str(contact.name).trim()
              ? { address: str(contact.email), name: str(contact.name).trim() }
              : { address: str(contact.email) },
          ],
          cc,
          // The customer's subject keeps the conversation together; without one, the ticket's title, as edited.
          subject: via
            ? mailSubject(
                Number(via.number),
                str(viaThread?.subject).trim() || str(via.title),
              )
            : mailSubject(
                Number(ticket.number),
                str(thread?.subject).trim() || str(ticket.title),
              ),
          text: body.text,
          html: body.html,
          attachmentIds,
          inReplyToMessageId: str(thread?.replyMessageId) || undefined,
          idempotencyKey: str(row.operationKey),
        };
        await this.root()
          .repository('supportMailDeliveries')
          .updateOne({ filter: { id }, values: { compose: { ...compose } } });
      }
      await this.mail.updateIdentity(ctx, {
        accountId: str(mailbox.accountId),
        identityId: str(mailbox.identityId),
        displayName: str(mailbox.displayName),
      });
      const submission = await this.mail.sendMessage(ctx, compose);
      await this.root()
        .repository('supportMailDeliveries')
        .updateOne({
          filter: { id },
          values: {
            submissionId: submission.id,
            providerMessageId: submission.providerMessageId ?? null,
            status: submission.status,
            error: submission.error?.code ?? null,
            nextAttemptAt: null,
          },
        });
    } catch (error) {
      const reason = deliveryError(error);
      const permanent = PERMANENT_DELIVERY_ERRORS.has(reason);
      const attempts = Number(row.attempts) + 1;
      const delay = Math.min(
        FIRST_RETRY_MS * 2 ** (attempts - 1),
        MAX_RETRY_MS,
      );
      await this.root()
        .repository('supportMailDeliveries')
        .updateMany({
          filter: { id, submissionId: null },
          values: {
            error: reason,
            status: permanent ? 'failed' : 'unsubmitted',
            attempts,
            nextAttemptAt: permanent ? null : new Date(Date.now() + delay),
          },
        });
    }
  }
  async deliveryStatuses(ticketId: string): Promise<Row[]> {
    const rows = await this.root()
      .repository('supportMailDeliveries')
      .findMany({
        filter: { ticketId },
        limit: 100,
        sort: (s) => [s.field('createdAt').desc()],
      });
    const results = new Map<string, Row>();
    // The demo's mailbox has no provider to ask: its sends stay as recorded.
    const demo = new Set<string>();
    for (const mailboxId of new Set(rows.map((r) => str(r.mailboxId)))) {
      if (await this.isDemoMailbox(mailboxId)) {
        demo.add(mailboxId);
        continue;
      }
      const mailbox = await this.mailbox(mailboxId);
      const wanted = new Set(
        rows
          .filter((r) => r.mailboxId === mailboxId && r.submissionId)
          .map((r) => str(r.submissionId)),
      );
      for (let offset = 0; wanted.size && offset < 1000; offset += 100) {
        const page = await this.mail.listSubmissionsPage(
          { actorId: str(mailbox.serviceUserId) },
          false,
          offset,
          false,
          100,
        );
        for (const item of page.items)
          if (wanted.delete(item.id)) results.set(item.id, { ...item });
        if (offset + 100 >= page.total) break;
      }
    }
    return rows.map((r) => {
      if (demo.has(str(r.mailboxId))) return { ...r, canRetry: false };
      const live = results.get(str(r.submissionId));
      return {
        ...r,
        ...(live
          ? {
              status: live.status,
              error:
                (live.error as { code?: string } | undefined)?.code ?? null,
              deliveryError: live.error ?? null,
              canRetry: Boolean(live.canRetry),
            }
          : {
              canRetry: !r.submissionId,
              refreshUnavailable: Boolean(r.submissionId),
            }),
      };
    });
  }
  /**
   * A support mailbox's latest synchronization runs and sends, read from Mail as the mailbox's service user, newest
   * first, only this mailbox's account's: what System settings › Mail showed for it, never a subject, a body or the
   * recipients (moved to the mailbox's own page on 2026-11-30). At most `MOST_LOG_ROWS` of each, read a page at a
   * time, since the service user may hold other accounts; of the runs, those that found nothing only the latest.
   */
  async mailboxLog(
    id: string,
    kind: 'syncRuns' | 'submissions',
  ): Promise<Row[]> {
    const mailbox = await this.mailbox(id);
    const ctx = { actorId: str(mailbox.serviceUserId) };
    const accountId = str(mailbox.accountId);
    const rows: Row[] = [];
    for (let offset = 0; offset < 1000 && rows.length < MOST_LOG_ROWS;) {
      const page =
        kind === 'syncRuns'
          ? await this.mail.listSyncRunsPage(ctx, offset, 100)
          : await this.mail.listSubmissionsPage(ctx, false, offset, false, 100);
      for (const item of page.items) {
        if (item.accountId !== accountId || rows.length >= MOST_LOG_ROWS)
          continue;
        // A check every few seconds that found nothing says nothing: only the latest of them is kept, for where it
        // stands now, with every run that took mail in or did not finish well.
        const run = item as unknown as Row;
        if (
          kind === 'syncRuns' &&
          rows.length > 0 &&
          run.status === 'completed' &&
          !Number(run.processedMessages)
        )
          continue;
        rows.push(item as unknown as Row);
      }
      offset += page.items.length;
      if (!page.items.length || offset >= page.total) break;
    }
    return rows;
  }

  /** Retries or cancels one of a support mailbox's synchronization runs, as its service user. */
  async mailboxSyncRun(
    id: string,
    runId: string,
    action: 'retry' | 'cancel',
  ): Promise<Row> {
    const mailbox = await this.mailbox(id);
    const ctx = { actorId: str(mailbox.serviceUserId) };
    const run = await this.mail.getSyncRun(ctx, runId).catch(() => null);
    if (!run || run.accountId !== str(mailbox.accountId))
      throw mailError('MAIL_SYNC_RUN_NOT_FOUND', 'NOT_FOUND');
    return (await (
      action === 'retry'
        ? this.mail.retrySyncRun(ctx, runId)
        : this.mail.cancelSyncRun(ctx, runId)
    ).catch(refusedByMail)) as unknown as Row;
  }

  /**
   * Sends one of a support mailbox's failed sends again. A ticket's reply goes through `retry`, so its delivery on the
   * ticket says how it went; any other send of the mailbox (an acknowledgement sent outside a ticket) through Mail.
   */
  async retryMailboxSubmission(
    id: string,
    submissionId: string,
  ): Promise<void> {
    const mailbox = await this.mailbox(id);
    const delivery = await this.root()
      .repository('supportMailDeliveries')
      .findOne({ filter: { mailboxId: id, submissionId } });
    if (delivery) return this.retry(str(delivery.id));
    const ctx = { actorId: str(mailbox.serviceUserId) };
    const own = await this.mailboxLog(id, 'submissions');
    const entry = own.find((row) => str(row.id) === submissionId);
    if (!entry) throw mailError('MAIL_SUBMISSION_NOT_FOUND', 'NOT_FOUND');
    if (!entry.canRetry) throw mailError('MAIL_RETRY_NOT_ELIGIBLE');
    await this.mail.retrySubmission(ctx, submissionId).catch(refusedByMail);
  }

  async retry(id: string): Promise<void> {
    const row = await this.root()
      .repository('supportMailDeliveries')
      .findOne({ filter: { id } });
    if (!row) throw mailError('MAIL_DELIVERY_NOT_FOUND', 'NOT_FOUND');
    if (!row.submissionId) return this.submit(id, true); // Same persisted compose and stable Mail key, including response loss.
    const mailbox = await this.mailbox(str(row.mailboxId));
    if (!mailbox.enabled) throw mailError('MAILBOX_DISABLED');
    const live = (await this.deliveryStatuses(str(row.ticketId))).find(
      (entry) => entry.id === id,
    );
    if (live?.status !== 'failed' || !live.canRetry)
      throw mailError('MAIL_RETRY_NOT_ELIGIBLE');
    const result = await this.mail.retrySubmission(
      { actorId: str(mailbox.serviceUserId) },
      str(row.submissionId),
    );
    await this.root()
      .repository('supportMailDeliveries')
      .updateOne({
        filter: { id },
        values: {
          status: result.status,
          providerMessageId: result.providerMessageId ?? null,
          error: result.error?.code ?? null,
        },
      });
  }
  async merge(
    connection: DatabaseConnection,
    sourceId: string,
    targetId: string,
    actorId: string,
  ) {
    return await mergeTicket(connection, this.runtime(), {
      sourceId,
      targetId,
      actorId,
      at: new Date(),
    });
  }
}

/** Merges a ticket into another of the same contact, as of `at`: now, or a moment of the demo's story. */
export async function mergeTicket(
  connection: DatabaseConnection,
  runtime: LifecycleRuntime,
  input: {
    readonly sourceId: string;
    readonly targetId: string;
    readonly actorId: string;
    readonly at: Date;
  },
) {
  const { sourceId, targetId, actorId, at } = input;
  if (sourceId === targetId)
    throw mailError('MAIL_MERGE_SELF', 'INVALID_ARGUMENT');
  const source = await connection
    .repository('tickets')
    .findOne({ filter: { id: sourceId } });
  const target = await connection
    .repository('tickets')
    .findOne({ filter: { id: targetId } });
  if (!source || !target) throw mailError('TICKET_NOT_FOUND', 'NOT_FOUND');
  if (source.mergedIntoId || target.mergedIntoId)
    throw mailError('MAIL_ALREADY_MERGED');
  if (
    source.companyId !== target.companyId ||
    source.contactId !== target.contactId
  )
    throw mailError('MAIL_MERGE_CUSTOMER_MISMATCH');
  // Updating both versioned records in ID order serializes opposite merges through the existing ticket CAS.
  for (const row of [source, target].sort((a, b) =>
    str(a.id).localeCompare(str(b.id)),
  ))
    if (
      !(await updateTicketIf(
        connection,
        str(row.id),
        Number(row.lifecycleVersion),
        {
          ...(row.id === source.id ? { mergedIntoId: targetId } : {}),
          // The target may have moved on since `at`, when the merge is one of the past.
          updatedAt: new Date(
            Math.max(at.getTime(), new Date(row.updatedAt as string).getTime()),
          ),
        },
      ))
    )
      throw mailError('RECORD_CHANGED');
  // The conversation stays where it was written: the source keeps its messages, notes, files, tags and participants,
  // and is read there (Zendesk, Freshdesk and Plain keep the merged ticket's history the same way). What later mail
  // needs to reach the target is copied to it: the mail thread of each mailbox the source wrote through, so the
  // target can answer by mail too, and the people copied on it, so their replies are taken there
  // (`target`, which follows a merged ticket to the one it went into).
  for (const thread of await connection
    .repository('supportMailThreads')
    .findMany({ filter: { ticketId: sourceId } }))
    if (
      !(await connection.repository('supportMailThreads').exists({
        filter: { ticketId: targetId, mailboxId: str(thread.mailboxId) },
      }))
    ) {
      const { id: _id, ticketId: _ticket, ...values } = thread;
      await connection.repository('supportMailThreads').createOne({
        values: { ...values, id: randomUUID(), ticketId: targetId },
      });
    }
  for (const follower of await connection
    .repository('supportMailFollowers')
    .findMany({ filter: { ticketId: sourceId } }))
    if (
      follower.contactId !== target.contactId &&
      !(await connection.repository('supportMailFollowers').exists({
        filter: { ticketId: targetId, contactId: str(follower.contactId) },
      }))
    )
      await connection.repository('supportMailFollowers').createOne({
        values: {
          id: randomUUID(),
          ticketId: targetId,
          contactId: str(follower.contactId),
        },
      });
  const closed = await connection
    .repository('ticketSubstatuses')
    .findOne({ filter: { key: 'closed', status: 'done' } });
  // Closed straight away, not by way of the default Resolved: it was not resolved here, it went on in the target.
  // The timeline shows this change as part of the merge's line (`foldMergeClosing`), not as a change of its own.
  if (source.status !== 'done')
    await runtime.fire(TICKET_LIFECYCLE, sourceId, 'complete', {
      actor: { id: actorId },
      requestId: `merge:${sourceId}`,
      ...(closed ? { input: { substatusId: str(closed.id) } } : {}),
      transaction: connection,
    });
  await connection.repository('tickets').updateOne({
    filter: { id: sourceId },
    values: {
      mergedIntoId: targetId,
      ...(closed ? { substatusId: closed.id } : {}),
    },
  });
  // It goes on in the target: it no longer reports a problem with other tickets on its own.
  await leaveGroups(connection, sourceId, at, actorId);
  // Each side says the other by number: the source the ticket it went into, the target the ticket that came in.
  for (const [ticketId, other, otherNumber] of [
    [sourceId, targetId, target.number],
    [targetId, sourceId, source.number],
  ] as const)
    await appendEntry(connection, {
      ticketId,
      at,
      type: 'activity',
      actorType: 'person',
      actorId,
      action: 'merged',
      changes: [
        { field: 'mergedIntoId', from: sourceId, to: other },
        { field: 'otherNumber', from: null, to: Number(otherNumber) },
      ],
    });
  return { sourceId, targetId };
}
