// The demo dataset's chat groups: what a group channel stores when its bot is in a group, a customer opens a topic
// there and the team answers, written on the story's clock. None of the groups is a real chat: each is tracked
// (`messagingChats` in `supportDemoRecords`), so the channel asks nothing about it and records what is owed to it as
// sent (the ticket handler's `offline`, `providers/support-im/ticket-handler.ts`).

import { randomUUID } from 'node:crypto';

import type { DatabaseConnection } from '@nocobase/db';

import { demoDiscordId } from '../../providers/support-discord/demo-gateway.js';
import { demoSlackTimestamp } from '../../providers/support-slack/demo-gateway.js';
import { demoMessageId } from '../../providers/support-feishu/demo-gateway.js';
import type { AckLanguage } from '../acknowledgements.js';
import { imReply, readImAutoReplies } from '../im-auto-replies.js';
import { chatText } from '../im-outbox.js';
import type { DemoContent, DemoImGroup } from './content/index.js';
import { IM_CHAT_CONTACTS } from '../../providers/support-im/values.js';
import { imConnectionId } from '../discord-connection.js';
import { track } from './records.js';

type Row = Record<string, unknown>;

const HOUR = 3_600_000;
const SECOND = 1000;
/** How often a send is tried before it is given up: the first try and each wait of the channels' backoff. */
const ATTEMPTS = 5;

const str = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : typeof value === 'number'
      ? String(value)
      : '';

/** A demo group as its tickets need it: where it is, and who in it is whom. */
export interface DemoGroup {
  readonly provider: DemoImGroup['provider'];
  readonly chatId: string;
  /** The channel's id for each member, by contact key. */
  readonly senders: ReadonlyMap<string, string>;
  /** Outside a topic group a new question mentions the bot, as Feishu writes a mention into a message. */
  readonly mention: DemoMention | null;
}

interface DemoMention {
  readonly key: string;
  readonly openId: string;
  readonly name: string;
}

/** A ticket's topic in its group: replies go under its first message. */
export interface DemoChatThread {
  readonly group: DemoGroup;
  readonly rootMessageId: string;
}

/** A made-up id in the channel's shape for a person. */
const demoOpenId = (provider: DemoGroup['provider']): string =>
  provider === 'discord'
    ? demoDiscordId()
    : provider === 'slack'
      ? `UDEMO${randomUUID().replaceAll('-', '').slice(0, 6).toUpperCase()}`
      : `ou_demo_${randomUUID().replaceAll('-', '').slice(0, 24)}`;
const messageIdFor = (group: DemoGroup): string =>
  group.provider === 'slack'
    ? `${group.chatId}:${demoSlackTimestamp()}`
    : group.provider === 'discord'
      ? demoDiscordId()
      : demoMessageId();

/** A text message as Feishu stores it. */
const textContent = (group: DemoGroup, text: string): string =>
  JSON.stringify(
    group.provider === 'feishu'
      ? { text }
      : { text, fileCount: 0, files: [], names: {} },
  );

/**
 * Creates the dataset's groups: each bound one with its company, its members matched to their contacts as the channel
 * matches someone it can name; an unbound one with what was said in it kept until it is bound, and the notice the
 * group was sent that it waits. `since` is how long ago the bot was added.
 */
