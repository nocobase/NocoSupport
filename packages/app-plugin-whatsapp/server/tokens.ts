import type { MessagingSubject } from '@nocobase/app-plugin-messaging/server';
import {
  createServiceToken,
  type ServiceToken,
} from '@nocobase/service-provider';

import type { WhatsappChannel } from './channel.js';
import type { NumberStanding, WhatsAppChannel } from './cloud-api.js';
import type {
  MetaTemplate,
  TemplateComponent,
  TemplateObstacle,
} from './templates.js';

/** A file to send with an outbound message, by the id the business keeps it under (`payload.fileIds`). */
export interface WhatsappOutboundFile {
  readonly id: string;
  readonly filename: string;
  readonly mimeType: string;
  readonly bytes: Uint8Array;
}

/** What a template of a connection looks like as last read from Meta, with what sending it needs. */
export interface WhatsappTemplate extends MetaTemplate {
  /** The body's variables, each once, in the order Meta takes their values. */
  readonly variables: string[];
  /** Why it cannot be sent by `fillTemplate`; null when it can. */
  readonly obstacle: TemplateObstacle | null;
}

/** A template filled in: what it says, as the business keeps it, and the outbound payload that sends it. */
export interface WhatsappFilledTemplate {
  readonly content: string;
  readonly payload: { readonly template: unknown };
  /** Variables left without a value. */
  readonly missing: readonly string[];
}

/** How the last template copy of a connection went. */
export interface WhatsappTemplateSync {
  /** When a copy last succeeded; null when none has. */
  readonly syncedAt: Date | null;
  /** The last copy's error, when it failed; null when it succeeded. */
  readonly error: string | null;
}

/**
 * What the business that uses WhatsApp adds, through `whatsappToken.use()`. Every member is optional; the plugin works
 * without any.
 */
export interface WhatsappBusiness {
  /** The locale a newly seen conversation is kept with; `en-US` when not given. */
  chatLocale?(connectionId: string): string;
  /**
   * A Cloud API client of the business's own for these credentials, used in place of Meta's for reading the number's
   * standing, sending messages and fetching media: for example one that answers locally and never reaches Meta. Answer
   * `undefined` for Meta's own. Templates are still copied from and sent through Meta's Graph API.
   */
  gateway?(input: WhatsappGatewayInput): WhatsAppChannel | undefined;
  /**
   * The message a received message hangs off, which names the thread it is handled in: the conversation's current
   * thread, or the message itself to start a new one. Without it every message starts its own thread.
   */
  threadRoot?(input: {
    readonly connectionId: string;
    readonly chatId: string;
    readonly messageId: string;
  }): Promise<string>;
  /**
   * What a conversation seen for the first time is bound to, such as the company of the one contact with this number,
   * and data for the business's `chatRegistered`. Null leaves it unbound.
   */
  chatSubject?(input: {
    readonly connectionId: string;
    readonly chatId: string;
    /** The customer's number in digits; empty for one who shares only a username. */
    readonly waId: string;
    readonly profileName: string | null;
  }): Promise<{
    readonly subject: MessagingSubject;
    readonly data?: Readonly<Record<string, unknown>>;
  } | null>;
  /** The words that stand for a message with no words and no file, such as a location or a contact card. */
  nonTextWords?(input: {
    readonly type: string;
    readonly locale: string;
  }): Promise<string>;
  /** The files an outbound message carries, by the ids in `payload.fileIds`; an id left out counts as missing. */
  outboundFiles?(payload: {
    readonly fileIds: readonly string[];
  }): Promise<readonly WhatsappOutboundFile[]>;
  /**
   * What to send after an outbound message when `count` of its files were not sent (refused by Meta or missing).
   * Nothing is sent when it answers null or is not given.
   */
  filesNotSent?(input: {
    readonly connectionId: string;
    /** The words the message was sent with, to say it in their language. */
    readonly text: string;
    readonly count: number;
  }): Promise<string | null>;
}

/** Credentials to check before they are saved. */
export interface WhatsappCredentials {
  readonly accessToken: string;
  readonly appSecret: string;
}

/** What a Cloud API client is made for: a saved connection's credentials, or credentials being checked before they are saved. */
export interface WhatsappGatewayInput extends WhatsappCredentials {
  /** The connection's id; null for credentials not saved yet. */
  readonly connectionId: string | null;
}

export interface WhatsappService {
  /** The messaging channel of a connection, added to the messaging service the first time it is asked for. */
  channel(connectionId: string): WhatsappChannel;
  /** The channels made so far, one per connection. */
  channels(): readonly WhatsappChannel[];
  /** Reads a number's standing with these credentials before they are saved. Throws `ChannelError`. */
  inspect(
    credentials: WhatsappCredentials,
    phoneNumberId: string,
  ): Promise<NumberStanding>;
  /**
   * The Cloud API client for credentials: the business's `gateway` hook's, or Meta's own at the configured Graph address.
   */
  cloudApi(
    credentials: WhatsappCredentials & {
      readonly connectionId?: string | null;
    },
  ): WhatsAppChannel;
  /** A new verify token for Meta's subscription check, to save as the connection's `verifyToken`. */
  newVerifyToken(): string;
  /**
   * Meta's subscription check (a GET with `hub.mode`, `hub.verify_token` and `hub.challenge`): the challenge to answer
   * when the token is the connection's, otherwise null. The connections webhook route takes only POST, so an App serves
   * this at the address it gives Meta.
   */
  verifySubscription(
    connectionId: string,
    query: {
      readonly mode?: string;
      readonly verifyToken?: string;
      readonly challenge?: string;
    },
  ): Promise<string | null>;
  /**
   * Copies the business account's templates from Meta (settings `wabaId`), recorded as a `templates` run of the
   * connection. Answers the run's outcome; a connection without a business account is not copied (`null`).
   */
  syncTemplates(
    connectionId: string,
  ): Promise<{ readonly state: string; readonly error?: string } | null>;
  /** How the last copy went, from the connection's `templates` runs. */
  templateSync(connectionId: string): Promise<WhatsappTemplateSync>;
  /** The connection's templates as last copied. */
  templates(connectionId: string): Promise<readonly WhatsappTemplate[]>;
  /** A template filled in with values; null when there is no such template or it cannot be sent. */
  fillTemplate(
    connectionId: string,
    templateId: string,
    values: Readonly<Record<string, string>>,
  ): Promise<WhatsappFilledTemplate | null>;
  /** When the connection last received a webhook, from the connections inbox; null when none is kept. */
  lastWebhookAt(connectionId: string): Promise<Date | null>;
  /** Adds what the business supplies; a later call replaces the hooks it names. */
  use(business: WhatsappBusiness): void;
  readonly business: WhatsappBusiness;
}

export type { MetaTemplate, TemplateComponent, TemplateObstacle };

export const whatsappToken: ServiceToken<WhatsappService> =
  createServiceToken<WhatsappService>('@nocobase/app-plugin-whatsapp/service');
