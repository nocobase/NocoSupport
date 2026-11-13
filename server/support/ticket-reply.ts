// What adding to a ticket's timeline does besides the entry: a reply goes out through the ticket's channel and its mail
// thread, and a reply (or a note where nothing can carry a public reply) meets the SLA's response. A person's reply and
// an agent's go through here alike, so the SLA, channel delivery and webhooks stay one rule.

import { ApiError } from '@nocobase/app-server/router';
import type { DatabaseConnection } from '@nocobase/db';

import { imThreadClosed, queueImReply } from './im-outbox.js';
import { recordEndedNextResponse } from './next-responses.js';
import { replyChannelOff } from './reply-channel.js';
import { slaOnReply } from './sla.js';
import { slaPolicyOfRow, slaRecordOf, slaValues } from './ticket-rows.js';
import {
  appendEntry,
  hasMailThread,
  portalAudienceOf,
  updateTicketIf,
  type TimelineEntryValues,
} from './tickets.js';

/** The part of the mail service a reply needs: it records the delivery, sent once the transaction has committed. */
export interface ReplyMail {
  recordReply(
    connection: DatabaseConnection,
    ticketId: string,
    entryId: string,
    text: string,
  ): Promise<void>;
}

type Row = Record<string, unknown>;

const CHAT_SOURCES = new Set([
  'api',
  'feishu',
  'slack',
  'whatsapp',
  'discord',
  'teams',
  'wechat',
]);

/**
 * Whether the ticket's mail goes from a mailbox that is turned off: the first of its threads', which replies are sent
 * from. Such a ticket takes no reply, as it could not reach the customer; notes it still takes.
 */
async function replyMailboxDisabled(
  connection: DatabaseConnection,
  ticketId: string,
): Promise<boolean> {
  const thread = await connection.repository('supportMailThreads').findOne({
    filter: { ticketId },
    sort: (s) => [s.field('id').asc()],
  });
  if (!thread) return false;
  const mailbox = await connection
    .repository('supportMailboxes')
    .findOne({ filter: { id: thread.mailboxId as string } });
  return Boolean(mailbox) && !mailbox!.enabled;
}

// The channels whose tickets are answered in the group or chat they came from.
const IM_SOURCES: ReadonlySet<string> = new Set([
  'feishu',
  'slack',
  'whatsapp',
  'discord',
  'teams',
  'wechat',
]);

/**
 * Why a reply has nowhere to reach the customer, if it has not: the group or chat it came from was removed (which forgets
 * its threads), or its thread was closed in the chat; and no mail thread or portal reaches them instead.
 */
async function replyChatGone(
  connection: DatabaseConnection,
  row: Row,
): Promise<'IM_GROUP_REMOVED' | 'IM_THREAD_CLOSED' | null> {
  const ticketId = String(row.id);
  if (!IM_SOURCES.has(String(row.source))) return null;
  const thread = await connection.query
    .selectFrom('supportImThreads')
    .select('id')
    .where('ticketId', '=', ticketId)
    .executeTakeFirst();
  const gone = !thread
    ? 'IM_GROUP_REMOVED'
    : (await imThreadClosed(connection, ticketId))
      ? 'IM_THREAD_CLOSED'
      : null;
  if (!gone) return null;
  if (await hasMailThread(connection, ticketId)) return null;
  return (await portalAudienceOf(connection, row)) === null ? gone : null;
}

/** The images Feishu holds in a rich text, as its gateway sends them (`IMAGE_TYPES`, up to 10 MB); any other file goes on its own. */
const FEISHU_IMAGE_MAX = 10 * 1024 * 1024;
const FEISHU_IMAGE_TYPES: ReadonlySet<string> = new Set([
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'image/bmp',
  'image/tiff',
  'image/heic',
]);

/**
 * Whether a reply into a Feishu topic holds a file that must go on its own beside words or images: Feishu would show
 * the customer one answer in pieces, so it is not sent.
 */
async function feishuFileWithOthers(
  connection: DatabaseConnection,
  row: Row,
  entry: { readonly content: string; readonly fileIds?: readonly string[] },
): Promise<boolean> {
  const ids = entry.fileIds ?? [];
  if (String(row.source) !== 'feishu' || !ids.length) return false;
  const thread = await connection.query
    .selectFrom('supportImThreads')
    .select('id')
    .where('ticketId', '=', String(row.id))
    .where('provider', '=', 'feishu')
    .executeTakeFirst();
  if (!thread) return false;
  const files = await connection.query
    .selectFrom('supportFiles')
    .select(['mimeType', 'size'])
    .where('id', 'in', [...ids])
    .execute();
  const inPost = (file: Row): boolean =>
    FEISHU_IMAGE_TYPES.has(String(file.mimeType)) &&
    Number(file.size) <= FEISHU_IMAGE_MAX;
  const alone = files.filter((file) => !inPost(file));
  if (!alone.length) return false;
  const words = entry.content
    .replace(/!?\[[^\]]*\]\(attachment:\/\/[^)\s]+\)/gu, '')
    .trim();
  return Boolean(words) || files.some(inPost);
}

