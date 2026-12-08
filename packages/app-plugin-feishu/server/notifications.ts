// The `feishu` notification channel type: one notification posted as an interactive card, through a connection's bot,
// in a group the bot is in.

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

import { FEISHU_PLATFORM } from './channel.js';
import { FEISHU_NS, NOTIFICATIONS_CAPABILITY } from './constants.js';
import { FEISHU_UNREACHABLE, FeishuApiError } from './gateway.js';
import { feishuInternalToken } from './internal.js';

/** The colors a card's header can have, as Feishu names them. */
export const FEISHU_CARD_COLORS = [
  'blue',
  'wathet',
  'turquoise',
  'green',
  'yellow',
  'orange',
  'red',
  'carmine',
  'violet',
  'purple',
  'indigo',
  'grey',
] as const;
export type FeishuCardColor = (typeof FEISHU_CARD_COLORS)[number];

/** What a notification to Feishu says, and where it goes. */
export interface FeishuNotificationMessage {
  /** A `feishu` connection with `notifications` switched on. */
  readonly connectionId: string;
  /** The group the bot posts in (`oc_…`). */
  readonly chatId: string;
  /** The card's title, cut to 256 characters. */
  readonly title: string;
  /** The card's text, plain, cut to 4000 characters. */
  readonly content?: string;
  /** Where the card's button goes: an http(s) address. */
  readonly url?: string;
  /** The button's words; `Open` without them. */
  readonly linkText?: string;
  /** A short line under the title saying what kind of notice it is, such as `SLA breached`; cut to 256 characters. */
  readonly label?: string;
  /** The header's color; Feishu's default without it. */
  readonly color?: FeishuCardColor;
}

/** The one recipient of a notification to Feishu: the connection and the group. */
export interface FeishuNotificationRecipient {
  readonly connectionId: string;
  readonly chatId: string;
}

/** What is posted: the card, and where. Holds no credential; the connection is opened when it is sent. */
export interface FeishuPreparedNotification {
  readonly connectionId: string;
  readonly chatId: string;
  readonly card: FeishuCard;
}

interface FeishuText {
  readonly tag: 'plain_text';
  readonly content: string;
}

/** A card in Feishu's card JSON 1.0, as far as notifications use it. */
export interface FeishuCard {
  readonly config: { readonly wide_screen_mode: true };
  readonly header: {
    readonly title: FeishuText;
    readonly subtitle?: FeishuText;
    readonly template?: FeishuCardColor;
  };
  readonly elements: readonly (
    | { readonly tag: 'div'; readonly text: FeishuText }
    | {
        readonly tag: 'action';
        readonly actions: readonly {
          readonly tag: 'button';
          readonly text: FeishuText;
          readonly type: 'primary';
          readonly url: string;
        }[];
      }
  )[];
}

export interface FeishuChannelConfig extends ChannelConfig {
  readonly type: 'feishu';
}

const TITLE_LENGTH = 256;
const CONTENT_LENGTH = 4000;
const LABEL_LENGTH = 256;
const LINK_TEXT_LENGTH = 40;
const URL_LENGTH = 2048;
const CHAT_ID = /^oc_[\w-]{1,100}$/u;
const FIELDS = [
  'connectionId',
  'chatId',
  'title',
  'content',
  'url',
  'linkText',
  'label',
  'color',
];

/** Feishu's codes for too many requests. */
const RATE_LIMITED = new Set(['99991400', '230020', '11232']);
/** Feishu's codes for credentials it refuses. */
const REFUSED_CREDENTIALS = new Set([
  '10003',
  '10014',
  '99991661',
  '99991663',
  '99991664',
  '99991668',
]);
/** Feishu's codes for a bot that cannot post where it was sent: not in the group, no bot, no permission. */
const NOT_POSTABLE = new Set([
  '230001',
  '230002',
  '230006',
  '230013',
  '230027',
  '232009',
  '99991672',
]);
/** A minute, when Feishu says too many without saying how long to wait. */
const RATE_LIMIT_WAIT_MS = 60_000;

/** `text` cut to `max` UTF-16 units with an ellipsis, never splitting a surrogate pair. */
function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  let cut = text.slice(0, max - 1);
  if (/[\uD800-\uDBFF]$/u.test(cut)) cut = cut.slice(0, -1);
  return `${cut}…`;
}

const plain = (content: string): FeishuText => ({
  tag: 'plain_text',
  content,
});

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
 * The `feishu` notification channel. Configure it once (`notification.channels.feishu: { type: feishu }`); each message
 * names the connection it goes through and the group. The connection must have `notifications` switched on.
 */
export class FeishuNotificationChannel implements ChannelInstance<
  FeishuNotificationMessage,
  FeishuNotificationRecipient,
  FeishuPreparedNotification
