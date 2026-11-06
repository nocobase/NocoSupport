import { randomUUID } from 'node:crypto';

import { ApiError } from '@nocobase/app-server/router';
import type { SecretsService } from '@nocobase/app-server/secrets';
import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';
import type { LifecycleRuntime } from '@nocobase/lifecycle';

import { recordCustomerMessage } from '../../support/customer-message.js';
import {
  feishuCopy,
  queueFeishuDelivery,
} from '../../support/feishu-outbox.js';
import {
  noticeSafely,
  recordNotices,
  ticketLabel,
} from '../../support/inbox.js';
import { myTicketPath } from '../../support/inbox-senders.js';
import { parseJson } from '../../support/ticket-rows.js';
import {
  appendEntry,
  createTicket,
  reopenWithinDays,
} from '../../support/tickets.js';
import { messageWords, titleOf, type FeishuMention } from './content.js';
import {
  FeishuApiError,
  FeishuGateway,
  type FeishuCredentials,
  type FeishuDomain,
  type FeishuMessageEvent,
} from './gateway.js';

// The Feishu channel: a group's people mention the bot to open a ticket, and writing in that ticket's thread continues
// it. What matters is stored the moment it arrives, because Feishu sends it again unless it is answered within three
// seconds, and handled afterwards; everything else said in a group is never stored at all. Failures come back to people:
// a message that keeps failing shows in settings, and a reply that could not be sent tells the ticket's owner.

type Row = Record<string, unknown>;

export const FEISHU_SECRET_PURPOSE = 'support.feishu';
export const FEISHU_APP_ID = 'default';
const BACKOFF_MINUTES = [1, 5, 15, 60] as const;
const CLAIM_MS = 2 * 60_000;
const BATCH = 20;
const RETENTION_DAYS = 30;
const DAY_MS = 86_400_000;
const NAMES_FOR_MS = 10 * 60_000;

const str = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : typeof value === 'number' || typeof value === 'boolean'
      ? String(value)
      : '';

export interface FeishuLogger {
  warn(bindings: Record<string, unknown>, message: string): void;
}

export interface FeishuOptions {
  /** Where the API is, in place of Feishu's own: for tests. */
  readonly baseUrl?: string;
  /** Opens the long connection on start; off in tests, which hand events to `receive`. */
  readonly longConnection: boolean;
}

export type FeishuConnectionState =
  'off' | 'connecting' | 'connected' | 'error';

export class SupportFeishuService {
  private draining: Promise<void> | null = null;
  private gateway: { key: string; value: FeishuGateway } | null = null;
  private closeConnection: (() => void) | null = null;
  private connection: { state: FeishuConnectionState; error: string | null } = {
    state: 'off',
    error: null,
  };
  private readonly names = new Map<
    string,
    { at: number; names: ReadonlyMap<string, string> }
  >();

  constructor(
    private readonly database: DatabaseManager,
    private readonly secrets: SecretsService,
    private readonly runtime: () => LifecycleRuntime,
    private readonly options: FeishuOptions,
    private readonly logger: FeishuLogger,
  ) {}

  private root(): DatabaseConnection {
    return this.database.connection();
  }

  get connectionStatus(): {
    state: FeishuConnectionState;
    error: string | null;
  } {
    return this.connection;
  }

  get canSeal(): boolean {
    return this.secrets.ready;
  }

  private sealOptions() {
    return { purpose: FEISHU_SECRET_PURPOSE, aad: [FEISHU_APP_ID] };
  }

  seal(secret: string): string {
    return this.secrets.seal(secret, this.sealOptions());
  }

  gatewayFor(credentials: FeishuCredentials): FeishuGateway {
    return new FeishuGateway(credentials, this.options.baseUrl);
  }

  /** A gateway with the secret already saved, for checking a changed id or domain against it. */
  savedGateway(
    sealed: string,
    appId: string,
    domain: FeishuDomain,
  ): FeishuGateway {
    return this.gatewayFor({
      appId,
      domain,
      appSecret: this.secrets.open(sealed, this.sealOptions()),
    });
  }

  async app(): Promise<Row | undefined> {
    return this.root()
      .query.selectFrom('supportFeishuApps')
      .selectAll()
      .where('id', '=', FEISHU_APP_ID)
      .executeTakeFirst();
  }

  /** The saved app's gateway, kept while its settings stand so its token is reused. */
  private gatewayOf(app: Row): FeishuGateway {
    const key = [app.appId, app.domain, app.appSecret].map(str).join('|');
    if (this.gateway?.key !== key)
      this.gateway = {
        key,
        value: this.gatewayFor({
          appId: str(app.appId),
          appSecret: this.secrets.open(str(app.appSecret), this.sealOptions()),
          domain: str(app.domain) as FeishuDomain,
        }),
      };
    return this.gateway.value;
  }

