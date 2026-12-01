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
  repliedVia,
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
    .selectFrom('messagingThreads')
    .select('id')
    .where('subjectType', '=', 'ticket')
    .where('subjectId', '=', ticketId)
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
    /**
     * The ticket whose channels it goes through, as a colleague chose: this one, or one merged into it. Otherwise where
     * the customer last wrote.
     */
    readonly replyThroughId?: string;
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
    // The choice is kept with the reply, for its mail to be put together the same way after the commit (`repliedVia`).
    ...(entry.type === 'reply' && entry.replyThroughId
      ? {
          changes: [
            { field: 'replyThroughId', from: null, to: entry.replyThroughId },
          ],
        }
      : {}),
  });
  if (entry.type === 'reply' && !entry.inChannel) {
    // On a ticket others were merged into, a reply goes one way only, through one ticket's channel: the one the customer
    // last wrote on, or the one a colleague chose (`repliedVia`, which reads the choice kept above). That ticket's group
    // if it came from a chat; the portal alone if it came from the portal, which shows it; else its mail
    // (`queueImReply` and the mail service each take that ticket's place). Any other ticket answers through all its
    // channels, as always.
    const via = await repliedVia(connection, ticketId, String(written.id));
    const merged = Boolean(
      await connection.query
        .selectFrom('tickets')
        .select('id')
        .where('mergedIntoId', '=', ticketId)
        .executeTakeFirst(),
    );
    const through = via ?? row;
    const way = !merged
      ? 'all'
      : IM_SOURCES.has(String(through.source))
        ? 'chat'
        : String(through.source) === 'portal'
          ? 'portal'
          : 'mail';
    if (way === 'all' || way === 'chat')
      await queueImReply(connection, {
        ticketId,
        entryId: String(written.id),
        content: entry.content,
        fileIds: entry.fileIds ?? [],
        payload: entry.payload,
      });
    if (way === 'all' || way === 'mail')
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
