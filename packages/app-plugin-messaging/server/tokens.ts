import type { DatabaseConnection } from '@nocobase/db';
import {
  createServiceToken,
  type ServiceToken,
} from '@nocobase/service-provider';

import type { MessagingChannel } from './channel.js';
import type {
  MessagingHandler,
  MessagingInbound,
  MessagingOutboundInput,
  MessagingRow,
  MessagingSubject,
} from './types.js';

/** Where a chat is: its platform, the connection it came through, and the platform's id for it. */
export interface MessagingChatRef {
  readonly platform: string;
  readonly connectionId: string;
  readonly chatId: string;
}

export interface MessagingService {
  /** Adds a platform connection's channel; its rows are drained and pruned from then on. */
  addChannel(channel: MessagingChannel): void;
  channel(platform: string, connectionId: string): MessagingChannel | undefined;
  channels(): readonly MessagingChannel[];
  /** Registers the business's handler for one subject type; the first registered also takes messages in new threads. */
  handle(handler: MessagingHandler): void;
  /** Stores a message the moment it arrives, once however often it is delivered, and schedules handling. */
  receive(
    platform: string,
    connectionId: string,
    inbound: MessagingInbound,
  ): Promise<void>;
  /**
   * Queues an outbound message in the caller's transaction, once per `key`. Answers its id, or the id of the one queued
   * before under the same key.
   */
  send(
    connection: DatabaseConnection,
    outbound: MessagingOutboundInput,
  ): Promise<string>;
  /** Binds a chat to a business record, or unbinds it with `null`; false when there is no such chat. */
  bindChat(
    connection: DatabaseConnection,
    chat: MessagingChatRef,
    subject: MessagingSubject | null,
  ): Promise<boolean>;
  /** Hands what waited in a chat, or failed there, back to handling; answers how many. */
  requeue(chat: MessagingChatRef): Promise<number>;
  /** A failed outbound message goes round again from its first attempt; false when there is no failed one by this id. */
  retry(outboundId: string, subject?: MessagingSubject): Promise<boolean>;
  /** The chats bound to a subject, or every chat of a platform. */
  chats(filter: {
    readonly platform?: string;
    readonly connectionId?: string;
    readonly subject?: MessagingSubject;
  }): Promise<MessagingRow[]>;
  /** The threads bound to a subject, oldest first. */
  threads(subject: MessagingSubject): Promise<MessagingRow[]>;
  /** Drains every channel once. */
  drain(): Promise<void>;
  /** Prunes every channel's handled rows. */
  prune(now?: Date): Promise<void>;
}

export const messagingToken: ServiceToken<MessagingService> =
  createServiceToken<MessagingService>(
    '@nocobase/app-plugin-messaging/service',
  );
