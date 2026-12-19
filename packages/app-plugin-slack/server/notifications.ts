// The `slack` notification channel type: one notification posted as a message with a colored bar and a link button,
// through a connection's bot, in a channel the bot is a member of.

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

import { SLACK_PLATFORM } from './channel.js';
import { NOTIFICATIONS_CAPABILITY, SLACK_NS } from './constants.js';
import { SLACK_UNREACHABLE, SlackApiError } from './gateway.js';
import { slackInternalToken } from './internal.js';

/** What a notification to Slack says, and where it goes. */
export interface SlackNotificationMessage {
  /** A `slack` connection with `notifications` switched on. */
  readonly connectionId: string;
  /** The channel the bot posts in (`C…`, or `G…` for an older private channel); the bot must be a member. */
  readonly channelId: string;
  /** The message's heading, cut to 150 characters. */
  readonly title: string;
  /** The message's text, plain, cut to 3000 characters. */
  readonly content?: string;
  /** Where the message's button goes: an http(s) address. */
  readonly url?: string;
  /** The button's words; `Open` without them. */
  readonly linkText?: string;
  /** A short line above the heading saying what kind of notice it is, such as `SLA breached`; cut to 300 characters. */
  readonly label?: string;
  /** The bar beside the message, as `#rrggbb`; none without it. */
  readonly color?: string;
}

/** The one recipient of a notification to Slack: the connection and the channel. */
export interface SlackNotificationRecipient {
  readonly connectionId: string;
  readonly channelId: string;
}

interface SlackPlainText {
  readonly type: 'plain_text';
  readonly text: string;
  readonly emoji: false;
}

/** A Block Kit block, as far as notifications use it. */
export type SlackBlock =
  | {
      readonly type: 'context';
      readonly elements: readonly SlackPlainText[];
    }
  | { readonly type: 'header'; readonly text: SlackPlainText }
  | { readonly type: 'section'; readonly text: SlackPlainText }
  | {
      readonly type: 'actions';
      readonly elements: readonly {
        readonly type: 'button';
        readonly text: SlackPlainText;
        readonly url: string;
        readonly style: 'primary';
      }[];
    };

/** What is posted: the message, and where. Holds no credential; the connection is opened when it is sent. */
export interface SlackPreparedNotification {
  readonly connectionId: string;
  readonly channelId: string;
  /** What a notification or a screen reader says of the message: its heading. */
  readonly text: string;
  readonly blocks: readonly SlackBlock[];
  readonly color?: string;
}

export interface SlackChannelConfig extends ChannelConfig {
  readonly type: 'slack';
}

const TITLE_LENGTH = 150;
const CONTENT_LENGTH = 3000;
const LABEL_LENGTH = 300;
const LINK_TEXT_LENGTH = 75;
const URL_LENGTH = 2048;
const CHANNEL_ID = /^[CG][A-Z0-9]{8,20}$/u;
const COLOR = /^#[0-9a-f]{6}$/iu;
const FIELDS = [
  'connectionId',
  'channelId',
  'title',
  'content',
  'url',
  'linkText',
  'label',
  'color',
];

/** Slack's codes for credentials it refuses. */
const REFUSED_CREDENTIALS = new Set([
  'invalid_auth',
  'not_authed',
  'token_revoked',
  'token_expired',
  'account_inactive',
  'no_permission',
]);
/** Slack's codes for a bot that cannot post where it was sent: no such channel, not a member, archived, no scope. */
const NOT_POSTABLE = new Set([
  'channel_not_found',
  'not_in_channel',
  'is_archived',
  'missing_scope',
  'restricted_action',
  'restricted_action_read_only_channel',
  'restricted_action_thread_only_channel',
  'restricted_action_non_threadable_channel',
  'team_access_not_granted',
  'ekm_access_denied',
]);
/** A minute, when Slack says too many without saying how long to wait. */
const RATE_LIMIT_WAIT_MS = 60_000;

/** `text` cut to `max` UTF-16 units with an ellipsis, never splitting a surrogate pair. */
function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  let cut = text.slice(0, max - 1);
  if (/[\uD800-\uDBFF]$/u.test(cut)) cut = cut.slice(0, -1);
  return `${cut}…`;
}

