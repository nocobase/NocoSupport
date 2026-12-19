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

/** One chat of a connection as the Chats card lists it: what is bound to it and how its messages stand. */
export interface MessagingChatSummary {
  /** The chat's row id. */
  readonly id: string;
  readonly platform: string;
  readonly connectionId: string;
  /** The platform's id for the chat. */
  readonly chatId: string;
  readonly name: string | null;
  /** Shared with another organization, where the platform has such chats. */
  readonly external: boolean;
  /** The business record the chat is bound to, if any. */
  readonly subject: MessagingSubject | null;
  /** How many received messages are still kept: handled and ignored ones are pruned after 30 days. */
  readonly messages: number;
  /** How many threads were opened in it. */
  readonly threads: number;
  /** Received messages the business keeps waiting, until the chat is requeued. */
  readonly waiting: number;
  /** Received messages whose handling failed for good. */
  readonly failed: number;
  /** Replies that could not be sent for good. */
  readonly failedReplies: number;
  /** When the newest message still kept arrived, or null. */
  readonly lastMessageAt: Date | null;
  readonly createdAt: Date;
}

export interface MessagingService {
  /** Adds a platform connection's channel; its rows are drained and pruned from then on. */
  addChannel(channel: MessagingChannel): void;
  /** Stops future drains and pruning for this connection without deleting its history. */
  removeChannel?(platform: string, connectionId: string): void;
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
  /** A connection's chats with what waits or failed in each, the newest first. */
  chatSummaries(connectionId: string): Promise<MessagingChatSummary[]>;
  /**
   * Tries a chat again: what waited or failed in it goes back to handling, and its failed replies go round again.
   * Answers how many messages it took up, or null when there is no chat by this row id.
   */
  retryChat(id: string): Promise<number | null>;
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
