// The `discord` notification channel type: one notification posted as an embed, through a bot connection into the
// channel the message names.

import { createHash } from 'node:crypto';

import {
  connectionsToken,
  hasCapability,
  type OpenConnection,
} from '@nocobase/app-plugin-connections/server';
import type {
  ChannelConfig,
  ChannelContext,
  ChannelInstance,
  ChannelPreparationInput,
  ChannelSendInput,
  ChannelSendResult,
  ValidatedChannelMessage,
} from '@nocobase/app-plugin-notification';

import { DISCORD_PLATFORM } from './channel.js';
import { DISCORD_NS, NOTIFICATIONS_CAPABILITY } from './constants.js';
import { discordInternalToken } from './internal.js';

/** What a notification to Discord says, and where it goes. */
export interface DiscordNotificationMessage {
  /** A `discord` (bot) connection. */
  readonly connectionId: string;
  /** The channel the bot posts in. */
  readonly channelId: string;
  /** The embed's title, cut to 256 characters. */
  readonly title: string;
  /** The embed's text, cut to 4096 characters. */
  readonly content?: string;
  /** Where the title links to: an http(s) address. */
  readonly url?: string;
  /** A short line above the title saying what kind of notice it is, such as `SLA breached`; cut to 256 characters. */
  readonly label?: string;
  /** The embed's side color, as an RGB integer (`0xE5484D`). */
  readonly color?: number;
}

/** The one recipient of a notification to Discord: the connection, and the channel it posts in. */
export interface DiscordNotificationRecipient {
  readonly connectionId: string;
  readonly channelId: string;
}

/** What is posted: the embed, and where. Holds no credential; the connection is opened when it is sent. */
export interface DiscordPreparedNotification {
  readonly connectionId: string;
  readonly channelId: string;
  readonly embed: {
    readonly title: string;
    readonly description?: string;
    readonly url?: string;
    readonly author?: { readonly name: string };
    readonly color?: number;
  };
}

export interface DiscordChannelConfig extends ChannelConfig {
  readonly type: 'discord';
}

const TITLE_LENGTH = 256;
const DESCRIPTION_LENGTH = 4096;
const URL_LENGTH = 2048;
const NONCE_LENGTH = 25;
const SNOWFLAKE = /^\d{17,20}$/u;
const FIELDS = [
  'connectionId',
  'channelId',
  'title',
  'content',
  'url',
  'label',
  'color',
];
const LABEL_LENGTH = 256;
const MAX_COLOR = 0xffffff;
const DISCORD_API = 'https://discord.com/api';

/** `text` cut to `max` UTF-16 units with an ellipsis, never splitting a surrogate pair. */
function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  let cut = text.slice(0, max - 1);
  if (/[\uD800-\uDBFF]$/u.test(cut)) cut = cut.slice(0, -1);
  return `${cut}…`;
}

const failed = (
  code: string,
  message: string,
  category: 'configuration' | 'authentication' | 'content' | 'rate_limit',
  disposition: 'never' | 'same_provider' = 'never',
  retryAfterMs?: number,
): ChannelSendResult => ({
  status: 'failed',
  disposition,
  error: { code, category, message },
  ...(retryAfterMs === undefined ? {} : { retryAfterMs }),
});

/** Discord's Retry-After header, or the `retry_after` it puts in a 429's body, in milliseconds. */
function retryAfter(header: string | null, body: unknown): number | undefined {
  const fromBody: unknown = Reflect.get(Object(body), 'retry_after');
  const seconds =
    header !== null && header.trim()
      ? Number(header)
      : typeof fromBody === 'number'
        ? fromBody
        : Number.NaN;
  return Number.isFinite(seconds) && seconds >= 0
    ? Math.ceil(seconds * 1000)
    : undefined;
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return (await response.json()) as unknown;
  } catch {
    return null;
  }
}

/**
 * The `discord` notification channel. Configure it once (`notification.channels.discord: { type: discord }`); each
 * message names the connection it goes through. A bot connection must have `notifications` switched on.
 */
export class DiscordNotificationChannel implements ChannelInstance<
  DiscordNotificationMessage,
  DiscordNotificationRecipient,
  DiscordPreparedNotification
