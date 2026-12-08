import type { MessagingRefusedFile } from '@nocobase/app-plugin-messaging/server';
import {
  createServiceToken,
  type ServiceToken,
} from '@nocobase/service-provider';

import type { TeamsChannel } from './channel.js';
import type { TeamsFileRef } from './files.js';
import type { TeamsCredentials, TeamsGateway } from './gateway.js';
import type { FileConsent, TeamsGraph } from './graph.js';

/** What a client is made for: a saved connection's credentials, or credentials being checked before they are saved. */
export interface TeamsGatewayInput extends TeamsCredentials {
  /** The connection's id; null for credentials not saved yet. */
  readonly connectionId: string | null;
}

/** A file to send with an outbound message, by the id the business knows it by (progress is kept per id). */
export interface TeamsOutboundFile {
  readonly id: string;
  readonly filename: string;
  readonly mimeType: string;
  readonly bytes: Uint8Array;
}

/**
 * What the business that uses Teams adds, through `teamsToken.use()`. Every member is optional; the plugin works
 * without any.
 */
export interface TeamsBusiness {
  /** The locale a newly seen chat is kept with; `en-US` when not given. */
  chatLocale?(connectionId: string): string;
  /**
   * A Bot Framework client of the business's own for these credentials, used in place of Microsoft's for signing in,
   * reading members and channels, and posting: for example one that answers locally and never reaches Microsoft. Answer
   * `undefined` for Microsoft's own.
   */
  gateway?(input: TeamsGatewayInput): TeamsGateway | undefined;
  /**
   * The Graph client of the business's own for these credentials, used in place of Microsoft Graph for file consent and
   * channel documents; answer `undefined` for Graph's own. Give it together with `gateway` so neither reaches Microsoft.
   */
  graph?(input: TeamsGatewayInput): TeamsGraph | undefined;
  /**
   * The files an outbound message carries, by the ids in `payload.fileIds`. An id it does not answer counts as a file
   * not sent.
   */
  outboundFiles?(payload: {
    readonly fileIds: readonly string[];
  }): Promise<{ readonly files: readonly TeamsOutboundFile[] }>;
  /**
   * What to post in the thread when `count` files of an outbound message were not sent (refused or missing, with
   * `payload.filesLeft` added). Nothing is posted when it answers null or is not given.
   */
  filesNotSent?(input: {
    readonly connectionId: string;
    /** The words the message was sent with, to say it in their language. */
    readonly text: string;
    readonly count: number;
  }): Promise<string | null>;
  /**
   * Downloads a received message's files under the business's policy (count, size, type), each refused one with why.
   * Without it, every file up to `TEAMS_DEFAULT_FILE_BYTES` is downloaded.
   */
  inboundFiles?(
    refs: readonly TeamsFileRef[],
    download: (ref: TeamsFileRef, maxBytes: number) => Promise<File>,
  ): Promise<{
    readonly files: readonly File[];
    readonly refused: readonly MessagingRefusedFile[];
  }>;
  /**
   * A signed activity reached the connection, at most once a minute per connection: for a settings page to say the
   * messaging endpoint works.
   */
  activity?(connectionId: string): Promise<void>;
}

export interface TeamsService {
  /** The messaging channel of a connection, added to the messaging service the first time it is asked for. */
  channel(connectionId: string): TeamsChannel;
  /** The channels made so far, one per connection. */
  channels(): readonly TeamsChannel[];
  /** Signs the bot in with these credentials before they are saved. Throws `TeamsApiError`. */
  inspect(credentials: TeamsCredentials): Promise<void>;
  /** The Bot Framework client for credentials: the business's `gateway` hook's, or Microsoft's own. */
  gatewayFor(
    credentials: TeamsCredentials & { readonly connectionId?: string | null },
  ): TeamsGateway;
  /** The Graph client for credentials, always through the bot's own tenant: the business's `graph` hook's, or Graph's own. */
  graphFor(
    credentials: TeamsCredentials & { readonly connectionId?: string | null },
  ): TeamsGraph;
  /** Whether the tenant granted the bot `Sites.Selected`, which channel files need; `notGranted` without a connection. */
  fileConsent(connectionId: string): Promise<FileConsent>;
  /**
   * Whether a request's token is the Bot Framework's, for the connection's bot and the activity's service address, without
   * storing anything: for an address that answers a disabled connection.
   */
  verify(
    connectionId: string,
    request: {
      readonly authorization: string | undefined;
      readonly body: string;
    },
  ): Promise<boolean>;
  /** The package an administrator uploads to Teams so the bot can be added to a team. */
  appPackage(input: {
    readonly appId: string;
    readonly origin: string;
  }): Uint8Array;
  /** Adds what the business supplies; a later call replaces the hooks it names. */
  use(business: TeamsBusiness): void;
  readonly business: TeamsBusiness;
}

export const teamsToken: ServiceToken<TeamsService> =
  createServiceToken<TeamsService>('@nocobase/app-plugin-teams/service');