export async function createDemoGroups(
  connection: DatabaseConnection,
  input: {
    readonly content: DemoContent;
    readonly companies: ReadonlyMap<string, Row>;
    readonly contacts: ReadonlyMap<string, Row>;
    readonly now: Date;
    /** The bot of the connection the groups are under, for an unbound group's mention of it. */
    readonly bots: Record<
      DemoGroup['provider'],
      { readonly openId: string; readonly name: string }
    >;
  },
): Promise<Map<string, DemoGroup>> {
  const { content, now } = input;
  const groups = new Map<string, DemoGroup>();
  const ago = (hours: number) => new Date(now.getTime() - hours * HOUR);
  for (const group of content.imGroups) {
    const chatId =
      group.provider === 'discord'
        ? demoDiscordId()
        : group.provider === 'slack'
          ? `CDEMO${randomUUID().replaceAll('-', '').slice(0, 6).toUpperCase()}`
          : `oc_demo_${randomUUID().replaceAll('-', '').slice(0, 24)}`;
    const bot = input.bots[group.provider];
    // The bot was added a day before anything was asked in the group.
    const asked = [
      ...content.tickets
        .filter((ticket) => ticket.group === group.key)
        .map((ticket) => ticket.createdHoursAgo),
      ...(group.waiting ?? []).map((said) => said.hoursAgo),
    ];
    const added = ago(Math.max(0, ...asked) + 24);
    const company = group.company
      ? input.companies.get(group.company)
      : undefined;
    const primary = group.members
      .map((key) => input.contacts.get(key))
      .find((contact) => contact?.primary);
    const id = randomUUID();
    await connection.query
      .insertInto('messagingChats')
      .values({
        id,
        platform: group.provider,
        connectionId: await imConnectionId(connection, group.provider),
        chatId,
        name: group.name,
        external: group.external,
        subjectType: company ? 'company' : null,
        subjectId: company ? str(company.id) : null,
        locale: content.language,
        createdAt: added,
        updatedAt: added,
      })
      .execute();
    if (company && primary)
      await connection.query
        .insertInto(IM_CHAT_CONTACTS)
        .values({ id, contactId: str(primary.id), updatedAt: added })
        .execute();
    await track(connection, 'messagingChats', [id]);
    const senders = new Map<string, string>();
    for (const key of group.members) {
      const contact = input.contacts.get(key);
      if (!contact) continue;
      const senderId = demoOpenId(group.provider);
      senders.set(key, senderId);
      if (company)
        await connection.query
          .insertInto('supportImPeople')
          .values({
            id: randomUUID(),
            provider: group.provider,
            senderId,
            contactId: str(contact.id),
            name: str(contact.name),
            createdAt: added,
          })
          .execute();
    }
    const demo: DemoGroup = {
      provider: group.provider,
      chatId,
      senders,
      mention:
        group.provider !== 'feishu'
          ? { key: `<@${bot.openId}>`, openId: bot.openId, name: bot.name }
          : group.topic
            ? null
            : { key: '@_user_1', openId: bot.openId, name: bot.name },
    };
    groups.set(group.key, demo);
    for (const said of group.waiting ?? [])
      await keptUnbound(connection, demo, {
        ...said,
        at: ago(said.hoursAgo),
        language: content.language,
      });
  }
  return groups;
}

/** A message in a group not yet bound: kept, as the channel keeps one, and the group told once that it waits. */
async function keptUnbound(
  connection: DatabaseConnection,
  group: DemoGroup,
  said: {
    readonly name: string;
    readonly text: string;
    readonly at: Date;
    readonly language: AckLanguage;
  },
): Promise<void> {
  const messageId = messageIdFor(group);
  const mention = group.mention;
  await connection.query
    .insertInto('messagingInbound')
    .values({
      id: randomUUID(),
      platform: group.provider,
      connectionId: await imConnectionId(connection, group.provider),
      messageId:
        group.provider === 'discord'
          ? `${group.chatId}:${messageId}`
          : messageId,
      chatId: group.chatId,
      rootMessageId: messageId,
      senderId: demoOpenId(group.provider),
      senderName: said.name,
      fromOwnTenant: false,
      mentionsBot: Boolean(mention),
      messageType:
        group.provider === 'discord'
          ? '0'
          : group.provider === 'slack'
            ? 'message'
            : 'text',
      content: textContent(
        group,
        mention ? `${mention.key} ${said.text}` : said.text,
      ),
      mentions: group.provider === 'feishu' && mention ? [mention] : null,
      state: 'waiting',
      reason: 'GROUP_NOT_BOUND',
      attempts: 0,
      createdAt: said.at,
    })
    .execute();
  await sentDelivery(connection, group, {
    kind: 'notice',
    targetMessageId:
      group.provider === 'discord' ? `${group.chatId}:${messageId}` : messageId,
    content: await imReply(
      connection,
      group.provider,
      'unbound',
      said.language,
    ),
    at: said.at,
  });
}