const plain = (text: string): SlackPlainText => ({
  type: 'plain_text',
  text,
  emoji: false,
});

/** Slack reads a message's `text` as markup: escaped, a name in it mentions nobody. */
const escaped = (text: string): string =>
  text.replace(/&/gu, '&amp;').replace(/</gu, '&lt;').replace(/>/gu, '&gt;');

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

/**
 * The `slack` notification channel. Configure it once (`notification.channels.slack: { type: slack }`); each message
 * names the connection it goes through and the channel. The connection must have `notifications` switched on.
 */
export class SlackNotificationChannel implements ChannelInstance<
  SlackNotificationMessage,
  SlackNotificationRecipient,
  SlackPreparedNotification
> {
  static readonly type = 'slack';
  static readonly label = 'Slack';
  static readonly contributor: string = SLACK_NS;
  /** Nothing to show: where a notification goes is in each message. */
  static summarize(): readonly [] {
    return [];
  }

  constructor(
    private readonly context: ChannelContext,
    _config: SlackChannelConfig,
  ) {}

  validateMessage(
    input: unknown,
  ): ValidatedChannelMessage<
    SlackNotificationMessage,
    SlackNotificationRecipient
  > {
    if (!input || typeof input !== 'object' || Array.isArray(input))
      throw new Error('A Slack message is required.');
    for (const key of Object.keys(input))
      if (!FIELDS.includes(key))
        throw new Error(`Unsupported Slack message field "${key}".`);
    const value = input as Record<string, unknown>;
    const { connectionId, channelId, title, content, url, linkText, label } =
      value;
    const color = value.color;
    if (typeof connectionId !== 'string' || !connectionId.trim())
      throw new Error('A Slack message needs its connectionId.');
    if (typeof channelId !== 'string' || !CHANNEL_ID.test(channelId))
      throw new Error('A Slack message needs a channel’s id (C…).');
    if (typeof title !== 'string' || !title.trim())
      throw new Error('A Slack message needs a title.');
    if (content !== undefined && typeof content !== 'string')
      throw new Error('A Slack message content must be text.');
    if (url !== undefined) {
      if (
        typeof url !== 'string' ||
        url.length > URL_LENGTH ||
        !URL.canParse(url) ||
        !['http:', 'https:'].includes(new URL(url).protocol)
      )
        throw new Error('A Slack message url must be an http(s) address.');
    }
    if (linkText !== undefined && typeof linkText !== 'string')
      throw new Error('A Slack message linkText must be text.');
    if (label !== undefined && typeof label !== 'string')
      throw new Error('A Slack message label must be text.');
    if (
      color !== undefined &&
      (typeof color !== 'string' || !COLOR.test(color))
    )
      throw new Error('A Slack message color is #rrggbb.');
    const message: SlackNotificationMessage = {
      connectionId: connectionId.trim(),
      channelId,
      title: title.trim(),
      ...(typeof content === 'string' && content.trim()
        ? { content: content.trim() }
        : {}),
      ...(typeof url === 'string' ? { url } : {}),
      ...(typeof linkText === 'string' && linkText.trim()
        ? { linkText: linkText.trim() }
        : {}),
      ...(typeof label === 'string' && label.trim()
        ? { label: label.trim() }
        : {}),
      ...(typeof color === 'string' ? { color } : {}),
    };
    return {
      message,
      recipients: [{ connectionId: message.connectionId, channelId }],
    };
  }

  /** The delivery log files a notification under its channel. */
  recipientKey(recipient: SlackNotificationRecipient): string {
    return recipient.channelId;
  }

  prepare({
    message,
  }: ChannelPreparationInput<
    SlackNotificationMessage,
    SlackNotificationRecipient
  >): Promise<SlackPreparedNotification> {
    return Promise.resolve({
      connectionId: message.connectionId,
      channelId: message.channelId,
      text: escaped(truncate(message.title, TITLE_LENGTH)),
      blocks: slackBlocks(message),
      ...(message.color ? { color: message.color } : {}),
    });
  }

  async send({
    message,
    signal,
  }: ChannelSendInput<SlackPreparedNotification>): Promise<ChannelSendResult> {
    if (signal.aborted) return outcome(signal.reason, signal);
    let connection: OpenConnection | undefined;
    try {
      connection = await this.context.container
        .resolve(connectionsToken)
        .open(message.connectionId);
    } catch {
      return failed(
        'SECRET_UNAVAILABLE',
        'The Slack connection’s tokens cannot be opened.',
        'configuration',
      );
    }
    if (!connection)
      return failed(
        'CONNECTION_NOT_FOUND',
        'The Slack connection does not exist.',
        'configuration',
      );
    if (connection.platform !== SLACK_PLATFORM)
      return failed(
        'CONNECTION_NOT_SLACK',
        'The connection is not a Slack connection.',
        'configuration',
      );
    if (!connection.enabled)
      return failed(
        'CONNECTION_DISABLED',
        'The Slack connection is disabled.',
        'configuration',
      );
    if (!hasCapability(connection, NOTIFICATIONS_CAPABILITY))
      return failed(
        'NOTIFICATIONS_OFF',
        'Notifications are switched off on the Slack connection.',
        'configuration',
      );
    let gateway;
    try {
      gateway = await this.context.container
        .resolve(slackInternalToken)
        .client(connection.id);
    } catch {
      return failed(
        'BOT_TOKEN_MISSING',
        'The Slack connection has no tokens.',
        'configuration',
      );
    }
    try {
      // Slack has no idempotency key: a lost answer leaves the outcome unknown, and it is not posted again.
      signal.throwIfAborted();
      const ts = await gateway.notify(
        {
          channel: message.channelId,
          text: message.text,
          blocks: message.blocks,
          ...(message.color ? { color: message.color } : {}),
        },
        signal,
      );
      return { status: 'accepted', ...(ts ? { providerMessageId: ts } : {}) };
    } catch (error) {
      return outcome(error, signal);
    }
  }
}

