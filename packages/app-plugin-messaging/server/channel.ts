import { randomUUID } from 'node:crypto';

import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';

import {
  MessagingIgnored,
  type MessagingChatDetails,
  type MessagingConnectionState,
  type MessagingHandler,
  type MessagingInbound,
  type MessagingLogger,
  type MessagingRefusedFile,
  type MessagingRow,
  type MessagingSendTarget,
  type MessagingSubject,
} from './types.js';

// One platform connection as a channel: what arrives is stored the moment it arrives, because platforms deliver it again
// unless it is answered within seconds, and handled afterwards by the business's handler; what the business owes is
// sent with retries. Failures stay visible: a message that keeps failing is kept as failed, and a reply that could not
// be sent is handed to the business to tell someone.

/** How long after each failed attempt the next one is made; after the last, the row is failed. */
export const MESSAGING_BACKOFF_MINUTES = [1, 5, 15, 60] as const;
const CLAIM_MS = 2 * 60_000;
const BATCH = 20;
const RETENTION_DAYS = 30;
const DAY_MS = 86_400_000;

export const CHATS = 'messagingChats';
export const THREADS = 'messagingThreads';
export const INBOUND = 'messagingInbound';
export const OUTBOUND = 'messagingOutbound';
export const SENDERS = 'messagingSenders';

/** The capability a chat platform's connection declares for two-way chat, and the switch that turns it off. */
export const MESSAGING_CAPABILITY = 'messaging';
/** What an owed message fails with when its connection's `messaging` capability is switched off. */
export const MESSAGING_OFF = 'MESSAGING_OFF';

export const str = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : typeof value === 'number' || typeof value === 'boolean'
      ? String(value)
      : '';

const parseJson = <T>(value: unknown): T | null => {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string') return value as T;
  try {
    return JSON.parse(value) as T;
  } catch {
    return null;
  }
};

/** What a channel needs of the service it is added to. */
export interface MessagingRegistry {
  handlers(): readonly MessagingHandler[];
  handlerFor(subjectType: unknown): MessagingHandler | undefined;
  /**
   * Whether the connection's `messaging` capability is switched off; never for a platform that declares none. Left out,
   * a channel is never switched off.
   */
  messagingOff?(connectionId: string): Promise<boolean>;
}

export abstract class MessagingChannel {
  /** The platform's id, such as `slack`. */
  abstract readonly platform: string;
  /** The connection this channel serves: the id of the platform's settings row until connections are their own. */
  abstract readonly connectionId: string;
  /**
   * Whether the people writing in a chat are told apart (a group, where several people talk), rather than the chat
   * being one person (a one-to-one conversation). The business reads it; the engine does not.
   */
  readonly byPerson: boolean = true;
  private registry: MessagingRegistry | null = null;
  private draining: Promise<void> | null = null;
  private drainAgain = false;
  protected connection: {
    state: MessagingConnectionState;
    error: string | null;
  } = { state: 'off', error: null };

  constructor(
    protected readonly database: DatabaseManager,
    protected readonly logger: MessagingLogger,
  ) {}

  /** Called by `MessagingService.addChannel`. */
  attach(registry: MessagingRegistry): void {
    this.registry = registry;
  }

  protected root(): DatabaseConnection {
    return this.database.connection();
  }

  get connectionStatus(): {
    state: MessagingConnectionState;
    error: string | null;
  } {
    return this.connection;
  }