/**
 * A ticket opened by a contact's new topic in its group: the topic, the thread that makes it the ticket's, and the
 * acknowledgement the bot posted under it where the installation sends one.
 */
export async function openedInChat(
  connection: DatabaseConnection,
  input: {
    readonly group: DemoGroup;
    readonly ticketId: string;
    readonly number: number;
    readonly contactKey: string;
    readonly contactName: string;
    readonly text: string;
    readonly at: Date;
    readonly language: AckLanguage;
  },
): Promise<DemoChatThread> {
  const { group, ticketId, at } = input;
  const rootMessageId = messageIdFor(group);
  await connection.query
    .insertInto('messagingThreads')
    .values({
      id: randomUUID(),
      platform: group.provider,
      connectionId: await imConnectionId(connection, group.provider),
      subjectType: 'ticket',
      subjectId: ticketId,
      chatId: group.chatId,
      rootMessageId,
      createdAt: at,
    })
    .execute();
  await processedMessage(connection, group, {
    messageId: rootMessageId,
    rootMessageId,
    senderId: group.senders.get(input.contactKey) ?? demoOpenId(group.provider),
    senderName: input.contactName,
    fromOwnTenant: false,
    text: input.text,
    mention: group.mention,
    ticketId,
    entryId: null,
    at,
  });
  if ((await readImAutoReplies(connection, group.provider)).ackEnabled)
    await sentDelivery(connection, group, {
      kind: 'ack',
      ticketId,
      targetMessageId: rootMessageId,
      content: await imReply(
        connection,
        group.provider,
        'ack',
        input.language,
        { number: input.number },
      ),
      // Its language was settled as it went, as a sent acknowledgement's is.
      payload: { languageChosen: true },
      at: new Date(at.getTime() + 2 * SECOND),
    });
  return { group, rootMessageId };
}

/** A customer's message in a ticket's topic, which the ticket took in as `entryId`. */
export async function saidInChat(
  connection: DatabaseConnection,
  thread: DemoChatThread,
  input: {
    readonly ticketId: string;
    readonly entryId: string;
    readonly senderKey: string;
    readonly senderName: string;
    readonly text: string;
    readonly files?: readonly {
      id: string;
      name: string;
      mimeType: string;
      url: null;
    }[];
    readonly at: Date;
  },
): Promise<void> {
  await processedMessage(connection, thread.group, {
    messageId: messageIdFor(thread.group),
    rootMessageId: thread.rootMessageId,
    senderId:
      thread.group.senders.get(input.senderKey) ??
      demoOpenId(thread.group.provider),
    senderName: input.senderName,
    fromOwnTenant: false,
    text: input.text,
    files: input.files,
    ticketId: input.ticketId,
    entryId: input.entryId,
    at: input.at,
  });
}

/** A colleague's answer written in the customer's group itself, which the ticket took in as its reply `entryId`. */
export async function repliedInChat(
  connection: DatabaseConnection,
  thread: DemoChatThread,
  input: {
    readonly ticketId: string;
    readonly entryId: string;
    /** The name the channel gives the colleague. */
    readonly name: string;
    readonly text: string;
    readonly at: Date;
  },
): Promise<void> {
  await processedMessage(connection, thread.group, {
    messageId: messageIdFor(thread.group),
    rootMessageId: thread.rootMessageId,
    senderId: demoOpenId(thread.group.provider),
    senderName: input.name,
    fromOwnTenant: true,
    text: input.text,
    ticketId: input.ticketId,
    entryId: input.entryId,
    at: input.at,
  });
}

/**
 * A reply written on the ticket, posted by the bot under the topic as the outbox posts one; `failed`, every try of it
 * failed, so it waits for someone to retry it.
 */