/** The blocks a message is posted as. Everything is plain text, so nothing in it mentions anyone. */
export function slackBlocks(message: SlackNotificationMessage): SlackBlock[] {
  return [
    ...(message.label
      ? [
          {
            type: 'context' as const,
            elements: [plain(truncate(message.label, LABEL_LENGTH))],
          },
        ]
      : []),
    {
      type: 'header' as const,
      text: plain(truncate(message.title, TITLE_LENGTH)),
    },
    ...(message.content
      ? [
          {
            type: 'section' as const,
            text: plain(truncate(message.content, CONTENT_LENGTH)),
          },
        ]
      : []),
    ...(message.url
      ? [
          {
            type: 'actions' as const,
            elements: [
              {
                type: 'button' as const,
                text: plain(
                  truncate(message.linkText ?? 'Open', LINK_TEXT_LENGTH),
                ),
                url: message.url,
                style: 'primary' as const,
              },
            ],
          },
        ]
      : []),
  ];
}

/** What came of a send Slack refused or never answered. Errors name Slack's code, never a token. */
function outcome(error: unknown, signal: AbortSignal): ChannelSendResult {
  if (!(error instanceof SlackApiError) || error.code === SLACK_UNREACHABLE)
    return {
      status: 'submission_unknown',
      error: signal.aborted
        ? {
            code: 'ABORTED',
            category: 'timeout',
            message: 'Slack did not answer in time.',
          }
        : {
            code: 'UNREACHABLE',
            category: 'network',
            message: 'Slack could not be reached.',
          },
    };
  const message = `Slack answered ${error.code}.`;
  if (error.code === 'ratelimited')
    return failed(
      error.code,
      message,
      'rate_limit',
      'same_provider',
      RATE_LIMIT_WAIT_MS,
    );
  if (REFUSED_CREDENTIALS.has(error.code))
    return failed(error.code, message, 'authentication');
  if (NOT_POSTABLE.has(error.code))
    return failed(error.code, message, 'configuration');
  return failed(error.code, message, 'content');
}

declare module '@nocobase/app-plugin-notification' {
  interface NotificationChannelSchemas {
    slack: {
      readonly message: SlackNotificationMessage;
      readonly recipient: SlackNotificationRecipient;
    };
  }
}
