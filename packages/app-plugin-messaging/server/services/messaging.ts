import { randomUUID } from 'node:crypto';

import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';

import { CHATS, OUTBOUND, THREADS, type MessagingChannel } from '../channel.js';
import type { MessagingChatRef, MessagingService } from '../tokens.js';
import type {
  MessagingHandler,
  MessagingInbound,
  MessagingLogger,
  MessagingOutboundInput,
  MessagingRow,
  MessagingSubject,
} from '../types.js';

const key = (platform: string, connectionId: string) =>
  `${platform}\n${connectionId}`;

export class DefaultMessagingService implements MessagingService {
  private readonly registered = new Map<string, MessagingChannel>();
  private readonly handlerList: MessagingHandler[] = [];

  constructor(
    private readonly database: DatabaseManager,
    private readonly logger: MessagingLogger,
  ) {}

  private root(): DatabaseConnection {
    return this.database.connection();
  }

  addChannel(channel: MessagingChannel): void {
    channel.attach({
      handlers: () => this.handlerList,
      handlerFor: (subjectType) =>
        this.handlerList.find((handler) => handler.subjectType === subjectType),
    });
    this.registered.set(key(channel.platform, channel.connectionId), channel);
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
