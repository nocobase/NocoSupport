// What a support reply owes a customer's group, written in the transaction of the reply; the channel's service sends it.
// Kept apart from the services so writing a reply needs no connection to anything.

import { randomUUID } from 'node:crypto';

import type { DatabaseConnection } from '@nocobase/db';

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

const COPY = {
  'zh-CN': {
    ack: '已收到，工单 #{{number}} 已创建。我们会在这里回复你。',
    unbound: '已收到你的消息。这个群还没有开通工单，开通后我们会继续处理。',
    unboundPerson: '已收到你的消息，我们确认后会尽快回复你。',
    unnamedMember: '群成员 {{id}}',
    fileOnly: '（发送了文件）',
    finished:
      '这张工单已经结束，这条消息没有记录。如需继续，请 @我 发起新的工单。',
    filesNotSent: '（另有 {{count}} 个附件未随消息发送，请联系客服获取。）',
    nonText: '[{{type}} 消息，内容未同步，请到群里查看]',
    attachment: '[附件未同步，请到群里查看]',
  },
  'en-US': {
    ack: 'Received. Ticket #{{number}} is open, and we will reply here.',
    unbound:
      'We received your message. This group is not set up for tickets yet; we will pick it up once it is.',
    unboundPerson:
      'We received your message and will get back to you once we have confirmed who you are.',
    unnamedMember: 'Group member {{id}}',
    fileOnly: '(sent a file)',
    finished:
      'This ticket is finished, so this message was not recorded. Mention me to open a new ticket.',
    filesNotSent:
      '({{count}} attachment(s) were not sent with this message; ask support for them.)',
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
  const group = await connection.query
    .selectFrom('supportImGroups')
    .select('locale')
    .where('provider', '=', provider)
    .where('chatId', '=', chatId)
    .executeTakeFirst();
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
  const note = left
    ? imCopy(group?.locale, 'filesNotSent', { count: left })
    : '';
  const payload = carried.length
    ? {
        ...(typeof input.payload === 'object' && input.payload !== null
          ? input.payload
          : {}),
        fileIds: carried,
      }
    : input.payload;
  await queueImDelivery(connection, {
    provider,
    kind: 'reply',
    chatId,
    targetMessageId: String(thread.rootMessageId),
    content: [input.content, note].filter(Boolean).join('\n\n'),
    ticketId: input.ticketId,
    entryId: input.entryId,
    payload,
  });
}