  /** Opens the connection the saved settings ask for, closing any other. */
  async connect(): Promise<void> {
    this.disconnect();
    const app = await this.app();
    if (!app?.enabled || !this.options.longConnection) return;
    let gateway: FeishuGateway;
    try {
      gateway = this.gatewayOf(app);
    } catch {
      this.connection = { state: 'error', error: 'SECRET_UNAVAILABLE' };
      return;
    }
    this.connection = { state: 'connecting', error: null };
    this.closeConnection = gateway.connect({
      onMessage: (event) => this.receive(event),
      onReady: () => {
        this.connection = { state: 'connected', error: null };
      },
      onError: (error) => {
        this.connection = {
          state: 'error',
          error: error.message.slice(0, 200),
        };
        this.logger.warn(
          { error: error.message },
          'The Feishu connection failed.',
        );
      },
    });
  }

  disconnect(): void {
    this.closeConnection?.();
    this.closeConnection = null;
    this.connection = { state: 'off', error: null };
  }

  /**
   * What the connection hands over. Answers fast and writes only what concerns a ticket: a mention of the bot, or a
   * message in a thread that is a ticket. Anything else said in the group is dropped here, unread and unstored.
   */
  async receive(event: FeishuMessageEvent): Promise<void> {
    if (event.senderType !== 'user' || event.chatType !== 'group') return;
    const app = await this.app();
    if (!app?.enabled) return;
    const botOpenId = str(app.botOpenId);
    const mentionsBot = event.mentions.some(
      (mention) => mention.openId === botOpenId,
    );
    const rootMessageId = event.rootId ?? event.messageId;
    const inTicket =
      event.rootId !== null &&
      Boolean(
        await this.root()
          .query.selectFrom('supportFeishuThreads')
          .select('id')
          .where('rootMessageId', '=', event.rootId)
          .executeTakeFirst(),
      );
    if (!mentionsBot && !inTicket) return;
    const known = await this.root()
      .query.selectFrom('supportFeishuMessages')
      .select('id')
      .where('messageId', '=', event.messageId)
      .executeTakeFirst();
    if (known) return;
    const now = new Date();
    try {
      await this.root()
        .query.insertInto('supportFeishuMessages')
        .values({
          id: randomUUID(),
          messageId: event.messageId,
          chatId: event.chatId,
          rootMessageId,
          senderOpenId: event.senderOpenId,
          fromOwnTenant:
            Boolean(event.tenantKey) &&
            event.senderTenantKey === event.tenantKey,
          mentionsBot,
          messageType: event.messageType,
          content: event.content,
          mentions: event.mentions,
          state: 'pending',
          attempts: 0,
          nextAttemptAt: now,
          createdAt: now,
        })
        .execute();
    } catch (error) {
      // Feishu may send the same message to two connections at once: the unique id stops the second.
      const again = await this.root()
        .query.selectFrom('supportFeishuMessages')
        .select('id')
        .where('messageId', '=', event.messageId)
        .executeTakeFirst();
      if (!again) throw error;
      return;
    }
    void this.drain().catch((error: unknown) => {
      this.logger.warn({ error: String(error) }, 'Feishu handling failed.');
    });
  }

  /** Handles what arrived and sends what is owed. Concurrent calls in this process share one run. */
  drain(): Promise<void> {
    this.draining ??= this.run().finally(() => {
      this.draining = null;
    });
    return this.draining;
  }

  private async run(): Promise<void> {
    const app = await this.app();
    if (!app) return;
    await this.drainTable('supportFeishuMessages', (row, now) =>
      this.handleClaimed(app, row, now),
    );
    await this.drainTable('supportFeishuDeliveries', (row, now) =>
      this.sendClaimed(app, row, now),
    );
  }

  /** One at a time, oldest first: a ticket's messages stay in order, and Feishu limits a group to five a second. */
  private async drainTable(
    table: string,
    work: (row: Row, now: Date) => Promise<void>,
  ): Promise<void> {
    for (;;) {
      const now = new Date();
      const due = await this.root()
        .query.selectFrom(table)
        .selectAll()
        .where((eb) =>
          eb.or([
            eb.and([
              eb('state', '=', 'pending'),
              eb('nextAttemptAt', '<=', now),
            ]),
            eb.and([
              eb('state', '=', 'processing'),
              eb('claimedUntil', '<=', now),
            ]),
          ]),
        )
        .orderBy('createdAt', 'asc')
        .orderBy('id', 'asc')
        .limit(BATCH)
        .execute();
      if (!due.length) return;
      for (const row of due) await work(row, now);
      if (due.length < BATCH) return;
    }
  }