> {
  static readonly type = 'feishu';
  static readonly label = 'Feishu';
  static readonly contributor: string = FEISHU_NS;
  /** Nothing to show: where a notification goes is in each message. */
  static summarize(): readonly [] {
    return [];
  }

  constructor(
    private readonly context: ChannelContext,
    _config: FeishuChannelConfig,
  ) {}

  validateMessage(
    input: unknown,
  ): ValidatedChannelMessage<
    FeishuNotificationMessage,
    FeishuNotificationRecipient
  > {
    if (!input || typeof input !== 'object' || Array.isArray(input))
      throw new Error('A Feishu message is required.');
    for (const key of Object.keys(input))
      if (!FIELDS.includes(key))
        throw new Error(`Unsupported Feishu message field "${key}".`);
    const value = input as Record<string, unknown>;
    const { connectionId, chatId, title, content, url, linkText, label } =
      value;
    const color = value.color;
    if (typeof connectionId !== 'string' || !connectionId.trim())
      throw new Error('A Feishu message needs its connectionId.');
    if (typeof chatId !== 'string' || !CHAT_ID.test(chatId))
      throw new Error('A Feishu message needs a group’s chatId (oc_…).');
    if (typeof title !== 'string' || !title.trim())
      throw new Error('A Feishu message needs a title.');
    if (content !== undefined && typeof content !== 'string')
      throw new Error('A Feishu message content must be text.');
    if (url !== undefined) {
      if (
        typeof url !== 'string' ||
        url.length > URL_LENGTH ||
        !URL.canParse(url) ||
        !['http:', 'https:'].includes(new URL(url).protocol)
      )
        throw new Error('A Feishu message url must be an http(s) address.');
    }
    if (linkText !== undefined && typeof linkText !== 'string')
      throw new Error('A Feishu message linkText must be text.');
    if (label !== undefined && typeof label !== 'string')
      throw new Error('A Feishu message label must be text.');
    if (
      color !== undefined &&
      !(FEISHU_CARD_COLORS as readonly unknown[]).includes(color)
    )
      throw new Error(
        `A Feishu message color is one of ${FEISHU_CARD_COLORS.join(', ')}.`,
      );
    const message: FeishuNotificationMessage = {
      connectionId: connectionId.trim(),
      chatId,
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
      ...(color === undefined ? {} : { color: color as FeishuCardColor }),
    };
    return {
      message,
      recipients: [{ connectionId: message.connectionId, chatId }],
    };
  }

  /** The delivery log files a notification under its group. */
  recipientKey(recipient: FeishuNotificationRecipient): string {
    return recipient.chatId;
  }

  prepare({
    message,
  }: ChannelPreparationInput<
    FeishuNotificationMessage,
    FeishuNotificationRecipient
  >): Promise<FeishuPreparedNotification> {
    return Promise.resolve({
      connectionId: message.connectionId,
      chatId: message.chatId,
      card: feishuCard(message),
    });
  }

  async send({
    message,
    deliveryId,
    signal,
  }: ChannelSendInput<FeishuPreparedNotification>): Promise<ChannelSendResult> {
    let connection: OpenConnection | undefined;
    try {
      connection = await this.context.container
        .resolve(connectionsToken)
        .open(message.connectionId);
    } catch {
      return failed(
        'SECRET_UNAVAILABLE',
        'The Feishu connection’s credentials cannot be opened.',
        'configuration',
      );
    }
    if (!connection)
      return failed(
        'CONNECTION_NOT_FOUND',
        'The Feishu connection does not exist.',
        'configuration',
      );
    if (connection.platform !== FEISHU_PLATFORM)
      return failed(
        'CONNECTION_NOT_FEISHU',
        'The connection is not a Feishu connection.',
        'configuration',
      );
    if (!connection.enabled)
      return failed(
        'CONNECTION_DISABLED',
        'The Feishu connection is disabled.',
        'configuration',
      );
    if (!hasCapability(connection, NOTIFICATIONS_CAPABILITY))
      return failed(
        'NOTIFICATIONS_OFF',
        'Notifications are switched off on the Feishu connection.',
        'configuration',
      );
    const service = this.context.container.resolve(feishuInternalToken);
    let gateway;
    try {
      gateway = await service.client(connection.id);
    } catch {
      return failed(
        'APP_SECRET_MISSING',
        'The Feishu connection has no app secret.',
        'configuration',
      );
    }
    try {
      const id = await gateway.sendCard({
        chatId: message.chatId,
        card: message.card,
        // A repeat of the same delivery within the hour posts nothing more.
        uuid: createHash('sha256')
          .update(deliveryId)
          .digest('hex')
          .slice(0, 50),
        signal,
      });
      return { status: 'accepted', ...(id ? { providerMessageId: id } : {}) };
    } catch (error) {
      return outcome(error, signal);
    }
  }
}

/** The card a message is posted as. Everything is plain text, so nothing in it mentions anyone. */
export function feishuCard(message: FeishuNotificationMessage): FeishuCard {
  return {
    config: { wide_screen_mode: true },
    header: {
      title: plain(truncate(message.title, TITLE_LENGTH)),
      ...(message.label
        ? { subtitle: plain(truncate(message.label, LABEL_LENGTH)) }
        : {}),
      ...(message.color ? { template: message.color } : {}),
    },
    elements: [
      ...(message.content
        ? [
            {
              tag: 'div' as const,
              text: plain(truncate(message.content, CONTENT_LENGTH)),
            },
          ]
        : []),
      ...(message.url
        ? [
            {
              tag: 'action' as const,
              actions: [
                {
                  tag: 'button' as const,
                  text: plain(
                    truncate(message.linkText ?? 'Open', LINK_TEXT_LENGTH),
                  ),
                  type: 'primary' as const,
                  url: message.url,
                },
              ],
            },
          ]
        : []),
    ],
  };
}

/** What came of a send Feishu refused or never answered. Errors name Feishu's code and words, never a secret. */
function outcome(error: unknown, signal: AbortSignal): ChannelSendResult {
  if (!(error instanceof FeishuApiError) || error.code === FEISHU_UNREACHABLE)
    return {
      status: 'submission_unknown',
      error: signal.aborted
        ? {
            code: 'ABORTED',
            category: 'timeout',
            message: 'Feishu did not answer in time.',
          }
        : {
            code: 'UNREACHABLE',
            category: 'network',
            message: 'Feishu could not be reached.',
          },
    };
  const message = `Feishu answered ${error.code}: ${error.message.slice(0, 200)}`;
  if (RATE_LIMITED.has(error.code))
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
    feishu: {
      readonly message: FeishuNotificationMessage;
      readonly recipient: FeishuNotificationRecipient;
    };
  }
}