  /** The connection's settings, when there are any; a channel whose settings say `enabled` neither takes in nor sends otherwise. */
  abstract app(): Promise<MessagingRow | undefined>;
  /** Sends an owed message and answers the sent message's id; `uuid` stays the same across attempts. */
  protected abstract send(
    app: MessagingRow,
    target: MessagingSendTarget,
  ): Promise<string>;
  /** What the platform says about a chat the first time it is seen. */
  protected abstract chatDetails(
    app: MessagingRow,
    chatId: string,
    inbound: MessagingRow,
  ): Promise<MessagingChatDetails>;
  /** A sender's name as far as the platform says it; none just goes unsigned. */
  protected abstract senderName(
    app: MessagingRow,
    chatId: string,
    senderId: string,
  ): Promise<string | null>;
  /** What a stored message says, in words, mentions written as names. */
  protected abstract read(
    app: MessagingRow,
    inbound: MessagingRow,
    locale: string,
  ): Promise<string>;
  /** An error's short code for the outbound log. */
  protected abstract errorCode(error: unknown): string;
  /** The locale a newly registered chat is kept with. */
  protected abstract defaultLocale(app: MessagingRow): string;

  /** The message a message hangs off, when it is decided only as it is handled; by default as it arrived. */
  protected rootOf(_app: MessagingRow, inbound: MessagingRow): Promise<string> {
    return Promise.resolve(str(inbound.rootMessageId));
  }

  /** Whether trying a failed send again cannot help, so a person should know now. */
  protected isPermanent(_error: unknown): boolean {
    return false;
  }

  /** The files a message brought, fetched before the business's transaction opens (after `read`). */
  protected fetchFiles(
    _app: MessagingRow,
    _inbound: MessagingRow,
  ): Promise<readonly File[]> {
    return Promise.resolve([]);
  }

  /** The files a message brought that could not be fetched, each with why. */
  protected refusedOf(_inbound: MessagingRow): readonly MessagingRefusedFile[] {
    return [];
  }

  /** The files written into a message's words, by the key their marker there names; none by default. */
  protected fileKeys(_inbound: MessagingRow): ReadonlyMap<File, string> {
    return new Map();
  }

  /** Asks the platform for a chat's name now and then, for a platform that can say it. Nothing by default. */
  async refreshChat(_chatId: string): Promise<void> {
    return Promise.resolve();
  }

  /**
   * Whether the connection has its `messaging` capability switched off: then nothing it receives is stored or handed to
   * the business, and what is owed on it fails at once (`MESSAGING_OFF`).
   */
  async messagingOff(): Promise<boolean> {
    return (await this.registry?.messagingOff?.(this.connectionId)) ?? false;
  }

  private handlers(): readonly MessagingHandler[] {
    return this.registry?.handlers() ?? [];
  }

  private scoped(table: string) {
    return this.root()
      .query.selectFrom(table)
      .selectAll()
      .where('platform', '=', this.platform)
      .where('connectionId', '=', this.connectionId);
  }

  /** Whether a thread is bound to a business record, so writing in it needs no mention. */
  async isBoundThread(rootMessageId: string): Promise<boolean> {
    return Boolean(
      await this.scoped(THREADS)
        .where('rootMessageId', '=', rootMessageId)
        .executeTakeFirst(),
    );
  }

  /** Whether a chat is in no platform at all, as a handler says (demonstration data). */
  async isOffline(chatId: string): Promise<boolean> {
    for (const handler of this.handlers())
      if (await handler.offline?.({ channel: this, chatId })) return true;
    return false;
  }

  /** Stores a message that may concern the business, once however often it is delivered, and starts handling it. */
  async store(inbound: MessagingInbound): Promise<void> {
    // Switched off on the connection: dropped, as if it had never arrived.
    if (await this.messagingOff()) return;
    const known = () =>
      this.scoped(INBOUND)
        .where('messageId', '=', inbound.messageId)
        .executeTakeFirst();
    if (await known()) return;
    const now = new Date();
    try {
      await this.root()
        .query.insertInto(INBOUND)
        .values({
          id: randomUUID(),
          platform: this.platform,
          connectionId: this.connectionId,
          messageId: inbound.messageId,
          chatId: inbound.chatId,
          rootMessageId: inbound.rootMessageId,
          senderId: inbound.senderId,
          fromOwnTenant: inbound.fromOwnTenant,
          mentionsBot: inbound.mentionsBot,
          messageType: inbound.messageType,
          content: inbound.content,
          mentions: inbound.mentions ?? null,
          state: 'pending',
          attempts: 0,
          nextAttemptAt: now,
          createdAt: now,
        })
        .execute();
    } catch (error) {
      // The same message can reach two connections at once: the unique id stops the second.
      if (!(await known())) throw error;
      return;
    }
    void this.drain().catch((error: unknown) => {
      this.logger.warn({ error: String(error) }, 'Messaging handling failed.');
    });
  }

