// What a support reply owes a customer's group, written in the transaction of the reply; the channel's service sends it.
// Kept apart from the services so writing a reply needs no connection to anything.

import type { MessagingService } from '@nocobase/app-plugin-messaging/server';
import type { DatabaseConnection } from '@nocobase/db';

import { imConnectionId } from './discord-connection.js';

import { imReply, scriptLanguage, ticketLanguage } from './im-auto-replies.js';
import { ticketLabel } from './inbox.js';
import { repliedVia } from './tickets.js';

/**
 * The largest image this integration sends to Teams in a reply. Microsoft documents inline images up to 1 MB and keeps
 * base64 images out of its 100 KB message limit; 60 KB is this integration's own cautious cap until larger images are
 * tried on a real tenant, not a Teams limit.
 */
export const TEAMS_IMAGE_BYTES = 60 * 1024;
/** Graph single-request upload limit; the deployment upload policy normally allows far less. */
export const TEAMS_FILE_BYTES = 250 * 1024 * 1024;

export type ImProvider =
  'feishu' | 'slack' | 'whatsapp' | 'discord' | 'teams' | 'wechat';
export type ImDeliveryKind = 'reply' | 'ack' | 'notice';

/**
 * The channels that send a reply's files into its thread, and the largest file each takes: a larger one stays behind,
 * said in the reply. Any other channel sends the words alone, saying how many files did not come.
 */
const FILE_LIMITS: Partial<Record<ImProvider, number>> = {
  feishu: 30 * 1024 * 1024,
  discord: 10 * 1024 * 1024,
  whatsapp: 100 * 1024 * 1024,
  wechat: 20 * 1024 * 1024,
  // Small images go inline; other files go to the specifically authorized SharePoint site.
  teams: TEAMS_FILE_BYTES,
  // Slack takes files up to 1 GB; the upload policy holds a reply's files to far less.
  slack: 1024 * 1024 * 1024,
};

// What lands on a ticket from a channel where the channel has no words of its own, in the team's language. What the bot
// says to customers is each channel's automatic replies (`im-auto-replies.ts`).
const COPY = {
  'zh-CN': {
    unnamedMember: '群成员 {{id}}',
    nonText: '[{{type}} 消息，内容未同步，请到群里查看]',
    attachment: '[附件未同步，请到群里查看]',
    // Slack calls its groups channels.
    channelAttachment: '[附件未同步，请到频道里查看]',
  },
  'en-US': {
    unnamedMember: 'Group member {{id}}',
    nonText: '[A {{type}} message whose content was not synced; see the group]',
    attachment: '[Attachment not synced; see the group]',
    channelAttachment: '[Attachment not synced; see the channel]',
  },
} as const;

type CopyKey = keyof (typeof COPY)['zh-CN'];

export function imCopy(
  locale: unknown,
  key: CopyKey,
  params: Readonly<Record<string, string | number>> = {},
): string {
  const words = COPY[locale === 'en-US' ? 'en-US' : 'zh-CN'][key];
  return Object.entries(params).reduce<string>(
    (text, [name, value]) => text.replaceAll(`{{${name}}}`, String(value)),
    words,
  );
}

/** The messaging service queues what is owed; set as the application boots (`providers/support-messaging.ts`). */
let messaging: MessagingService | null = null;

export function queueImDeliveriesWith(service: MessagingService): void {
  messaging = service;
}

/** Queues a message into a chat, in the caller's transaction, through the messaging engine. */
export async function queueImDelivery(
  connection: DatabaseConnection,
  delivery: {
    readonly provider: ImProvider;
    readonly kind: ImDeliveryKind;
    readonly chatId: string;
    readonly targetMessageId: string;
    readonly content: string;
    readonly ticketId?: string | null;
    readonly entryId?: string | null;
    /** What the channel needs besides the words, such as the template a message is sent as. */
    readonly payload?: unknown;
  },
): Promise<void> {
  if (!messaging) throw new Error('Messaging is not ready.');
  let payload = delivery.payload ?? null;
  // A Discord thread is opened by the first message sent into it, and is called by the ticket's number and title, which
  // is all a customer needs to tell threads apart.
  if (delivery.provider === 'discord' && delivery.ticketId) {
    const ticket = await connection.query
      .selectFrom('tickets')
      .select(['number', 'title'])
      .where('id', '=', delivery.ticketId)
      .executeTakeFirst();
    if (ticket)
      payload = {
        ...(typeof payload === 'object' && payload !== null ? payload : {}),
        threadName: `${ticketLabel(ticket.number)} ${typeof ticket.title === 'string' ? ticket.title : ''}`,
      };
  }
  await messaging.send(connection, {
    platform: delivery.provider,
    connectionId: await imConnectionId(connection, delivery.provider),
    kind: delivery.kind,
    chatId: delivery.chatId,
    targetMessageId: delivery.targetMessageId,
    text: delivery.content,
    subject: delivery.ticketId
      ? { type: 'ticket', id: delivery.ticketId }
      : null,
    resultId: delivery.entryId ?? null,
    payload,
  });
}

/** Why a reply did not go: its thread was closed in the chat, as a Feishu topic can be, so no retry helps. */
export const IM_TOPIC_CLOSED = 'TOPIC_CLOSED';