  private async claim(table: string, row: Row, now: Date): Promise<boolean> {
    const result = await this.root()
      .query.updateTable(table)
      .set({
        state: 'processing',
        claimedUntil: new Date(now.getTime() + CLAIM_MS),
      })
      .where('id', '=', str(row.id))
      .where('state', '=', str(row.state))
      .where('attempts', '=', Number(row.attempts))
      .execute();
    return result.updatedCount === 1;
  }

  private async setMessage(id: string, values: Row): Promise<void> {
    await this.root()
      .query.updateTable('supportFeishuMessages')
      .set({ claimedUntil: null, nextAttemptAt: null, ...values })
      .where('id', '=', id)
      .execute();
  }

  private async handleClaimed(app: Row, row: Row, now: Date): Promise<void> {
    if (!(await this.claim('supportFeishuMessages', row, now))) return;
    const id = str(row.id);
    try {
      await this.handle(app, row);
    } catch (error) {
      const attempts = Number(row.attempts) + 1;
      const wait = BACKOFF_MINUTES[attempts - 1];
      this.logger.warn(
        { messageId: str(row.messageId), error: String(error) },
        'A Feishu message could not be handled.',
      );
      await this.setMessage(id, {
        state: wait === undefined ? 'failed' : 'pending',
        attempts,
        reason: 'HANDLING_FAILED',
        nextAttemptAt:
          wait === undefined ? null : new Date(Date.now() + wait * 60_000),
      });
    }
  }

  /** The group a message came from, registered the first time it is seen so it can be bound in settings. */
  private async groupOf(app: Row, chatId: string): Promise<Row> {
    const found = await this.root()
      .query.selectFrom('supportFeishuGroups')
      .selectAll()
      .where('chatId', '=', chatId)
      .executeTakeFirst();
    if (found) return found;
    let details: { name: string | null; external: boolean } = {
      name: null,
      external: false,
    };
    try {
      details = await this.gatewayOf(app).chat(chatId);
    } catch (error) {
      // The group still needs to appear; settings names it by its id until someone binds it.
      this.logger.warn(
        { chatId, error: String(error) },
        'Could not read a Feishu group.',
      );
    }
    const now = new Date();
    try {
      await this.root()
        .query.insertInto('supportFeishuGroups')
        .values({
          id: randomUUID(),
          chatId,
          name: details.name,
          external: details.external,
          companyId: null,
          contactId: null,
          locale: 'zh-CN',
          createdAt: now,
          updatedAt: now,
        })
        .execute();
    } catch {
      // Another process registered it first; it is read below either way.
    }
    return this.root()
      .query.selectFrom('supportFeishuGroups')
      .selectAll()
      .where('chatId', '=', chatId)
      .executeTakeFirstOrThrow();
  }

  /** The sender's name, as far as Feishu says it; external members may have none, and then a message just goes unsigned. */
  private async senderName(
    app: Row,
    chatId: string,
    openId: string,
  ): Promise<string | null> {
    const cached = this.names.get(chatId);
    if (cached && Date.now() - cached.at < NAMES_FOR_MS)
      return cached.names.get(openId) ?? null;
    try {
      const names = await this.gatewayOf(app).memberNames(chatId);
      this.names.set(chatId, { at: Date.now(), names });
      return names.get(openId) ?? null;
    } catch {
      this.names.set(chatId, { at: Date.now(), names: new Map() });
      return null;
    }
  }