  /** Handles what arrived and sends what is owed. Concurrent calls in this process share one run. */
  drain(): Promise<void> {
    // What arrives during a run may be behind what it has already read, so a call during one asks for another after it.
    this.drainAgain = this.draining !== null;
    this.draining ??= this.runUntilSettled().finally(() => {
      this.draining = null;
    });
    return this.draining;
  }

  private async runUntilSettled(): Promise<void> {
    do {
      this.drainAgain = false;
      await this.run();
    } while (this.drainAgain);
  }

  private async run(): Promise<void> {
    const app = await this.app();
    // A channel turned off or disconnected neither takes in nor sends: what waits goes once it is on again.
    if (!app?.enabled) return;
    if (await this.messagingOff()) {
      // Switched off on the connection: nothing is handed to the business, and what is owed fails now rather than
      // waiting for a switch that may never come back on. What was stored before waits until it is on again.
      await this.drainTable(OUTBOUND, (row, now) =>
        this.refuseClaimed(row, now),
      );
      return;
    }
    // Without a handler nothing could be made of a message: it stays pending until one is registered.
    if (this.handlers().length)
      await this.drainTable(INBOUND, (row, now) =>
        this.handleClaimed(app, row, now),
      );
    await this.drainTable(OUTBOUND, (row, now) =>
      this.sendClaimed(app, row, now),
    );
  }