/**
 * Whether a ticket's thread was closed in the chat: its latest reply was refused for that, and the customer has not
 * written there since, which they could only do once it was opened again.
 */
export async function imThreadClosed(
  connection: DatabaseConnection,
  ticketId: string,
): Promise<boolean> {
  const reply = await connection.query
    .selectFrom('messagingOutbound')
    .select(['state', 'lastError', 'createdAt'])
    .where('subjectType', '=', 'ticket')
    .where('subjectId', '=', ticketId)
    .where('kind', '=', 'reply')
    .orderBy('createdAt', 'desc')
    .limit(1)
    .executeTakeFirst();
  if (reply?.state !== 'failed' || reply.lastError !== IM_TOPIC_CLOSED)
    return false;
  const since = await connection.query
    .selectFrom('messagingInbound')
    .select('id')
    .where('subjectType', '=', 'ticket')
    .where('subjectId', '=', ticketId)
    .where('createdAt', '>', reply.createdAt as Date)
    .limit(1)
    .executeTakeFirst();
  return !since;
}

/**
 * A reply's words as a chat shows them. Files written into the text (`![name](attachment://id)`) are ours alone, which no
 * chat can load. Where the channel sends files itself (`sendsFiles`, as Feishu does), an image is kept to stand in the
 * reply where it was written and any other file is left out, as it goes as a message of its own; elsewhere an image is
 * left out and any other file named, both counted in the note that they did not come.
 */
export function chatText(text: string, sendsFiles = false): string {
  return text
    .replace(/!\[[^\]]*\]\(attachment:\/\/[^)\s]+\)/gu, (image) =>
      sendsFiles ? `\n\n${image}\n\n` : '',
    )
    .replace(
      /(?<!!)\[([^\]]*)\]\(attachment:\/\/[^)\s]+\)/gu,
      (_, name: string) => (sendsFiles ? '' : name),
    )
    .replace(/[ \t]+\n/gu, '\n')
    .replace(/\n{3,}/gu, '\n\n')
    .trim();
}

/**
 * Queues a reply into the ticket's thread; a ticket with no such thread owes nothing. Its files go too where the
 * channel sends them (`payload.fileIds`, in the reply's order).
 */
export async function queueImReply(
  connection: DatabaseConnection,
  input: {
    readonly ticketId: string;
    readonly entryId: string;
    readonly content: string;
    readonly fileIds: readonly string[];
    readonly payload?: unknown;
  },
): Promise<void> {
  const threadOf = (ticketId: string) =>
    connection.query
      .selectFrom('messagingThreads')
      .select(['platform as provider', 'chatId', 'rootMessageId'])
      .where('subjectType', '=', 'ticket')
      .where('subjectId', '=', ticketId)
      .orderBy('createdAt', 'asc')
      .limit(1)
      .executeTakeFirst();
  // Back where the customer last wrote: the group of a ticket merged into this one, when their latest message came from
  // there; else this ticket's own.
  const via = await repliedVia(connection, input.ticketId, input.entryId);
  const thread =
    (via ? await threadOf(String(via.id)) : undefined) ??
    (await threadOf(input.ticketId));
  if (!thread) return;
  const chatId = String(thread.chatId);
  const provider = String(thread.provider) as ImProvider;
  const limit = FILE_LIMITS[provider];
  const files = new Map<string, { size: number; mimeType: string }>();
  if (limit && input.fileIds.length)
    for (const row of await connection.query
      .selectFrom('supportFiles')
      .select(['id', 'size', 'mimeType'])
      .where('id', 'in', [...input.fileIds])
      .execute())
      files.set(String(row.id), {
        size: Number(row.size),
        mimeType: String(row.mimeType).toLowerCase(),
      });
  const carried = limit
    ? input.fileIds.filter((id) => {
        const file = files.get(id);
        return file !== undefined && file.size <= limit;
      })
    : [];
  const left = input.fileIds.length - carried.length;
  // Teams says once, after the images, how many did not come, counting those it refuses as it sends: the count of those
  // left here goes with the files rather than into the words.
  const leftWithFiles = provider === 'teams' && carried.length > 0 && left > 0;
  // In the customer's language: the ticket's, else the one the reply is plainly written in.
  const note =
    left && !leftWithFiles
      ? await imReply(
          connection,
          provider,
          'filesNotSent',
          (await ticketLanguage(connection, input.ticketId)) ??
            scriptLanguage(input.content),
          { count: left },
        )
      : '';
  // The bot posts every reply, unsigned: the ticket names who wrote it, the customer reads the team's answer.
  const payload = carried.length
    ? {
        ...(typeof input.payload === 'object' && input.payload !== null
          ? input.payload
          : {}),
        fileIds: carried,
        ...(leftWithFiles ? { filesLeft: left } : {}),
      }
    : input.payload;
  await queueImDelivery(connection, {
    provider,
    kind: 'reply',
    chatId,
    targetMessageId: String(thread.rootMessageId),
    content: [chatText(input.content, provider === 'feishu'), note]
      .filter(Boolean)
      .join('\n\n'),
    ticketId: input.ticketId,
    entryId: input.entryId,
    payload,
  });
}
