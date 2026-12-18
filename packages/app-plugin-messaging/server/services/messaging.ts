import { randomUUID } from 'node:crypto';

import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';

import {
  CHATS,
  INBOUND,
  OUTBOUND,
  THREADS,
  str,
  type MessagingChannel,
} from '../channel.js';
import type {
  MessagingChatRef,
  MessagingChatSummary,
  MessagingService,
} from '../tokens.js';
import type {
  MessagingHandler,
  MessagingInbound,
  MessagingLogger,
  MessagingOutboundInput,
  MessagingRow,
  MessagingSubject,
} from '../types.js';

const count = (value: unknown): number => Number(value ?? 0) || 0;
const dateOf = (value: unknown): Date | null => {
  if (value === null || value === undefined) return null;
  const date =
    value instanceof Date ? value : new Date(value as string | number);
  return Number.isNaN(date.getTime()) ? null : date;
};

const key = (platform: string, connectionId: string) =>
  `${platform}\n${connectionId}`;

/** Whether a connection's `messaging` capability is switched off; never for a platform that declares none. */
export type MessagingSwitch = (connectionId: string) => Promise<boolean>;

export class DefaultMessagingService implements MessagingService {
  private readonly registered = new Map<string, MessagingChannel>();
  private readonly handlerList: MessagingHandler[] = [];

  constructor(
    private readonly database: DatabaseManager,
    private readonly logger: MessagingLogger,
    private readonly messagingOff: MessagingSwitch = () =>
      Promise.resolve(false),
  ) {}

  private root(): DatabaseConnection {
    return this.database.connection();
  }

  addChannel(channel: MessagingChannel): void {
    channel.attach({
      handlers: () => this.handlerList,
      handlerFor: (subjectType) =>
        this.handlerList.find((handler) => handler.subjectType === subjectType),
      messagingOff: (connectionId) => this.messagingOff(connectionId),
    });
    this.registered.set(key(channel.platform, channel.connectionId), channel);
  }

  removeChannel(platform: string, connectionId: string): void {
    this.registered.delete(key(platform, connectionId));
  }

  channel(
    platform: string,
    connectionId: string,
  ): MessagingChannel | undefined {
    return this.registered.get(key(platform, connectionId));
  }

  channels(): readonly MessagingChannel[] {
    return [...this.registered.values()];
  }

  handle(handler: MessagingHandler): void {
    if (
      this.handlerList.some(
        (known) => known.subjectType === handler.subjectType,
      )
    )
      throw new Error(
        `A messaging handler for "${handler.subjectType}" is registered already.`,
      );
    this.handlerList.push(handler);
  }

  async receive(
    platform: string,
    connectionId: string,
    inbound: MessagingInbound,
  ): Promise<void> {
    const channel = this.channel(platform, connectionId);
    if (!channel)
      throw new Error(`No messaging channel for ${platform} ${connectionId}.`);
    await channel.store(inbound);
  }

  async send(
    connection: DatabaseConnection,
    outbound: MessagingOutboundInput,
  ): Promise<string> {
    if (outbound.key) {
      const known = await connection.query
        .selectFrom(OUTBOUND)
        .select('id')
        .where('key', '=', outbound.key)
        .executeTakeFirst();
      if (known) return String(known.id);
    }
    const id = randomUUID();
    const now = new Date();
    await connection.query
      .insertInto(OUTBOUND)
      .values({
        id,
        platform: outbound.platform,
        connectionId: outbound.connectionId,
        key: outbound.key ?? id,
        subjectType: outbound.subject?.type ?? null,
        subjectId: outbound.subject?.id ?? null,
        resultId: outbound.resultId ?? null,
        kind: outbound.kind,
        chatId: outbound.chatId,
        targetMessageId: outbound.targetMessageId,
        content: outbound.text,
        payload: outbound.payload ?? null,
        state: 'pending',
        attempts: 0,
        nextAttemptAt: now,
        createdAt: now,
      })
      .execute();
    return id;
  }

  async bindChat(
    connection: DatabaseConnection,
    chat: MessagingChatRef,
    subject: MessagingSubject | null,
  ): Promise<boolean> {
    const channel = this.channel(chat.platform, chat.connectionId);
    if (channel) return channel.bindChat(connection, chat.chatId, subject);
    const result = await connection.query
      .updateTable(CHATS)
      .set({
        subjectType: subject?.type ?? null,
        subjectId: subject?.id ?? null,
        updatedAt: new Date(),
      })
      .where('platform', '=', chat.platform)
      .where('connectionId', '=', chat.connectionId)
      .where('chatId', '=', chat.chatId)
      .execute();
    return Number(result.updatedCount ?? 0) > 0;
  }

