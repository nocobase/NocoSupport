import {
  createServiceToken,
  type ServiceToken,
} from '@nocobase/service-provider';

import type { FeishuChannel } from './channel.js';

import type { FeishuDomain, FeishuGateway, FeishuGroup } from './gateway.js';

/** What a gateway is made for: a saved connection's, or credentials being checked before they are saved. */
export interface FeishuGatewayInput {
  /** The connection's id; null for credentials not saved yet. */
  readonly connectionId: string | null;
  readonly appId: string;
  readonly appSecret: string;
  readonly domain: FeishuDomain;
  /** The bot's name as last known, or what the business calls it. */
  readonly name: string | null;
}

/** A file to send with an outbound message. `id` is how the message's words name it (`![name](attachment://id)`). */
export interface FeishuOutboundFile {
  readonly id: string;
  readonly filename: string;
  readonly mimeType: string;
  readonly bytes: Uint8Array;
}

/** How many received files a message may bring, how large, and which extensions are never taken. */
export interface FeishuFilePolicy {
  readonly maxFiles: number;
  readonly maxBytes: number;
  /** Lower-case extensions without the dot. */
  readonly blockedExtensions: readonly string[];
}

/**
 * What the business that uses Feishu adds, through `feishuToken.use()`. Every member is optional; the plugin works
 * without any.
 */
export interface FeishuBusiness {
  /** The locale a newly seen chat is kept with; `en-US` when not given. */
  chatLocale?(connectionId: string): string;
  /**
   * A gateway to use in place of Feishu's own for these credentials, such as a demonstration that never reaches Feishu.
   * Answer `undefined` for the real one.
   */
  gateway?(input: FeishuGatewayInput): FeishuGateway | undefined;
  /** The files an outbound message carries, read from its payload; `missing` counts those that could not be read. */
  outboundFiles?(payload: unknown): Promise<{
    readonly files: readonly FeishuOutboundFile[];
    readonly missing: number;
  }>;
  /**
   * What to post in the thread when `count` files of an outbound message were not sent (refused by Feishu or missing).
   * Nothing is posted when it answers null or is not given.
   */
  filesNotSent?(input: {
    readonly connectionId: string;
    /** The words the message was sent with, to say it in their language. */
    readonly text: string;
    readonly count: number;
  }): Promise<string | null>;
  /** The policy for received files; without it, up to 50 files of up to 30 MB each. */
  filePolicy?(): FeishuFilePolicy;
  /**
   * How a kept file of a rich text is marked where it stood, by its Feishu key; the business replaces the marker with the
   * stored file (`MessagingChannel.fileKeys`). Without it a kept file leaves no mark in the words.
   */
  fileMarker?(key: string): string;
  /**
   * What the words say in place of a file not kept, and of a message the words cannot carry, in the locale messages are
   * read in. Without it, the plugin's own server locale (`message.attachment`, `message.nonText`).
   */
  notes?(locale: string): {
    readonly attachment: string;
    nonText(type: string): string;
  };
  /**
   * The error code recorded for a reply into a topic closed in Feishu, which is never retried; Feishu's own code
   * (`230019`) when not given.
   */
  readonly topicClosedCode?: string;
}

/** Whom a check of credentials found: the bot. */
export interface FeishuBotIdentity {
  readonly openId: string;
  readonly name: string;
}

export interface FeishuService {
  /** The messaging channel of a connection, added to the messaging service the first time it is asked for. */
  channel(connectionId: string): FeishuChannel;
  /** The channels made so far, one per connection. */
  channels(): readonly FeishuChannel[];
  /** The API client of a saved Feishu connection. */
  client(connectionId: string): Promise<FeishuGateway>;
  /** Checks credentials with Feishu before they are saved, and says whose bot they are. Throws `FeishuApiError`. */
  inspect(
    credentials: {
      readonly appId: string;
      readonly appSecret: string;
      readonly domain: FeishuDomain;
    },
    options?: { readonly name?: string | null },
  ): Promise<FeishuBotIdentity>;
  /**
   * The groups a connection's bot is in, where the `feishu` notification channel type can post. Throws
   * `FeishuApiError`: `CONNECTION_NOT_FOUND`, `NOTIFICATIONS_OFF` while the capability is off, or Feishu's own code.
   */
  postableGroups(connectionId: string): Promise<readonly FeishuGroup[]>;
  /** The gateway for credentials, as the business's `gateway` hook or Feishu's own. */
  gatewayFor(input: FeishuGatewayInput): FeishuGateway;
  /** Adds what the business supplies; a later call replaces the hooks it names. */
  use(business: FeishuBusiness): void;
  readonly business: FeishuBusiness;
}

export const feishuToken: ServiceToken<FeishuService> =
  createServiceToken<FeishuService>('@nocobase/app-plugin-feishu/service');
