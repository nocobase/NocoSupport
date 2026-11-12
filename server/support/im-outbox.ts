// What a support reply owes a customer's group, written in the transaction of the reply; the channel's service sends it.
// Kept apart from the services so writing a reply needs no connection to anything.

import { randomUUID } from 'node:crypto';

import type { DatabaseConnection } from '@nocobase/db';

import { imReply, scriptLanguage, ticketLanguage } from './im-auto-replies.js';

export type ImProvider =
  'feishu' | 'slack' | 'whatsapp' | 'discord' | 'teams' | 'wechat';
export type ImDeliveryKind = 'reply' | 'ack' | 'notice';

/**
 * The channels that send a reply's files into its thread, and the largest file each takes: a larger one stays behind,
 * said in the reply. Any other channel sends the words alone, saying how many files did not come.
 */
const FILE_LIMITS: Partial<Record<ImProvider, number>> = {
  feishu: 30 * 1024 * 1024,
};

// What lands on a ticket from a channel where the channel has no words of its own, in the team's language. What the bot
// says to customers is each channel's automatic replies (`im-auto-replies.ts`).
const COPY = {
  'zh-CN': {
    unnamedMember: '群成员 {{id}}',
    nonText: '[{{type}} 消息，内容未同步，请到群里查看]',
    attachment: '[附件未同步，请到群里查看]',
  },
  'en-US': {
    unnamedMember: 'Group member {{id}}',
    nonText: '[A {{type}} message whose content was not synced; see the group]',
    attachment: '[Attachment not synced; see the group]',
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
  const now = new Date();
  await connection.query
    .insertInto('supportImDeliveries')
    .values({
      id: randomUUID(),
      provider: delivery.provider,
      ticketId: delivery.ticketId ?? null,
      entryId: delivery.entryId ?? null,
      kind: delivery.kind,
      chatId: delivery.chatId,
      targetMessageId: delivery.targetMessageId,
      content: delivery.content,
      payload: delivery.payload ?? null,
      state: 'pending',
      attempts: 0,
      nextAttemptAt: now,
      createdAt: now,
    })
    .execute();
}

/** The name of the colleague who wrote a reply; null for one an agent or the system wrote, or a nameless one. */
async function writerOf(
  connection: DatabaseConnection,
  entryId: string,
): Promise<string | null> {
  const row = await connection.query
    .selectFrom('ticketEntries as e')
    .innerJoin('user as u', 'u.id', 'e.actorId')
    .select('u.name')
    .where('e.id', '=', entryId)
    .where('e.actorType', '=', 'person')
    .executeTakeFirst();
  const name = typeof row?.name === 'string' ? row.name.trim() : '';
  return name || null;
}

/**
 * A reply's words as a chat shows them. Files written into the text (`![name](attachment://id)`) are ours alone, which no
 * chat can load: an image is left out, as it follows the words as its own message where the channel sends files and is
 * counted in the note where it does not; any other file is named.
 */
export function chatText(text: string): string {
  return text
    .replace(/!\[[^\]]*\]\(attachment:\/\/[^)\s]+\)/gu, '')
    .replace(/\[([^\]]*)\]\(attachment:\/\/[^)\s]+\)/gu, '$1')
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
  const thread = await connection.query
    .selectFrom('supportImThreads')
    .select(['provider', 'chatId', 'rootMessageId'])
    .where('ticketId', '=', input.ticketId)
    .orderBy('createdAt', 'asc')
    .limit(1)
    .executeTakeFirst();
  if (!thread) return;
  const chatId = String(thread.chatId);
  const provider = String(thread.provider) as ImProvider;
  const limit = FILE_LIMITS[provider];
  const sizes = new Map<string, number>();
  if (limit && input.fileIds.length)
    for (const row of await connection.query
      .selectFrom('supportFiles')
      .select(['id', 'size'])
      .where('id', 'in', [...input.fileIds])
      .execute())
      sizes.set(String(row.id), Number(row.size));
  const carried = limit
    ? input.fileIds.filter((id) => (sizes.get(id) ?? Infinity) <= limit)
    : [];
  const left = input.fileIds.length - carried.length;
  // In the customer's language: the ticket's, else the one the reply is plainly written in.
  const note = left
    ? await imReply(
        connection,
        provider,
        'filesNotSent',
        (await ticketLanguage(connection, input.ticketId)) ??
          scriptLanguage(input.content),
        { count: left },
      )
    : '';
  // On Feishu, whose bot posts every reply, the colleague who wrote it heads it (`payload.signedBy`), so the customer
  // sees a person answered; a reply an agent sent goes unsigned.
  const signedBy =
    provider === 'feishu' ? await writerOf(connection, input.entryId) : null;
  const payload =
    carried.length || signedBy
      ? {
          ...(typeof input.payload === 'object' && input.payload !== null
            ? input.payload
            : {}),
          ...(carried.length ? { fileIds: carried } : {}),
          ...(signedBy ? { signedBy } : {}),
        }
      : input.payload;
  await queueImDelivery(connection, {
    provider,
    kind: 'reply',
    chatId,
    targetMessageId: String(thread.rootMessageId),
    content: [chatText(input.content), note].filter(Boolean).join('\n\n'),
    ticketId: input.ticketId,
    entryId: input.entryId,
    payload,
  });
}