export async function repliedToChat(
  connection: DatabaseConnection,
  thread: DemoChatThread,
  input: {
    readonly ticketId: string;
    readonly entryId: string;
    readonly text: string;
    readonly at: Date;
    readonly failed: boolean;
  },
): Promise<void> {
  await sentDelivery(connection, thread.group, {
    kind: 'reply',
    ticketId: input.ticketId,
    entryId: input.entryId,
    targetMessageId: thread.rootMessageId,
    content: chatText(input.text, thread.group.provider === 'feishu'),
    at: input.at,
    failed: input.failed,
  });
}

async function processedMessage(
  connection: DatabaseConnection,
  group: DemoGroup,
  message: {
    readonly messageId: string;
    readonly rootMessageId: string;
    readonly senderId: string;
    readonly senderName: string;
    readonly fromOwnTenant: boolean;
    readonly text: string;
    readonly files?: readonly {
      id: string;
      name: string;
      mimeType: string;
      url: null;
    }[];
    /** The bot, where the message asked it by name. */
    readonly mention?: DemoMention | null;
    readonly ticketId: string;
    readonly entryId: string | null;
    readonly at: Date;
  },
): Promise<void> {
  await connection.query
    .insertInto('messagingInbound')
    .values({
      id: randomUUID(),
      platform: group.provider,
      connectionId: await imConnectionId(connection, group.provider),
      messageId:
        group.provider === 'discord'
          ? `${message.entryId ? message.rootMessageId : group.chatId}:${message.messageId}`
          : message.messageId,
      chatId: group.chatId,
      rootMessageId: message.rootMessageId,
      senderId: message.senderId,
      senderName: message.senderName,
      fromOwnTenant: message.fromOwnTenant,
      mentionsBot: Boolean(message.mention),
      messageType:
        group.provider === 'discord'
          ? '0'
          : group.provider === 'slack'
            ? 'message'
            : 'text',
      content:
        group.provider !== 'feishu'
          ? JSON.stringify({
              text: message.mention
                ? `${message.mention.key} ${message.text}`
                : message.text,
              names: {},
              fileCount: message.files?.length ?? 0,
              files: message.files ?? [],
            })
          : textContent(
              group,
              message.mention
                ? `${message.mention.key} ${message.text}`
                : message.text,
            ),
      mentions:
        group.provider === 'feishu' && message.mention
          ? [message.mention]
          : null,
      state: 'handled',
      attempts: 0,
      subjectType: 'ticket',
      subjectId: message.ticketId,
      resultId: message.entryId,
      createdAt: message.at,
    })
    .execute();
}

/** What the bot posted in a group: sent a few seconds after it was owed, or, `failed`, given up after every try. */
async function sentDelivery(
  connection: DatabaseConnection,
  group: DemoGroup,
  delivery: {
    readonly kind: 'reply' | 'ack' | 'notice';
    readonly targetMessageId: string;
    readonly content: string;
    readonly at: Date;
    readonly ticketId?: string;
    readonly entryId?: string;
    readonly payload?: unknown;
    readonly failed?: boolean;
  },
): Promise<void> {
  const failed = Boolean(delivery.failed);
  const id = randomUUID();
  await connection.query
    .insertInto('messagingOutbound')
    .values({
      id,
      platform: group.provider,
      connectionId: await imConnectionId(connection, group.provider),
      key: id,
      subjectType: delivery.ticketId ? 'ticket' : null,
      subjectId: delivery.ticketId ?? null,
      resultId: delivery.entryId ?? null,
      kind: delivery.kind,
      chatId: group.chatId,
      targetMessageId: delivery.targetMessageId,
      content: delivery.content,
      payload: delivery.payload ?? null,
      state: failed ? 'failed' : 'sent',
      attempts: failed ? ATTEMPTS : 1,
      nextAttemptAt: null,
      lastError: failed ? 'UNREACHABLE' : null,
      sentMessageId: failed ? null : messageIdFor(group),
      createdAt: delivery.at,
      sentAt: failed ? null : new Date(delivery.at.getTime() + 3 * SECOND),
    })
    .execute();
}