  async requeue(chat: MessagingChatRef): Promise<number> {
    const channel = this.channel(chat.platform, chat.connectionId);
    return channel ? channel.requeueChat(chat.chatId) : 0;
  }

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
      .where('state', '=', 'failed');
    if (subject)
      query = query
        .where('subjectType', '=', subject.type)
        .where('subjectId', '=', subject.id);
    const result = await query.execute();
    return result.updatedCount === 1;
  }

  async chats(filter: {
    readonly platform?: string;
    readonly connectionId?: string;
    readonly subject?: MessagingSubject;
  }): Promise<MessagingRow[]> {
    let query = this.root().query.selectFrom(CHATS).selectAll();
    if (filter.platform) query = query.where('platform', '=', filter.platform);
    if (filter.connectionId)
      query = query.where('connectionId', '=', filter.connectionId);
    if (filter.subject)
      query = query
        .where('subjectType', '=', filter.subject.type)
        .where('subjectId', '=', filter.subject.id);
    return query.orderBy('createdAt', 'desc').orderBy('id', 'asc').execute();
  }

  async chatSummaries(connectionId: string): Promise<MessagingChatSummary[]> {
    const db = this.root().query;
    const [chats, inbound, threads, replies] = await Promise.all([
      db
        .selectFrom(CHATS)
        .selectAll()
        .where('connectionId', '=', connectionId)
        .orderBy('createdAt', 'desc')
        .orderBy('id', 'asc')
        .execute<MessagingRow>(),
      db
        .selectFrom(INBOUND)
        .select((eb) => [
          'chatId',
          'state',
          eb.fn.countAll<number>().as('count'),
          eb.fn.max('createdAt').as('last'),
        ])
        .where('connectionId', '=', connectionId)
        .groupBy(['chatId', 'state'])
        .execute<MessagingRow>(),
      db
        .selectFrom(THREADS)
        .select((eb) => ['chatId', eb.fn.countAll<number>().as('count')])
        .where('connectionId', '=', connectionId)
        .groupBy('chatId')
        .execute<MessagingRow>(),
      db
        .selectFrom(OUTBOUND)
        .select((eb) => ['chatId', eb.fn.countAll<number>().as('count')])
        .where('connectionId', '=', connectionId)
        .where('state', '=', 'failed')
        .groupBy('chatId')
        .execute<MessagingRow>(),
    ]);
    const countOf = (rows: MessagingRow[], chatId: string, state?: string) =>
      rows
        .filter(
          (row) =>
            str(row.chatId) === chatId &&
            (state === undefined || str(row.state) === state),
        )
        .reduce((total, row) => total + count(row.count), 0);
    return chats.map((chat) => {
      const chatId = str(chat.chatId);
      const lastMessageAt = inbound
        .filter((row) => str(row.chatId) === chatId)
        .map((row) => dateOf(row.last))
        .reduce<Date | null>(
          (latest, date) =>
            date && (!latest || date > latest) ? date : latest,
          null,
        );
      return {
        id: str(chat.id),
        platform: str(chat.platform),
        connectionId: str(chat.connectionId),
        chatId,
        name: chat.name ? str(chat.name) : null,
        external: Boolean(chat.external),
        subject:
          chat.subjectType && chat.subjectId
            ? { type: str(chat.subjectType), id: str(chat.subjectId) }
            : null,
        messages: countOf(inbound, chatId),
        threads: countOf(threads, chatId),
        waiting: countOf(inbound, chatId, 'waiting'),
        failed: countOf(inbound, chatId, 'failed'),
        failedReplies: countOf(replies, chatId),
        lastMessageAt,
        createdAt: dateOf(chat.createdAt) ?? new Date(0),
      };
    });
  }

  async retryChat(id: string): Promise<number | null> {
    const chat = await this.root()
      .query.selectFrom(CHATS)
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirst<MessagingRow>();
    if (!chat) return null;
    const ref = {
      platform: str(chat.platform),
      connectionId: str(chat.connectionId),
      chatId: str(chat.chatId),
    };
    // Straight on the tables rather than through the chat's channel, so a chat of a connection not open in this
    // process is tried again all the same; its channel takes the rows up when it drains.
    const requeued = await this.root()
      .query.updateTable(INBOUND)
      .set({
        state: 'pending',
        attempts: 1,
        nextAttemptAt: new Date(),
        reason: null,
      })
      .where('platform', '=', ref.platform)
      .where('connectionId', '=', ref.connectionId)
      .where('chatId', '=', ref.chatId)
      .where('state', 'in', ['waiting', 'failed'])
      .execute();
    const replies = await this.root()
      .query.updateTable(OUTBOUND)
      .set({
        state: 'pending',
        attempts: 0,
        nextAttemptAt: new Date(),
        lastError: null,
      })
      .where('platform', '=', ref.platform)
      .where('connectionId', '=', ref.connectionId)
      .where('chatId', '=', ref.chatId)
      .where('state', '=', 'failed')
      .execute();
    return (
      Number(requeued.updatedCount ?? 0) + Number(replies.updatedCount ?? 0)
    );
  }

  async threads(subject: MessagingSubject): Promise<MessagingRow[]> {
    return this.root()
      .query.selectFrom(THREADS)
      .selectAll()
      .where('subjectType', '=', subject.type)
      .where('subjectId', '=', subject.id)
      .orderBy('createdAt', 'asc')
      .execute();
  }

  async drain(): Promise<void> {
    for (const channel of this.registered.values())
      await channel.drain().catch((error: unknown) => {
        this.logger.warn(
          { platform: channel.platform, error: String(error) },
          'A messaging channel could not be drained.',
        );
      });
  }

  async prune(now: Date = new Date()): Promise<void> {
    for (const channel of this.registered.values()) await channel.prune(now);
  }
}
