import type { DatabaseConnection } from '@nocobase/db';

import type { MessagingChannel } from './channel.js';

/** A row as the database answers it. */
export type MessagingRow = Record<string, unknown>;

export type MessagingConnectionState =
  'off' | 'connecting' | 'connected' | 'error';

export interface MessagingLogger {
  warn(bindings: Record<string, unknown>, message: string): void;
}

/** What a chat or a thread is bound to in the business, such as a company or a ticket. */
export interface MessagingSubject {
  readonly type: string;
  readonly id: string;
}

/** A message that may concern the business, as the platform delivered it. */
export interface MessagingInbound {
  readonly messageId: string;
  readonly chatId: string;
  /** The message a reply hangs off; the message itself when it starts one. */
  readonly rootMessageId: string;
  readonly senderId: string | null;
  /** Written by someone of the organization running this application. */
  readonly fromOwnTenant: boolean;
  readonly mentionsBot: boolean;
  readonly messageType: string;
  /** The platform's own form of the message, read back only by the platform (`read`). */
  readonly content: string;
  readonly mentions?: readonly unknown[] | null;
}

/** What the platform says about a chat the first time it is seen. */
export interface MessagingChatDetails {
  readonly name: string | null;
  /** Shared with people outside the organization. */
  readonly external: boolean;
  /** What the chat is bound to from the start, when the platform can tell. */
  readonly subject?: MessagingSubject | null;
  /** Anything else the platform could tell, handed to the handlers' `chatRegistered` and never stored by this plugin. */
  readonly data?: Readonly<Record<string, unknown>>;
}

/** A file a message brought that did not reach the business record, and why. */
export interface MessagingRefusedFile {
  readonly name: string;
  readonly reason: string;
}

/** What a platform's `send` is handed: one owed message. */
export interface MessagingSendTarget {
  readonly chatId: string;
  /** The message the reply hangs off. */
  readonly messageId: string;
  readonly text: string;
  /** The outbound row's id: the same across attempts, so a platform that takes an idempotency key posts once. */
  readonly uuid: string;
  readonly payload: unknown;
  readonly kind: string;
  readonly subject: MessagingSubject | null;
}

/** A reply to queue (`MessagingService.send`). */
export interface MessagingOutboundInput {
  /** The business's idempotency key: a second send with the same key queues nothing. A new one when left out. */
  readonly key?: string;
  readonly platform: string;
  readonly connectionId: string;
  readonly chatId: string;
  /** The message the reply hangs off. */
  readonly targetMessageId: string;
  readonly kind: string;
  readonly text: string;
  readonly subject?: MessagingSubject | null;
  /** What the business wrote that this sends, such as a ticket's entry. */
  readonly resultId?: string | null;
  /** What the platform needs besides the words, such as the files (`fileIds`) or a template. */
  readonly payload?: unknown;
}

/** The context every handler hook is given. */
export interface MessagingChannelContext {
  readonly channel: MessagingChannel;
}

export interface MessagingAdmitContext extends MessagingChannelContext {
  /** The channel's settings row. */
  readonly app: MessagingRow;
  /** The transaction the message's waiting is recorded in. */
  readonly connection: DatabaseConnection;
  readonly chat: MessagingRow;
  readonly inbound: MessagingRow;
}

export interface MessagingMessageContext extends MessagingChannelContext {
  readonly app: MessagingRow;
  /** The transaction the business writes in; the message's outcome is recorded in it too. */
  readonly connection: DatabaseConnection;
  readonly chat: MessagingRow;
  /** The thread the message was written in, when one is bound already. */
  readonly thread: MessagingRow | null;
  readonly inbound: MessagingRow;
  /** The message its thread hangs off, as the platform decides it (`rootOf`). */
  readonly rootMessageId: string;
  readonly sender: { readonly id: string | null; readonly name: string | null };
  /** What the message says, mentions written as names (`read`). */
  readonly words: string;
  /** Its files, fetched before the transaction opened. */
  readonly files: readonly File[];
  /** The files that could not be fetched, each with why. */
  readonly refusedFiles: readonly MessagingRefusedFile[];
  /** The files written into the words, by the key their marker there names. */
  readonly fileKeys: ReadonlyMap<File, string>;
  /** The language words the platform writes itself are in, as `locale` answered. */
  readonly locale: string;
}

/** What handling a message came to. */
export type MessagingOutcome =
  | {
      /** What the message went on: a new thread is bound to it. */
      readonly subject: MessagingSubject;
      /** What the business wrote for it, such as a ticket's entry. */
      readonly resultId?: string | null;
      /** The files that did not reach the business record, kept with the message. */
      readonly refusedFiles?: readonly MessagingRefusedFile[];
    }
  | { readonly ignore: string };

/** How a business takes part: one per subject type its threads are bound to. */
export interface MessagingHandler {
  /** The subject type its threads are bound to, such as `ticket`. */
  readonly subjectType: string;
  /**
   * Called first, in a transaction, before the message is read: `{ wait: reason }` keeps it waiting (until `requeue`),
   * such as while its chat is bound to nothing; nothing lets it go on.
   */
  admit?(
    context: MessagingAdmitContext,
  ): Promise<{ readonly wait: string } | undefined>;
  /** The language the platform writes what has no words of its own in, such as a placeholder for a file. */
  locale?(context: MessagingChannelContext): Promise<string>;
  /** Handles a message inside the transaction; throwing retries it with backoff, `MessagingIgnored` ignores it. */
  onMessage(context: MessagingMessageContext): Promise<MessagingOutcome>;
  /** A message that failed its last attempt. */
  onFailed?(
    context: MessagingChannelContext & { readonly inbound: MessagingRow },
  ): Promise<void>;
  /** Called just before an outbound message bound to this subject type is sent: the text (and payload) to send instead. */
  prepare?(
    context: MessagingChannelContext & { readonly outbound: MessagingRow },
  ): Promise<{ readonly text: string; readonly payload: unknown } | undefined>;
  /** An outbound message bound to this subject type that will not be delivered. */
  onUndelivered?(
    context: MessagingChannelContext & { readonly outbound: MessagingRow },
  ): Promise<void>;
  /**
   * Whether a chat is in no platform at all, such as demonstration data: nothing is asked of the platform about it,
   * what is owed to it is recorded as sent, and its senders are named as its stored messages name them.
   */
  offline?(
    context: MessagingChannelContext & { readonly chatId: string },
  ): Promise<boolean>;
  /** A chat registered for the first time, in the transaction that registered it, with what the platform said of it. */
  chatRegistered?(
    context: MessagingChannelContext & {
      readonly connection: DatabaseConnection;
      readonly chat: MessagingRow;
      readonly details: MessagingChatDetails;
    },
  ): Promise<void>;
  /** The bot was added to a chat (`addChat`), registered now or before. */
  chatAdded?(
    context: MessagingChannelContext & { readonly chat: MessagingRow },
  ): Promise<void>;
  /** A chat is being removed (`removeChat`), in its transaction. */
  chatRemoved?(
    context: MessagingChannelContext & {
      readonly connection: DatabaseConnection;
      readonly chat: MessagingRow;
    },
  ): Promise<void>;
}

/** Thrown by `onMessage` to roll its writes back and record the message as ignored, with the reason. */
export class MessagingIgnored extends Error {
  constructor(readonly reason: string) {
    super(`The message is ignored: ${reason}.`);
    this.name = 'MessagingIgnored';
  }
}