  private async handle(app: Row, row: Row): Promise<void> {
    const id = str(row.id);
    const chatId = str(row.chatId);
    const messageId = str(row.messageId);
    const group = await this.groupOf(app, chatId);
    const company = group.companyId
      ? await this.root()
          .query.selectFrom('companies')
          .select('status')
          .where('id', '=', str(group.companyId))
          .executeTakeFirst()
      : undefined;
    const contact = group.contactId
      ? await this.root()
          .query.selectFrom('contacts')
          .select(['id', 'userId', 'employed'])
          .where('id', '=', str(group.contactId))
          .executeTakeFirst()
      : undefined;
    const locale = group.locale;
    if (company?.status !== 'active' || !contact?.employed) {
      // Kept, not lost: binding the group picks it up. They are told once per message that it is waiting.
      await this.root().transaction(async (connection) => {
        await connection.query
          .updateTable('supportFeishuMessages')
          .set({
            state: 'waiting',
            reason: 'GROUP_NOT_BOUND',
            claimedUntil: null,
            nextAttemptAt: null,
          })
          .where('id', '=', id)
          .execute();
        if (Number(row.attempts) === 0)
          await queueFeishuDelivery(connection, {
            kind: 'notice',
            chatId,
            targetMessageId: messageId,
            content: feishuCopy(locale, 'unbound'),
          });
      });
      return;
    }
    const stored = parseJson<unknown>(row.mentions);
    const words = messageWords({
      messageType: str(row.messageType),
      content: str(row.content),
      mentions: (Array.isArray(stored) ? stored : []) as FeishuMention[],
      botOpenId: str(app.botOpenId) || null,
      locale,
    });
    const senderOpenId = str(row.senderOpenId);
    const name = senderOpenId
      ? await this.senderName(app, chatId, senderOpenId)
      : null;
    const signed = name && words ? `${name}：${words}` : words;
    const actorId = str(app.serviceUserId);
    const runtime = this.runtime();
    const reopenDays = await reopenWithinDays(runtime, null);
    const thread = await this.root()
      .query.selectFrom('supportFeishuThreads')
      .select('ticketId')
      .where('rootMessageId', '=', str(row.rootMessageId))
      .executeTakeFirst();
    const staffInExternalGroup =
      Boolean(group.external) && Boolean(row.fromOwnTenant);

    if (!words) {
      // Only a mention, nothing said: nothing to open a ticket about.
      await this.setMessage(id, { state: 'processed', reason: 'EMPTY' });
      return;
    }

    if (!thread) {
      await this.root().transaction(async (connection) => {
        const created = await createTicket(
          connection,
          runtime,
          {
            title: titleOf(words, chatId),
            description: signed,
            companyId: str(group.companyId),
            contactId: str(contact.id),
            priority: 'normal',
            tagIds: [],
            ownerId: null,
            source: 'feishu',
          },
          actorId,
        );
        await connection.query
          .insertInto('supportFeishuThreads')
          .values({
            id: randomUUID(),
            ticketId: created.id,
            chatId,
            rootMessageId: str(row.rootMessageId),
            createdAt: new Date(),
          })
          .execute();
        await queueFeishuDelivery(connection, {
          kind: 'ack',
          chatId,
          targetMessageId: str(row.rootMessageId),
          content: feishuCopy(locale, 'ack', { number: created.number }),
          ticketId: created.id,
        });
        await connection.query
          .updateTable('supportFeishuMessages')
          .set({
            state: 'processed',
            reason: null,
            ticketId: created.id,
            claimedUntil: null,
            nextAttemptAt: null,
          })
          .where('id', '=', id)
          .execute();
      });
      return;
    }

    const ticketId = str(thread.ticketId);
    const ticket = await this.root()
      .query.selectFrom('tickets')
      .select(['mergedIntoId'])
      .where('id', '=', ticketId)
      .executeTakeFirst();
    const refuse = async () => {
      await this.root().transaction(async (connection) => {
        await connection.query
          .updateTable('supportFeishuMessages')
          .set({
            state: 'rejected',
            reason: 'TICKET_FINISHED',
            ticketId,
            claimedUntil: null,
            nextAttemptAt: null,
          })
          .where('id', '=', id)
          .execute();
        await queueFeishuDelivery(connection, {
          kind: 'notice',
          chatId,
          targetMessageId: messageId,
          content: feishuCopy(locale, 'finished'),
          ticketId,
        });
      });
    };
    if (!ticket || ticket.mergedIntoId) {
      await refuse();
      return;
    }
    try {
      await this.root().transaction(async (connection) => {
        let entryId: string;
        if (staffInExternalGroup) {
          // A colleague answering in the group: staff can tell it was said, but it is no support reply of record.
          const entry = await appendEntry(connection, {
            ticketId,
            at: new Date(),
            type: 'note',
            actorType: 'person',
            actorId,
            content: signed,
            customerVisible: false,
          });
          entryId = str(entry.id);
        } else {
          const recorded = await recordCustomerMessage(connection, runtime, {
            ticketId,
            reopenDays,
            actorId,
            authorId: contact.userId ? str(contact.userId) : null,
            content: signed,
            requestKey: `feishu:${messageId}`,
            refusal: (message) =>
              new ApiError({
                status: 'ABORTED',
                reason: 'TICKET_FINISHED',
                domain: 'support',
                message,
              }),
            notFound: () =>
              new ApiError({
                status: 'ABORTED',
                reason: 'TICKET_FINISHED',
                domain: 'support',
                message: 'The ticket is gone.',
              }),
          });
          entryId = recorded.entryId;
        }
        await connection.query
          .updateTable('supportFeishuMessages')
          .set({
            state: 'processed',
            reason: null,
            ticketId,
            entryId,
            claimedUntil: null,
            nextAttemptAt: null,
          })
          .where('id', '=', id)
          .execute();
      });
    } catch (error) {
      if (!(error instanceof ApiError) || error.reason !== 'TICKET_FINISHED')
        throw error;
      await refuse();
    }
  }