const CHAT_GONE_MESSAGES = {
  IM_GROUP_REMOVED:
    'The group or chat this ticket came from was removed: a reply has nowhere to go.',
  IM_THREAD_CLOSED:
    'The thread this ticket is answered in was closed in the chat: a reply has nowhere to go until it is opened again.',
} as const;

/**
 * Writes a reply or a note on `row`, the ticket as read in this transaction, and answers the entry, or null when the
 * ticket changed meanwhile. Mail is only recorded here: the caller submits it after the commit.
 */
export async function writeTicketEntry(
  connection: DatabaseConnection,
  row: Row,
  entry: {
    readonly type: 'reply' | 'note';
    readonly actorType: TimelineEntryValues['actorType'];
    readonly actorId: string | null;
    readonly content: string;
    readonly agentRunId?: string | null;
    readonly fileIds?: readonly string[];
    /** A channel's own form of the message, such as a WhatsApp template. */
    readonly payload?: unknown;
    /** What the mail thread is sent, when it differs from the content. */
    readonly mailContent?: string;
    /** Said in the customer's group already, by a colleague there: recorded as the reply it is, not sent again. */
    readonly inChannel?: boolean;
  },
  mail: ReplyMail | undefined,
  now: Date,
): Promise<Row | null> {
  const ticketId = String(row.id);
  if (
    entry.type === 'reply' &&
    !entry.inChannel &&
    (await replyMailboxDisabled(connection, ticketId))
  )
    throw new ApiError({
      status: 'FAILED_PRECONDITION',
      domain: 'support',
      reason: 'MAILBOX_DISABLED',
      message: 'The ticket’s support mailbox is turned off: it takes no reply.',
    });
  const channelOff =
    entry.type === 'reply' && !entry.inChannel
      ? await replyChannelOff(connection, row)
      : null;
  if (channelOff)
    throw new ApiError({
      status: 'FAILED_PRECONDITION',
      domain: 'support',
      reason: 'CHANNEL_OFF',
      message: `The ticket’s channel (${channelOff}) is turned off: a reply has no way to reach the customer.`,
    });
  const chatGone =
    entry.type === 'reply' && !entry.inChannel
      ? await replyChatGone(connection, row)
      : null;
  if (chatGone)
    throw new ApiError({
      status: 'FAILED_PRECONDITION',
      domain: 'support',
      reason: chatGone,
      message: CHAT_GONE_MESSAGES[chatGone],
    });
  if (
    entry.type === 'reply' &&
    !entry.inChannel &&
    (await feishuFileWithOthers(connection, row, entry))
  )
    throw new ApiError({
      status: 'FAILED_PRECONDITION',
      domain: 'support',
      reason: 'FEISHU_FILE_NOT_ALONE',
      message:
        'In a Feishu topic a file other than an image goes as a message of its own: send it alone, then the words and images.',
    });
  const written = await appendEntry(connection, {
    ticketId,
    at: now,
    type: entry.type,
    actorType: entry.actorType,
    actorId: entry.actorId,
    content: entry.content || null,
    agentRunId: entry.agentRunId ?? null,
    customerVisible: entry.type !== 'note',
    // An internal note's files stay internal with it: `customerVisible` governs who downloads them.
    fileIds: entry.fileIds,
  });
  if (entry.type === 'reply' && !entry.inChannel) {
    await queueImReply(connection, {
      ticketId,
      entryId: String(written.id),
      content: entry.content,
      fileIds: entry.fileIds ?? [],
      payload: entry.payload,
    });
    await mail?.recordReply(
      connection,
      ticketId,
      String(written.id),
      entry.mailContent ?? entry.content,
    );
  }
  // Notes record a response only when neither the portal nor an email thread can carry a public reply.
  const responds =
    entry.type === 'reply' ||
    (!CHAT_SOURCES.has(String(row.source)) &&
      !(await hasMailThread(connection, ticketId)) &&
      (await portalAudienceOf(connection, row)) === null);
  const changes = responds
    ? slaOnReply(slaPolicyOfRow(row), slaRecordOf(row), now)
    : null;
  if (responds) await recordEndedNextResponse(connection, row, now);
  const updated = await updateTicketIf(
    connection,
    ticketId,
    Number(row.lifecycleVersion),
    { ...(changes ? slaValues(changes) : {}), updatedAt: now },
  );
  return updated ? written : null;
}
