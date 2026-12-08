import type { MessagingRefusedFile } from '@nocobase/app-plugin-messaging/server';
import {
  createServiceToken,
  type ServiceToken,
} from '@nocobase/service-provider';

import type { SlackChannel } from './channel.js';
import type {
  SlackBotIdentity,
  SlackChannelSummary,
  SlackGateway,
} from './gateway.js';

/** What a gateway is made for: a saved connection's, or tokens being checked before they are saved. */
export interface SlackGatewayInput {
  /** The connection's id; null for tokens not saved yet. */
  readonly connectionId: string | null;
  readonly botToken: string;
  readonly appToken: string;
  /** The bot's name, as the connection's last test found it or the business calls it. */
  readonly name: string | null;
  /** The workspace's name, as the connection's last test found it. */
  readonly teamName: string | null;
}

/** A file to send with an outbound message. */
export interface SlackOutboundFile {
  readonly filename: string;
  readonly bytes: Uint8Array;
}

/** A file a received message brought, as it is kept with the message until the message is handled. */
export interface SlackFileRef {
  readonly id: string;
  /** Slack's name for it; a file shared from another workspace comes with its id alone, and is named once fetched. */
  readonly name: string | null;
  readonly mimeType: string | null;
  readonly url: string | null;
  readonly size?: number | null;
}

/**
 * What the business that uses Slack adds, through `slackToken.use()`. Every member is optional; the plugin works
 * without any.
 */
export interface SlackBusiness {
  /** The locale a newly seen chat is kept with; `en-US` when not given. */
  chatLocale?(connectionId: string): string;
  /**
   * A gateway to use in place of Slack's own for these tokens, such as a demonstration that never reaches Slack.
   * Answer `undefined` for the real one.
   */
  gateway?(input: SlackGatewayInput): SlackGateway | undefined;
  /** The words an outbound message is posted with, from its text, such as without what its files carry. */
  outboundText?(text: string): string;
  /** The files an outbound message carries, read from its payload; `missing` counts those that could not be read. */
  outboundFiles?(payload: unknown): Promise<{
    readonly files: readonly SlackOutboundFile[];
    readonly missing: number;
  }>;
  /**
   * What to post in the thread when `count` files of an outbound message were not sent (refused by Slack or missing).
   * Nothing is posted when it answers null or is not given.
   */
  filesNotSent?(input: {
    readonly connectionId: string;
    /** The words the message was sent with, to say it in their language. */
    readonly text: string;
    readonly count: number;
  }): Promise<string | null>;
  /**
   * Downloads a received message's files under the business's policy (count, size, type), each refused one with why.
   * `download` answers the file under its final name (Slack's, or `fallbackName` with an extension by its type).
   * Without it, every file up to `SLACK_DEFAULT_FILE_BYTES` is downloaded.
   */
  inboundFiles?(
    refs: readonly (SlackFileRef & { readonly fallbackName: string })[],
    download: (ref: SlackFileRef, maxBytes: number) => Promise<File>,
  ): Promise<{
    readonly files: readonly File[];
    readonly refused: readonly MessagingRefusedFile[];
  }>;
}

export interface SlackService {
  /** The Web API client of a saved Slack connection, for reading channels and people without Socket Mode. */
  client(connectionId: string): Promise<SlackGateway>;
  /** The messaging channel of a connection, added to the messaging service the first time it is asked for. */
  channel(connectionId: string): SlackChannel;
  /** The channels made so far, one per connection. */
  channels(): readonly SlackChannel[];
  /**
   * Checks both tokens with Slack before they are saved, and says whose bot it is. Throws `SlackApiError`, whose
   * `field` names the token Slack refused.
   */
  inspect(
    tokens: { readonly botToken: string; readonly appToken: string },
    options?: {
      readonly name?: string | null;
      readonly teamName?: string | null;
    },
  ): Promise<SlackBotIdentity>;
  /**
   * The channels a connection's bot is a member of, where the `slack` notification channel type can post. Throws
   * `SlackApiError`: `CONNECTION_NOT_FOUND`, `NOTIFICATIONS_OFF` while the capability is off, `BOT_TOKEN_MISSING`, or
   * Slack's own code.
   */
  postableChannels(
    connectionId: string,
  ): Promise<readonly SlackChannelSummary[]>;
  /** The gateway for tokens, as the business's `gateway` hook or Slack's own. */
  gatewayFor(input: SlackGatewayInput): SlackGateway;
  /** Adds what the business supplies; a later call replaces the hooks it names. */
  use(business: SlackBusiness): void;
  readonly business: SlackBusiness;
}

export const slackToken: ServiceToken<SlackService> =
  createServiceToken<SlackService>('@nocobase/app-plugin-slack/service');