  private async sendClaimed(app: Row, row: Row, now: Date): Promise<void> {
    if (!(await this.claim('supportFeishuDeliveries', row, now))) return;
    const id = str(row.id);
    const finish = (values: Row) =>
      this.root()
        .query.updateTable('supportFeishuDeliveries')
        .set({ claimedUntil: null, nextAttemptAt: null, ...values })
        .where('id', '=', id)
        .execute();
    try {
      const sentMessageId = await this.gatewayOf(app).reply({
        messageId: str(row.targetMessageId),
        text: str(row.content),
        uuid: id,
      });
      await finish({
        state: 'sent',
        attempts: Number(row.attempts) + 1,
        lastError: null,
        sentMessageId,
        sentAt: new Date(),
      });
    } catch (error) {
      const attempts = Number(row.attempts) + 1;
      const wait = BACKOFF_MINUTES[attempts - 1];
      const code = error instanceof FeishuApiError ? error.code : 'SEND_FAILED';
      await finish({
        state: wait === undefined ? 'failed' : 'pending',
        attempts,
        lastError: code.slice(0, 64),
        nextAttemptAt:
          wait === undefined ? null : new Date(Date.now() + wait * 60_000),
      });
      if (wait === undefined && row.kind === 'reply') await this.tellOwner(row);
    }
  }

  /** A reply the customer never got is a person's to deal with. */
  private async tellOwner(row: Row): Promise<void> {
    const ticketId = str(row.ticketId);
    const connection = this.root();
    const ticket = await connection.query
      .selectFrom('tickets')
      .select(['id', 'number', 'title', 'ownerId'])
      .where('id', '=', ticketId)
      .executeTakeFirst();
    if (!ticket?.ownerId) return;
    const label = ticketLabel(ticket.number);
    await noticeSafely(connection, 'feishuReplyUndelivered', (savepoint) =>
      recordNotices(savepoint, [
        {
          key: `ticketReplyUndelivered:${str(row.id)}`,
          userId: str(ticket.ownerId),
          type: 'ticketReplyUndelivered',
          subject: { type: 'ticket', id: ticketId, label },
          data: {
            ticket: {
              id: ticketId,
              number: Number(ticket.number),
              title: str(ticket.title),
            },
          },
          targetPath: myTicketPath(ticketId),
          params: { label, title: str(ticket.title) },
        },
      ]),
    );
  }

  /** A failed reply goes round again from the first attempt; false when there is no failed one by this id. */
  async retryDelivery(ticketId: string, deliveryId: string): Promise<boolean> {
    const result = await this.root()
      .query.updateTable('supportFeishuDeliveries')
      .set({
        state: 'pending',
        attempts: 0,
        nextAttemptAt: new Date(),
        lastError: null,
      })
      .where('id', '=', deliveryId)
      .where('ticketId', '=', ticketId)
      .where('state', '=', 'failed')
      .execute();
    return result.updatedCount === 1;
  }

  /** What waited for this group, or failed in it, is tried again. */
  async requeueGroup(chatId: string): Promise<number> {
    const result = await this.root()
      .query.updateTable('supportFeishuMessages')
      .set({
        state: 'pending',
        attempts: 1,
        nextAttemptAt: new Date(),
        reason: null,
      })
      .where('chatId', '=', chatId)
      .where('state', 'in', ['waiting', 'failed'])
      .execute();
    return result.updatedCount ?? 0;
  }

  /** Handled messages and sent replies are kept for a month; what still needs a person is kept until it is dealt with. */
  async prune(now = new Date()): Promise<void> {
    const before = new Date(now.getTime() - RETENTION_DAYS * DAY_MS);
    await this.root()
      .query.deleteFrom('supportFeishuMessages')
      .where('state', 'in', ['processed', 'rejected'])
      .where('createdAt', '<', before)
      .execute();
    await this.root()
      .query.deleteFrom('supportFeishuDeliveries')
      .where('state', '=', 'sent')
      .where('createdAt', '<', before)
      .execute();
  }
}
