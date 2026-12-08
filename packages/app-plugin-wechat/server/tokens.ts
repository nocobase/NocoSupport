import {
  createServiceToken,
  type ServiceToken,
} from '@nocobase/service-provider';

import type { WechatChannel, WechatSignedQuery } from './channel.js';
import type { WechatGateway } from './gateway.js';

/** What a gateway is made for: a saved connection's, or credentials being checked before they are saved. */
export interface WechatGatewayInput {
  /** The connection's id; null for credentials not saved yet. */
  readonly connectionId: string | null;
  readonly corpId: string;
  readonly appSecret: string;
}

/** A file to send with an outbound message; `id` is the business's, kept to resume a send that was cut short. */
export interface WechatOutboundFile {
  readonly id: string;
  readonly filename: string;
  readonly mimeType: string;
  readonly bytes: Uint8Array;
}

/**
 * What the business that uses WeCom adds, through `wechatToken.use()`. Every member is optional; the plugin works
 * without any.
 */
export interface WechatBusiness {
  /** The locale a newly seen chat is kept with; `en-US` when not given. */
  chatLocale?(connectionId: string): string | Promise<string>;
  /**
   * A gateway of the business's own for these credentials, used in place of WeCom's for signing in, listing the
   * accounts, fetching and sending: for example one that answers locally and never reaches WeCom. Answer `undefined` for
   * WeCom's own.
   */
  gateway?(input: WechatGatewayInput): WechatGateway | undefined;
  /**
   * Which record a customer's message continues, as the root message of its thread: there are no threads in WeChat. Answer
   * null for the plugin's default, the chat's latest thread, or the message's own id to start a new one.
   */
  rootOf?(input: {
    readonly connectionId: string;
    readonly chatId: string;
    readonly messageId: string;
  }): Promise<string | null>;
  /** The files an outbound message carries, read from its payload; `missing` counts those that could not be read. */
  outboundFiles?(payload: unknown): Promise<{
    readonly files: readonly WechatOutboundFile[];
    readonly missing: number;
  }>;
  /**
   * What to add to a reply when `count` of its files were not sent (refused by WeCom, missing, or past the five
   * messages). Nothing is added when it answers null or is not given.
   */
  filesNotSent?(input: {
    readonly connectionId: string;
    /** The words the message was sent with, to say it in their language. */
    readonly text: string;
    readonly count: number;
  }): Promise<string | null>;
}

export interface WechatService {
  /** The API client of a saved WeCom connection. Throws when there is none or it has no secret. */
  client(connectionId: string): Promise<WechatGateway>;
  /** The messaging channel of a connection, added to the messaging service the first time it is asked for. */
  channel(connectionId: string): WechatChannel;
  /** The channels made so far, one per connection. */
  channels(): readonly WechatChannel[];
  /** Signs in with WeCom before credentials are saved, which proves the enterprise ID and secret. Throws `WechatApiError`. */
  inspect(input: {
    readonly corpId: string;
    readonly appSecret: string;
  }): Promise<void>;
  /**
   * WeCom's GET check of a callback address: the decrypted `echostr` when the signature is the connection's, else null.
   * The connections webhook route takes only POST, so an App answers this at the address it gave WeCom.
   */
  verifyAddress(
    connectionId: string,
    query: WechatSignedQuery & { readonly echostr?: string },
  ): Promise<string | null>;
  /** Fetches what every enabled connection's accounts received, for callbacks that were lost. */
  syncAll(): Promise<void>;
  /** The gateway for credentials: the business's `gateway` hook's, or WeCom's own. */
  gatewayFor(input: WechatGatewayInput): WechatGateway;
  /** Adds what the business supplies; a later call replaces the hooks it names. */
  use(business: WechatBusiness): void;
  readonly business: WechatBusiness;
}

export const wechatToken: ServiceToken<WechatService> =
  createServiceToken<WechatService>('@nocobase/app-plugin-wechat/service');