  /** One at a time, oldest first: a thread's messages stay in order, and platforms limit how fast a chat is written. */
  private async drainTable(
    table: string,
    work: (row: MessagingRow, now: Date) => Promise<void>,
  ): Promise<void> {
    for (;;) {
      const now = new Date();
      const due = await this.scoped(table)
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

  private async claim(
    table: string,
    row: MessagingRow,
    now: Date,
  ): Promise<boolean> {
    let update = this.root()
      .query.updateTable(table)
      .set({
        state: 'processing',
        claimedUntil: new Date(now.getTime() + CLAIM_MS),
      })
      .where('id', '=', str(row.id))
      .where('state', '=', str(row.state))
      .where('attempts', '=', Number(row.attempts));
    // Taking over an expired claim changes neither: the time tells whether another process took it over first.
    if (row.state === 'processing')
      update = update.where('claimedUntil', '<=', now);
    const result = await update.execute();
    return result.updatedCount === 1;
  }

  private async setInbound(
    connection: DatabaseConnection,
    id: string,
    values: MessagingRow,
  ): Promise<void> {
    await connection.query
      .updateTable(INBOUND)
      .set({ claimedUntil: null, nextAttemptAt: null, ...values })
      .where('id', '=', id)
      .execute();
  }

  private async handleClaimed(
    app: MessagingRow,
    row: MessagingRow,
    now: Date,
  ): Promise<void> {
    if (!(await this.claim(INBOUND, row, now))) return;
    const id = str(row.id);
    try {
      await this.handle(app, row);
    } catch (error) {
      const attempts = Number(row.attempts) + 1;
      const wait = MESSAGING_BACKOFF_MINUTES[attempts - 1];
      this.logger.warn(
        { messageId: str(row.messageId), error: String(error) },
        'A message could not be handled.',
      );
      await this.setInbound(this.root(), id, {
        state: wait === undefined ? 'failed' : 'pending',
        attempts,
        reason: 'HANDLING_FAILED',
        nextAttemptAt:
          wait === undefined ? null : new Date(Date.now() + wait * 60_000),
      });
      if (wait === undefined)
        for (const handler of this.handlers())
          await handler
            .onFailed?.({ channel: this, inbound: row })
            .catch((failure: unknown) => {
              this.logger.warn(
                { error: String(failure) },
                'A failed message could not be reported.',
              );
            });
    }
  }

  /** The chat a message came from, registered the first time it is seen so the business can bind it. */
  protected async chatOf(
    app: MessagingRow,
    chatId: string,
    inbound: MessagingRow,
  ): Promise<MessagingRow> {
    const read = () =>
      this.scoped(CHATS).where('chatId', '=', chatId).executeTakeFirst();
    const found = await read();
    if (found) return found;
    let details: MessagingChatDetails = { name: null, external: false };
    try {
      details = await this.chatDetails(app, chatId, inbound);
    } catch (error) {
      // The chat still needs to appear; it shows as unnamed until someone binds it.
      this.logger.warn(
        { chatId, error: String(error) },
        'Could not read a chat.',
      );
    }
    const now = new Date();
    try {
      await this.root().transaction(async (connection) => {
        const id = randomUUID();
        const values = {
          id,
          platform: this.platform,
          connectionId: this.connectionId,
          chatId,
          name: details.name,
          external: details.external,
          subjectType: details.subject?.type ?? null,
          subjectId: details.subject?.id ?? null,
          locale: this.defaultLocale(app),
          createdAt: now,
          updatedAt: now,
        };
        await connection.query.insertInto(CHATS).values(values).execute();
        for (const handler of this.handlers())
          await handler.chatRegistered?.({
            channel: this,
            connection,
            chat: values,
            details,
          });
      });
    } catch {
      // Another process registered it first; it is read below either way.
    }
    const chat = await read();
    if (!chat) throw new Error('The chat could not be registered.');
    return chat;
  }

  /**
   * A sender's name: as the chat's stored messages name them in a chat that is in no platform, else as the platform
   * says it now, which is remembered in `messagingSenders`.
   */
  async senderNameOf(
    app: MessagingRow,
    chatId: string,
    senderId: string,
  ): Promise<string | null> {
    if (await this.isOffline(chatId)) {
      const said = await this.scoped(INBOUND)
        .where('chatId', '=', chatId)
        .where('senderId', '=', senderId)
        .where('senderName', 'is not', null)
        .orderBy('createdAt', 'desc')
        .executeTakeFirst();
      if (said?.senderName) return str(said.senderName);
      const known = await this.scoped(SENDERS)
        .where('senderId', '=', senderId)
        .executeTakeFirst();
      return known?.name ? str(known.name) : null;
    }
    let name: string | null;
    try {
      name = await this.senderName(app, chatId, senderId);
    } catch {
      return null;
    }
    if (name) await this.rememberSender(senderId, name);
    return name;
  }

  private async rememberSender(senderId: string, name: string): Promise<void> {
    try {
      const updatedAt = new Date();
      const updated = await this.root()
        .query.updateTable(SENDERS)
        .set({ name, updatedAt })
        .where('platform', '=', this.platform)
        .where('connectionId', '=', this.connectionId)
        .where('senderId', '=', senderId)
        .execute();
      if (Number(updated.updatedCount ?? 0)) return;
      await this.root()
        .query.insertInto(SENDERS)
        .values({
          id: randomUUID(),
          platform: this.platform,
          connectionId: this.connectionId,
          senderId,
          name,
          updatedAt,
        })
        .execute();
    } catch {
      // Remembering a name is a convenience; another process may have just written it.
    }
  }

  private async handle(app: MessagingRow, row: MessagingRow): Promise<void> {
    const id = str(row.id);
    const chatId = str(row.chatId);
    const handlers = this.handlers();
    const first = handlers[0];
    const chat = await this.chatOf(app, chatId, row);
    if (first.admit) {
      const waited = await this.root().transaction(async (connection) => {
        const verdict = await first.admit!({
          channel: this,
          app,
          connection,
          chat,
          inbound: row,
        });
        if (!verdict) return false;
        // Kept, not lost: `requeue` picks it up once the business is ready for it.
        await this.setInbound(connection, id, {
          state: 'waiting',
          reason: verdict.wait.slice(0, 32),
        });
        return true;
      });
      if (waited) return;
    }
    const locale = (await first.locale?.({ channel: this })) ?? 'en-US';
    const rootMessageId = await this.rootOf(app, row);
    const words = await this.read(app, row, locale);
    const files = await this.fetchFiles(app, row);
    const notFetched = this.refusedOf(row);
    if (!words && !files.length && !notFetched.length) {
      // Only a mention, nothing said: nothing to act on.
      await this.setInbound(this.root(), id, {
        state: 'ignored',
        reason: 'EMPTY',
      });
      return;
    }
    const senderId = str(row.senderId);
    const name = senderId
      ? await this.senderNameOf(app, chatId, senderId)
      : null;
    const thread =
      (await this.scoped(THREADS)
        .where('rootMessageId', '=', rootMessageId)
        .executeTakeFirst()) ?? null;
    const handler =
      (thread ? this.registry?.handlerFor(thread.subjectType) : undefined) ??
      first;
    try {
      await this.root().transaction(async (connection) => {
        const outcome = await handler.onMessage({
          channel: this,
          app,
          connection,
          chat,
          thread,
          inbound: row,
          rootMessageId,
          sender: { id: senderId || null, name },
          words,
          files,
          refusedFiles: notFetched,
          fileKeys: this.fileKeys(row),
          locale,
        });
        if ('ignore' in outcome) {
          await this.setInbound(connection, id, {
            state: 'ignored',
            reason: outcome.ignore.slice(0, 32),
          });
          return;
        }
        if (!thread)
          await connection.query
            .insertInto(THREADS)
            .values({
              id: randomUUID(),
              platform: this.platform,
              connectionId: this.connectionId,
              chatId,
              rootMessageId,
              subjectType: outcome.subject.type,
              subjectId: outcome.subject.id,
              createdAt: new Date(),
            })
            .execute();
        const refused = outcome.refusedFiles ?? [];
        await this.setInbound(connection, id, {
          state: 'handled',
          reason: null,
          subjectType: outcome.subject.type,
          subjectId: outcome.subject.id,
          resultId: outcome.resultId ?? null,
          senderName: name,
          refusedFiles: refused.length ? refused : null,
        });
      });
    } catch (error) {
      if (!(error instanceof MessagingIgnored)) throw error;
      await this.setInbound(this.root(), id, {
        state: 'ignored',
        reason: error.reason.slice(0, 32),
      });
    }
  }

  private async sendClaimed(
    app: MessagingRow,
    row: MessagingRow,
    now: Date,
  ): Promise<void> {
    if (!(await this.claim(OUTBOUND, row, now))) return;
    const id = str(row.id);
    const finish = (values: MessagingRow) =>
      this.root()
        .query.updateTable(OUTBOUND)
        .set({ claimedUntil: null, nextAttemptAt: null, ...values })
        .where('id', '=', id)
        .execute();
    const handler = row.subjectType
      ? this.registry?.handlerFor(row.subjectType)
      : undefined;
    try {
      let text = str(row.content);
      let payload = parseJson<unknown>(row.payload);
      const prepared = await handler?.prepare?.({
        channel: this,
        outbound: row,
      });
      if (prepared) {
        text = prepared.text;
        payload = prepared.payload;
        await this.root()
          .query.updateTable(OUTBOUND)
          .set({
            content: text,
            payload: payload ?? null,
          })
          .where('id', '=', id)
          .execute();
      }
      // A chat in no platform is recorded as sent, as it never can be.
      const sentMessageId = (await this.isOffline(str(row.chatId)))
        ? `offline:${id}`
        : await this.send(app, {
            chatId: str(row.chatId),
            messageId: str(row.targetMessageId),
            text,
            uuid: id,
            payload,
            kind: str(row.kind),
            subject: row.subjectType
              ? { type: str(row.subjectType), id: str(row.subjectId) }
              : null,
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
      const wait = this.isPermanent(error)
        ? undefined
        : MESSAGING_BACKOFF_MINUTES[attempts - 1];
      await finish({
        state: wait === undefined ? 'failed' : 'pending',
        attempts,
        lastError: this.errorCode(error).slice(0, 64),
        nextAttemptAt:
          wait === undefined ? null : new Date(Date.now() + wait * 60_000),
      });
      if (wait === undefined) await this.undelivered(row);
    }
  }

  private async refuseClaimed(row: MessagingRow, now: Date): Promise<void> {
    if (!(await this.claim(OUTBOUND, row, now))) return;
    await this.root()
      .query.updateTable(OUTBOUND)
      .set({
        state: 'failed',
        attempts: Number(row.attempts) + 1,
        lastError: MESSAGING_OFF,
        claimedUntil: null,
        nextAttemptAt: null,
      })
      .where('id', '=', str(row.id))
      .execute();
    await this.undelivered(row);
  }

  private async undelivered(row: MessagingRow): Promise<void> {
    const handler = row.subjectType
      ? this.registry?.handlerFor(row.subjectType)
      : undefined;
    try {
      await handler?.onUndelivered?.({ channel: this, outbound: row });
    } catch (error) {
      this.logger.warn(
        { error: String(error) },
        'An undelivered message could not be reported.',
      );
    }
  }

  /** A message the platform took for sending and later says it could not deliver. */
  protected async deliveryFailed(
    sentMessageId: string,
    code: string,
  ): Promise<void> {
    const row = await this.scoped(OUTBOUND)
      .where('sentMessageId', '=', sentMessageId)
      .executeTakeFirst();
    if (!row || row.state === 'failed') return;
    await this.root()
      .query.updateTable(OUTBOUND)
      .set({ state: 'failed', lastError: code.slice(0, 64) })
      .where('id', '=', str(row.id))
      .execute();
    await this.undelivered(row);
  }

  /**
   * Marks a chat shared with another organization, once the platform shows it is: whether a chat is shared is read when
   * it first appears, and one registered as the bot joined may be shared only later.
   */
  protected async markExternal(chatId: string): Promise<void> {
    await this.root()
      .query.updateTable(CHATS)
      .set({ external: true, updatedAt: new Date() })
      .where('platform', '=', this.platform)
      .where('connectionId', '=', this.connectionId)
      .where('chatId', '=', chatId)
      .where('external', '=', false)
      .execute();
  }

  /** Registers a chat the bot was just added to, where the platform says so, and tells the handlers (`chatAdded`). */
  async addChat(chatId: string): Promise<void> {
    const app = await this.app();
    if (!app?.enabled || (await this.messagingOff())) return;
    const chat = await this.chatOf(app, chatId, {});
    for (const handler of this.handlers())
      await handler.chatAdded?.({ channel: this, chat });
  }

  /** Binds one of this channel's chats to a business record, or unbinds it with `null`; false when there is no such chat. */
  async bindChat(
    connection: DatabaseConnection,
    chatId: string,
    subject: MessagingSubject | null,
  ): Promise<boolean> {
    const result = await connection.query
      .updateTable(CHATS)
      .set({
        subjectType: subject?.type ?? null,
        subjectId: subject?.id ?? null,
        updatedAt: new Date(),
      })
      .where('platform', '=', this.platform)
      .where('connectionId', '=', this.connectionId)
      .where('chatId', '=', chatId)
      .execute();
    return Number(result.updatedCount ?? 0) > 0;
  }

  /**
   * A failed outbound message of this channel goes round again from its first attempt, when it is bound to `subject`
   * if one is given; false when there is no such failed one.
   */
  async retry(
    outboundId: string,
    subject?: MessagingSubject,
  ): Promise<boolean> {
    let query = this.root()
      .query.updateTable(OUTBOUND)
      .set({
        state: 'pending',
        attempts: 0,
        nextAttemptAt: new Date(),
        lastError: null,
      })
      .where('id', '=', outboundId)
      .where('platform', '=', this.platform)
      .where('connectionId', '=', this.connectionId)
      .where('state', '=', 'failed');
    if (subject)
      query = query
        .where('subjectType', '=', subject.type)
        .where('subjectId', '=', subject.id);
    const result = await query.execute();
    return result.updatedCount === 1;
  }

  /** What waited in this chat, or failed there, is tried again. */
  async requeueChat(chatId: string): Promise<number> {
    const result = await this.root()
      .query.updateTable(INBOUND)
      .set({
        state: 'pending',
        attempts: 1,
        nextAttemptAt: new Date(),
        reason: null,
      })
      .where('platform', '=', this.platform)
      .where('connectionId', '=', this.connectionId)
      .where('chatId', '=', chatId)
      .where('state', 'in', ['waiting', 'failed'])
      .execute();
    return Number(result.updatedCount ?? 0);
  }

  /** Takes a chat's new name, as the platform says it now, where the chat is known and its name changed. */
  async renameChat(chatId: string, name: string | null): Promise<void> {
    const named = name?.trim();
    if (!named) return;
    await this.root()
      .query.updateTable(CHATS)
      .set({ name: named, updatedAt: new Date() })
      .where('platform', '=', this.platform)
      .where('connectionId', '=', this.connectionId)
      .where('chatId', '=', chatId)
      .where((w) => w.or([w('name', 'is', null), w('name', '!=', named)]))
      .execute();
  }

  /**
   * Forgets a chat that is gone: what waits or failed in it, what is not yet sent there, and its threads, so replies on
   * their records stay there. What was sent stays. Written in again, the chat comes back unbound.
   */
  async removeChat(chatId: string): Promise<boolean> {
    return this.root().transaction(async (connection) => {
      const chat = await connection.query
        .selectFrom(CHATS)
        .selectAll()
        .where('platform', '=', this.platform)
        .where('connectionId', '=', this.connectionId)
        .where('chatId', '=', chatId)
        .executeTakeFirst();
      if (chat)
        for (const handler of this.handlers())
          await handler.chatRemoved?.({ channel: this, connection, chat });
      const removed = await connection.query
        .deleteFrom(CHATS)
        .where('platform', '=', this.platform)
        .where('connectionId', '=', this.connectionId)
        .where('chatId', '=', chatId)
        .execute();
      await connection.query
        .deleteFrom(INBOUND)
        .where('platform', '=', this.platform)
        .where('connectionId', '=', this.connectionId)
        .where('chatId', '=', chatId)
        .execute();
      await connection.query
        .deleteFrom(OUTBOUND)
        .where('platform', '=', this.platform)
        .where('connectionId', '=', this.connectionId)
        .where('chatId', '=', chatId)
        .where('state', '!=', 'sent')
        .execute();
      await connection.query
        .deleteFrom(THREADS)
        .where('platform', '=', this.platform)
        .where('connectionId', '=', this.connectionId)
        .where('chatId', '=', chatId)
        .execute();
      return Number(removed.deletedCount ?? 0) > 0;
    });
  }

  /** Handled and ignored messages and sent ones are kept for a month; what still needs a person is kept until dealt with. */
  async prune(now: Date = new Date()): Promise<void> {
    const before = new Date(now.getTime() - RETENTION_DAYS * DAY_MS);
    await this.root()
      .query.deleteFrom(INBOUND)
      .where('platform', '=', this.platform)
      .where('connectionId', '=', this.connectionId)
      .where('state', 'in', ['handled', 'ignored'])
      .where('createdAt', '<', before)
      .execute();
    await this.root()
      .query.deleteFrom(OUTBOUND)
      .where('platform', '=', this.platform)
      .where('connectionId', '=', this.connectionId)
      .where('state', '=', 'sent')
      .where('createdAt', '<', before)
      .execute();
  }
}