> {
  static readonly type = 'discord';
  static readonly label = 'Discord';
  static readonly contributor: string = DISCORD_NS;
  /** Nothing to show: where a notification goes is in each message. */
  static summarize(): readonly [] {
    return [];
  }

  constructor(
    private readonly context: ChannelContext,
    _config: DiscordChannelConfig,
  ) {}

  validateMessage(
    input: unknown,
  ): ValidatedChannelMessage<
    DiscordNotificationMessage,
    DiscordNotificationRecipient
  > {
    if (!input || typeof input !== 'object' || Array.isArray(input))
      throw new Error('A Discord message is required.');
    for (const key of Object.keys(input))
      if (!FIELDS.includes(key))
        throw new Error(`Unsupported Discord message field "${key}".`);
    const value = input as Record<string, unknown>;
    const { connectionId, channelId, title, content, url, label, color } =
      value;
    if (typeof connectionId !== 'string' || !connectionId.trim())
      throw new Error('A Discord message needs its connectionId.');
    if (typeof channelId !== 'string' || !SNOWFLAKE.test(channelId))
      throw new Error(
        'A Discord message needs its channelId, 17 to 20 digits.',
      );
    if (typeof title !== 'string' || !title.trim())
      throw new Error('A Discord message needs a title.');
    if (content !== undefined && typeof content !== 'string')
      throw new Error('A Discord message content must be text.');
    if (url !== undefined) {
      if (
        typeof url !== 'string' ||
        url.length > URL_LENGTH ||
        !URL.canParse(url) ||
        !['http:', 'https:'].includes(new URL(url).protocol)
      )
        throw new Error('A Discord message url must be an http(s) address.');
    }
    if (label !== undefined && typeof label !== 'string')
      throw new Error('A Discord message label must be text.');
    if (
      color !== undefined &&
      (typeof color !== 'number' ||
        !Number.isInteger(color) ||
        color < 0 ||
        color > MAX_COLOR)
    )
      throw new Error('A Discord message color is an RGB integer.');
    const message: DiscordNotificationMessage = {
      connectionId: connectionId.trim(),
      channelId,
      title: title.trim(),
      ...(typeof content === 'string' && content.trim()
        ? { content: content.trim() }
        : {}),
      ...(typeof url === 'string' ? { url } : {}),
      ...(typeof label === 'string' && label.trim()
        ? { label: label.trim() }
        : {}),
      ...(typeof color === 'number' ? { color } : {}),
    };
    return {
      message,
      recipients: [
        { connectionId: message.connectionId, channelId: message.channelId },
      ],
    };
  }

  /** The delivery log files a notification under its channel. */
  recipientKey(recipient: DiscordNotificationRecipient): string {
    return recipient.channelId;
  }

  prepare({
    message,
  }: ChannelPreparationInput<
    DiscordNotificationMessage,
    DiscordNotificationRecipient
  >): Promise<DiscordPreparedNotification> {
    return Promise.resolve({
      connectionId: message.connectionId,
      channelId: message.channelId,
      embed: {
        title: truncate(message.title, TITLE_LENGTH),
        ...(message.content
          ? { description: truncate(message.content, DESCRIPTION_LENGTH) }
          : {}),
        ...(message.url ? { url: message.url } : {}),
        ...(message.label
          ? { author: { name: truncate(message.label, LABEL_LENGTH) } }
          : {}),
        ...(message.color === undefined ? {} : { color: message.color }),
      },
    });
  }

  async send({
    message,
    deliveryId,
    signal,
  }: ChannelSendInput<DiscordPreparedNotification>): Promise<ChannelSendResult> {
    const service = this.context.container.resolve(discordInternalToken);
    let connection: OpenConnection | undefined;
    try {
      connection = await this.context.container
        .resolve(connectionsToken)
        .open(message.connectionId);
    } catch {
      return failed(
        'SECRET_UNAVAILABLE',
        'The Discord connection’s credentials cannot be opened.',
        'configuration',
      );
    }
    if (!connection)
      return failed(
        'CONNECTION_NOT_FOUND',
        'The Discord connection does not exist.',
        'configuration',
      );
    if (!connection.enabled)
      return failed(
        'CONNECTION_DISABLED',
        'The Discord connection is disabled.',
        'configuration',
      );
    if (connection.platform !== DISCORD_PLATFORM)
      return failed(
        'CONNECTION_NOT_DISCORD',
        'The connection is not a Discord connection.',
        'configuration',
      );
    if (!hasCapability(connection, NOTIFICATIONS_CAPABILITY))
      return failed(
        'NOTIFICATIONS_OFF',
        'Notifications are switched off on the Discord connection.',
        'configuration',
      );
    const botToken = connection.secrets.botToken;
    if (!botToken)
      return failed(
        'BOT_TOKEN_MISSING',
        'The Discord connection has no bot token.',
        'configuration',
      );
    const api = (service.apiUrl ?? DISCORD_API).replace(/\/+$/u, '');
    return post(
      `${api}/v10/channels/${message.channelId}/messages`,
      {
        embeds: [message.embed],
        allowed_mentions: { parse: [] },
        // A repeat of the same delivery within Discord's few minutes returns the first message.
        nonce: createHash('sha256')
          .update(deliveryId)
          .digest('base64url')
          .slice(0, NONCE_LENGTH),
        enforce_nonce: true,
      },
      { authorization: `Bot ${botToken}` },
      signal,
    );
  }
}

/** Posts once and says what came of it. Errors name Discord's status and code, never the address or a token. */
async function post(
  url: string,
  body: unknown,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<ChannelSendResult> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
      redirect: 'manual',
      signal,
    });
  } catch {
    return {
      status: 'submission_unknown',
      error: signal.aborted
        ? {
            code: 'ABORTED',
            category: 'timeout',
            message: 'Discord did not answer in time.',
          }
        : {
            code: 'UNREACHABLE',
            category: 'network',
            message: 'Discord could not be reached.',
          },
    };
  }
  const answer = await readJson(response);
  if (response.ok) {
    const id: unknown = Reflect.get(Object(answer), 'id');
    return {
      status: 'accepted',
      ...(typeof id === 'string' ? { providerMessageId: id } : {}),
    };
  }
  const status = response.status;
  const discordCode: unknown = Reflect.get(Object(answer), 'code');
  const code = String(
    typeof discordCode === 'number' && discordCode ? discordCode : status,
  );
  const said: unknown = Reflect.get(Object(answer), 'message');
  const message = `Discord answered HTTP ${status}${
    typeof said === 'string' && said ? `: ${said.slice(0, 200)}` : ''
  }.`;
  if (status === 429)
    return failed(
      code,
      message,
      'rate_limit',
      'same_provider',
      retryAfter(response.headers.get('retry-after'), answer),
    );
  if (status >= 500)
    return {
      status: 'submission_unknown',
      error: { code, category: 'provider', message },
    };
  if (status === 401 || status === 403)
    return failed(code, message, 'authentication');
  // A missing channel, or a redirect, which Discord's API never answers.
  if (status === 404 || status < 400)
    return failed(code, message, 'configuration');
  return failed(code, message, 'content');
}

declare module '@nocobase/app-plugin-notification' {
  interface NotificationChannelSchemas {
    discord: {
      readonly message: DiscordNotificationMessage;
      readonly recipient: DiscordNotificationRecipient;
    };
  }
}
