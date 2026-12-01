import { randomUUID } from 'node:crypto';

import type { ServerFileRepositoryManager } from '@nocobase/app-plugin-file/server';
import {
  MessagingIgnored,
  type MessagingChannel,
  type MessagingHandler,
  type MessagingMessageContext,
} from '@nocobase/app-plugin-messaging/server';
import { ApiError } from '@nocobase/app-server/router';
import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';
import type { LifecycleRuntime } from '@nocobase/lifecycle';

import { ackLanguageOf } from '../../support/acknowledgements.js';
import { imServiceUserId } from '../../support/discord-connection.js';
import { recordCustomerMessage } from '../../support/customer-message.js';
import {
  imReply,
  readImAutoReplies,
  scriptLanguage,
  ticketLanguage,
} from '../../support/im-auto-replies.js';
import {
  imCopy,
  queueImDelivery,
  type ImProvider,
} from '../../support/im-outbox.js';
import {
  noticeSafely,
  recordNotices,
  ticketLabel,
} from '../../support/inbox.js';
import { myTicketPath } from '../../support/inbox-senders.js';
import { IM_GROUPS_SETTINGS } from '../../support/resources.js';
import { readSetting } from '../../support/settings.js';
import { writeTicketEntry } from '../../support/ticket-reply.js';
import { parseJson } from '../../support/ticket-rows.js';
import { activeUsers, createTicket } from '../../support/tickets.js';
import {
  placeFiles,
  storeImFiles,
  type RefusedImFile,
  withoutFileMarkers,
} from './files.js';
import { titleOf } from './title.js';
import { IM_CHAT_CONTACTS, str, type Row } from './values.js';

// What a message in a customer's chat means to support, whichever platform it is on: the messaging engine stores it,
// reads it and records the outcome; this handler opens a ticket for a new thread and continues the ticket of a known one.
// Chats are bound to a company (`subjectType` `company`), threads to a ticket. Mentioning the bot opens a ticket, and
// writing in that ticket's thread continues it. A reply that could not be sent tells the ticket's owner.

/** A chat thread's ticket reopens whenever it is written in: a hundred years stands for always. */
const ALWAYS_REOPEN_DAYS = 36_500;

/** What a chat is bound to in support. */
export const IM_CHAT_SUBJECT = 'company';
export const IM_THREAD_SUBJECT = 'ticket';

export interface TicketHandlerDeps {
  readonly database: DatabaseManager;
  readonly runtime: () => LifecycleRuntime;
  readonly files: () => ServerFileRepositoryManager;
}

/** Finds the language of a new ticket's customer, a model asked where the ticket does not know; set by the agents. */
let ackLanguage: ((ticketId: string) => Promise<string | null>) | null = null;

/** How a new ticket's acknowledgement finds the customer's language (the channels depend on nothing there). */
export function languageImAcknowledgementsWith(
  find: (ticketId: string) => Promise<string | null>,
): void {
  ackLanguage = find;
}

const platformOf = (channel: MessagingChannel) =>
  channel.platform as ImProvider;

/** A chat's default contact, if it has one still employed: only for someone the channel cannot say who they are. */
async function chatContact(
  connection: DatabaseConnection,
  chat: Row,
): Promise<Row | undefined> {
  const link = await connection.query
    .selectFrom(IM_CHAT_CONTACTS)
    .select('contactId')
    .where('id', '=', str(chat.id))
    .executeTakeFirst();
  if (!link) return undefined;
  return connection.query
    .selectFrom('contacts')
    .select(['id', 'userId', 'name'])
    .where('id', '=', str(link.contactId))
    .where('employed', '=', true)
    .executeTakeFirst();
}

/** Sets or clears a chat's default contact. */
export async function setChatContact(
  connection: DatabaseConnection,
  chatRowId: string,
  contactId: string | null,
): Promise<void> {
  await connection.query
    .deleteFrom(IM_CHAT_CONTACTS)
    .where('id', '=', chatRowId)
    .execute();
  if (contactId)
    await connection.query
      .insertInto(IM_CHAT_CONTACTS)
      .values({ id: chatRowId, contactId, updatedAt: new Date() })
      .execute();
}

/** The company a chat is bound to, if any. */
const companyOf = (chat: Row): string | null =>
  chat.subjectType === IM_CHAT_SUBJECT && chat.subjectId
    ? str(chat.subjectId)
    : null;

/**
 * The language what lands on a ticket from here is written in where the channel has no words of its own, such as a
 * placeholder for a nameless member or a file left in the group: the team's, which is who reads the ticket.
 */
async function teamLocale(connection: DatabaseConnection): Promise<string> {
  try {
    const { values } = await readSetting(connection, 'agent');
    return values.workingLanguage.startsWith('zh') ? 'zh-CN' : 'en-US';
  } catch {
    return 'zh-CN';
  }
}

/**
 * Tells whoever may bind this channel's groups that a group waits for a company: once for the group, however many
 * messages wait in it. A group chat is bound on its channel's groups page, so it is those who hold `support.imGroups`
 * `update`; a person channel's conversation in its settings, so those who hold its settings' `update`. The
 * unrestricted administrators always.
 */
async function tellUnbound(
  connection: DatabaseConnection,
  channel: MessagingChannel,
  chatId: string,
  groupName: string,
): Promise<void> {
  const provider = platformOf(channel);
  const settings = channel.byPerson
    ? IM_GROUPS_SETTINGS
    : `support.${provider}`;
  const sets = await connection.query
    .selectFrom('authorizationPermissionSets')
    .select(['key', 'grants'])
    .execute();
  const binding = sets
    .filter(({ key, grants }) => {
      if (key === 'root') return true;
      const list = parseJson<
        {
          resource?: { type?: string; id?: string };
          actions?: { action?: string }[];
        }[]
      >(grants);
      return (list ?? []).some(
        (grant) =>
          grant.resource?.type === 'settings' &&
          grant.resource.id === settings &&
          (grant.actions ?? []).some((a) => a.action === 'update'),
      );
    })
    .map(({ key }) => str(key));
  if (!binding.length) return;
  const people = await connection.query
    .selectFrom('authorizationPermissionSetAssignments')
    .select('subjectId')
    .where('subjectType', '=', 'user')
    .where('permissionSetKey', 'in', binding)
    .execute();
  const active = await activeUsers(connection, [
    ...new Set(people.map((row) => str(row.subjectId))),
  ]);
  await recordNotices(
    connection,
    [...active].map((userId) => ({
      key: `channelGroupUnbound:${provider}:${chatId}:${userId}`,
      userId,
      type: 'channelGroupUnbound' as const,
      subject: null,
      data: { group: groupName, channel: provider },
      targetPath: channel.byPerson
        ? `/channel-groups/${provider}`
        : `/settings/${provider}`,
      params: { label: groupName },
    })),
  );
}

/**
 * The contact someone in a group is, among its company's contacts: the one they were matched to before; else the one
 * contact there with their name; else a contact made for them with it. Only when the channel cannot name them does the
 * group's default contact stand in, or, without one, a contact made under a placeholder. `byName` says whether the
 * contact is the writer themself, so their words need no signature.
 */
async function personContact(
  connection: DatabaseConnection,
  provider: ImProvider,
  input: {
    readonly companyId: string;
    readonly senderId: string;
    readonly name: string | null;
    readonly locale: unknown;
    readonly fallback: Row | null;
    /** One of our own colleagues in a customer's group: asking for the customer, never a contact of theirs. */
    readonly colleague?: boolean;
  },
): Promise<{ id: string; userId: string | null; byName: boolean }> {
  const { companyId, senderId, locale } = input;
  const name = input.name?.trim() || null;
  const found = (row: Row, byName: boolean) => ({
    id: str(row.id),
    userId: row.userId ? str(row.userId) : null,
    byName,
  });
  const employed = (filter: { id?: string; name?: string }) => {
    let query = connection.query
      .selectFrom('contacts')
      .select(['id', 'userId'])
      .where('companyId', '=', companyId)
      .where('employed', '=', true);
    if (filter.id) query = query.where('id', '=', filter.id);
    if (filter.name) query = query.where('name', '=', filter.name);
    return query.limit(50).execute();
  };
  const link = async (contactId: string) => {
    if (!senderId || input.colleague) return;
    await connection.query
      .insertInto('supportImPeople')
      .values({
        id: randomUUID(),
        provider,
        senderId,
        contactId,
        name,
        createdAt: new Date(),
      })
      .execute();
  };
  if (input.colleague) {
    if (input.fallback) return found(input.fallback, false);
    const primary = await connection.query
      .selectFrom('contacts')
      .select(['id', 'userId'])
      .where('companyId', '=', companyId)
      .where('employed', '=', true)
      .orderBy('primary', 'desc')
      .orderBy('createdAt', 'asc')
      .limit(1)
      .executeTakeFirst();
    if (primary) return found(primary, false);
  }
  if (senderId && !input.colleague) {
    const known = await connection.query
      .selectFrom('supportImPeople')
      .select(['id', 'contactId'])
      .where('provider', '=', provider)
      .where('senderId', '=', senderId)
      .executeTakeFirst();
    if (known) {
      const [contact] = await employed({ id: str(known.contactId) });
      if (contact) return found(contact, true);
      // Their contact left, or is another company's now: matched again below.
      await connection.query
        .deleteFrom('supportImPeople')
        .where('id', '=', str(known.id))
        .execute();
    }
  }
  if (!name && input.fallback) return found(input.fallback, false);
  if (name) {
    // A contact already matched to someone else here is that person's: two people of one name are two contacts.
    const matches = await employed({ name });
    const taken = matches.length
      ? new Set(
          (
            await connection.query
              .selectFrom('supportImPeople')
              .select('contactId')
              .where('provider', '=', provider)
              .where(
                'contactId',
                'in',
                matches.map((match) => str(match.id)),
              )
              .execute()
          ).map((row) => str(row.contactId)),
        )
      : new Set<string>();
    const free = matches.filter((match) => !taken.has(str(match.id)));
    if (free.length === 1) {
      await link(str(free[0].id));
      return found(free[0], true);
    }
  }
  const company = await connection.query
    .selectFrom('companies')
    .select('ownerId')
    .where('id', '=', companyId)
    .executeTakeFirstOrThrow();
  const id = randomUUID();
  const now = new Date();
  await connection.query
    .insertInto('contacts')
    .values({
      id,
      name: name ?? imCopy(locale, 'unnamedMember', { id: senderId.slice(-6) }),
      companyId,
      employed: true,
      primary: false,
      portalAccess: false,
      ownerId: str(company.ownerId),
      createdById: str(company.ownerId),
      createdAt: now,
      updatedAt: now,
    })
    .execute();
  await link(id);
  return { id, userId: null, byName: Boolean(name) };
}

/** Whether a chat is one the demo dataset made up (`server/support/demo/im.ts`): it is in no platform at all. */
export async function isDemoChat(
  connection: DatabaseConnection,
  channel: MessagingChannel,
  chatId: string,
): Promise<boolean> {
  const row = await connection.query
    .selectFrom('messagingChats as g')
    .innerJoin('supportDemoRecords as r', 'r.recordId', 'g.id')
    .select('g.id')
    .where('r.collection', '=', 'messagingChats')
    .where('g.platform', '=', channel.platform)
    .where('g.connectionId', '=', channel.connectionId)
    .where('g.chatId', '=', chatId)
    .executeTakeFirst();
  return Boolean(row);
}

/** Whether the channel is connected and on, for a contact's page to offer matching someone here to them. */
export async function isPeopleChannelOn(
  channel: MessagingChannel,
): Promise<boolean> {
  if (!channel.byPerson) return false;
  return Boolean((await channel.app())?.enabled);
}

/**
 * Who has written in the groups bound to a company, as candidates to match to one of its contacts by hand: the
 * channel's id for them, the name it gives them, and the contact they are matched to now, if any. Our own colleagues
 * in a customer's group are not among them.
 */
export async function peopleOf(
  connection: DatabaseConnection,
  channel: MessagingChannel,
  companyId: string,
): Promise<
  {
    senderId: string;
    name: string | null;
    contactId: string | null;
    group: string | null;
  }[]
> {
  const app = await channel.app();
  if (!app) return [];
  const senders = await connection.query
    .selectFrom('messagingInbound as m')
    .innerJoin('messagingChats as g', (join) =>
      join
        .onRef('g.chatId', '=', 'm.chatId')
        .onRef('g.platform', '=', 'm.platform')
        .onRef('g.connectionId', '=', 'm.connectionId'),
    )
    .select([
      'm.senderId',
      'm.chatId',
      'm.fromOwnTenant',
      'g.external',
      'g.name',
    ])
    .where('m.platform', '=', channel.platform)
    .where('m.connectionId', '=', channel.connectionId)
    .where('g.subjectType', '=', IM_CHAT_SUBJECT)
    .where('g.subjectId', '=', companyId)
    .where('m.senderId', 'is not', null)
    .orderBy('m.createdAt', 'desc')
    .limit(500)
    .execute();
  // Where each last wrote: their name is read there, and it tells apart two people of one name.
  const seen = new Map<string, { chatId: string; group: string | null }>();
  for (const row of senders) {
    const senderId = str(row.senderId);
    if (!senderId || seen.has(senderId)) continue;
    if (row.external && row.fromOwnTenant) continue;
    seen.set(senderId, {
      chatId: str(row.chatId),
      group: row.name ? str(row.name) : null,
    });
  }
  const links = seen.size
    ? await connection.query
        .selectFrom('supportImPeople')
        .select(['senderId', 'contactId', 'name'])
        .where('provider', '=', channel.platform)
        .where('senderId', 'in', [...seen.keys()])
        .execute()
    : [];
  const linked = new Map(links.map((row) => [str(row.senderId), row]));
  const people = [];
  for (const [senderId, { chatId, group }] of [...seen].slice(0, 100)) {
    const link = linked.get(senderId);
    people.push({
      senderId,
      name:
        (await channel.senderNameOf(app, chatId, senderId)) ??
        (link?.name ? str(link.name) : null),
      contactId: link ? str(link.contactId) : null,
      group,
    });
  }
  return people;
}

/** Matches someone in a channel to a contact by hand, in place of whoever they were matched to before. */
export async function linkPerson(
  connection: DatabaseConnection,
  channel: MessagingChannel,
  input: { senderId: string; contactId: string; name: string | null },
): Promise<{ id: string; createdAt: Date }> {
  const id = randomUUID();
  const createdAt = new Date();
  await connection.query
    .deleteFrom('supportImPeople')
    .where('provider', '=', channel.platform)
    .where('senderId', '=', input.senderId)
    .execute();
  await connection.query
    .insertInto('supportImPeople')
    .values({
      id,
      provider: channel.platform,
      senderId: input.senderId,
      contactId: input.contactId,
      name: input.name,
      createdAt,
    })
    .execute();
  return { id, createdAt };
}

function ticketRow(connection: DatabaseConnection, ticketId: string) {
  return connection.query
    .selectFrom('tickets')
    .select(['mergedIntoId', 'contactId'])
    .where('id', '=', ticketId)
    .executeTakeFirst();
}

/** Opens a ticket for a message that starts a thread. */
async function openTicket(
  deps: TicketHandlerDeps,
  context: MessagingMessageContext,
): Promise<{ ticketId: string; refused: RefusedImFile[] }> {
  const { connection, channel, app, chat, inbound, words, files } = context;
  const provider = platformOf(channel);
  const chatId = str(chat.chatId);
  const staffInExternalGroup =
    Boolean(chat.external) && Boolean(inbound.fromOwnTenant);
  const name = context.sender.name;
  const signed = name && words ? `${name}：${words}` : words;
  const contact = await contactOf(connection, context, staffInExternalGroup);
  const created = await createTicket(
    connection,
    deps.runtime(),
    {
      // Files alone are named for them.
      title: titleOf(
        withoutFileMarkers(words) ||
          [
            ...files.map((file) => file.name),
            ...context.refusedFiles.map((file) => file.name),
          ].join(', '),
        chatId,
      ),
      // The ticket is theirs: their name is its contact's, so the words need no signature.
      description: contact.byName ? words : signed,
      companyId: str(companyOf(chat)),
      contactId: str(contact.id),
      priority: 'normal',
      tagIds: [],
      ownerId: null,
      source: provider,
    },
    str(app.serviceUserId),
    // The channel's service account creates it; the timeline names the customer who asked, as a mail's does. A
    // colleague asking for them in the group stays the channel's.
    staffInExternalGroup
      ? {}
      : { createdBy: { type: 'customer', id: contact.userId } },
  );
  const kept = await storeImFiles(deps.files(), connection, app, files, {
    type: 'ticket',
    id: created.id,
  });
  // Its files where they stood in what was asked, now that they are stored.
  const description = contact.byName ? words : signed;
  if (description.includes('⁣'))
    await connection.query
      .updateTable('tickets')
      .set({
        description: placeFiles(description, kept.stored, context.fileKeys),
      })
      .where('id', '=', created.id)
      .execute();
  // Recorded in English, and put in the customer's language as it is sent (`prepare`).
  if ((await readImAutoReplies(connection, provider)).ackEnabled)
    await queueImDelivery(connection, {
      provider,
      kind: 'ack',
      chatId,
      targetMessageId: context.rootMessageId,
      content: await imReply(connection, provider, 'ack', null, {
        number: created.number,
      }),
      ticketId: created.id,
    });
  return {
    ticketId: created.id,
    refused: [...context.refusedFiles, ...kept.refused],
  };
}

/** Whose words they are among the company's contacts: their ticket goes under them, and what they write is theirs. */
async function contactOf(
  connection: DatabaseConnection,
  context: MessagingMessageContext,
  colleague: boolean,
): Promise<{ id: string; userId: string | null; byName: boolean }> {
  const { channel, chat } = context;
  const fallback = await chatContact(connection, chat);
  if (!channel.byPerson)
    return {
      id: str(fallback!.id),
      userId: fallback!.userId ? str(fallback!.userId) : null,
      byName: false,
    };
  return personContact(connection, platformOf(channel), {
    companyId: str(companyOf(chat)),
    senderId: str(context.sender.id),
    name: context.sender.name,
    locale: context.locale,
    fallback: fallback ?? null,
    colleague,
  });
}

/** Continues the ticket of a known thread, or the one it was merged into. */
async function continueTicket(
  deps: TicketHandlerDeps,
  context: MessagingMessageContext,
  threadTicketId: string,
): Promise<{ ticketId: string; entryId: string; refused: RefusedImFile[] }> {
  const { connection, channel, app, chat, inbound, words, files } = context;
  const provider = platformOf(channel);
  // The thread's ticket, or the one it was merged into: what is said in the thread goes on there.
  let ticketId = threadTicketId;
  let ticket = await ticketRow(connection, ticketId);
  for (let hops = 0; ticket?.mergedIntoId && hops < 5; hops += 1) {
    ticketId = str(ticket.mergedIntoId);
    ticket = await ticketRow(connection, ticketId);
  }
  // Only a ticket that is gone leaves a message nowhere to go; it stays in the group, recorded as refused.
  if (!ticket || ticket.mergedIntoId)
    throw new MessagingIgnored('TICKET_FINISHED');
  const staffInExternalGroup =
    Boolean(chat.external) && Boolean(inbound.fromOwnTenant);
  const actorId = str(app.serviceUserId);
  const name = context.sender.name;
  const signed = name && words ? `${name}：${words}` : words;
  let entryId: string;
  if (staffInExternalGroup) {
    // A colleague answering in the customer's group: the customer read it, so it is the reply it is, its response
    // timers met as any reply's; it is in the group already, so not sent there. Who said it is the message's sender
    // name, shown as the reply's author, so the words stand as they were written.
    const row = await connection
      .repository('tickets')
      .findOne({ filter: { id: ticketId } });
    if (!row) throw new Error('The ticket is gone.');
    const entry = await writeTicketEntry(
      connection,
      row,
      {
        type: 'reply',
        actorType: 'person',
        actorId,
        content: words,
        inChannel: true,
      },
      undefined,
      new Date(),
    );
    // Another write moved the ticket on meanwhile: the message is tried again.
    if (!entry) throw new Error('The ticket changed while recording.');
    entryId = str(entry.id);
  } else {
    const contact = await contactOf(connection, context, false);
    const recorded = await recordCustomerMessage(connection, deps.runtime(), {
      ticketId,
      // A chat thread cannot be closed, so whatever is written in it is heard: a finished ticket reopens however
      // long ago it finished.
      reopenDays: ALWAYS_REOPEN_DAYS,
      actorId,
      authorId: contact.userId ? str(contact.userId) : null,
      // The ticket's own contact needs no signature; anyone else in its thread is named.
      content:
        contact.byName && contact.id === str(ticket.contactId) ? words : signed,
      requestKey: `${provider}:${str(inbound.messageId)}`,
      refusal: (message) =>
        new ApiError({
          status: 'ABORTED',
          reason: 'TICKET_FINISHED',
          domain: 'support',
          message,
        }),
      notFound: () =>
        new ApiError({
          status: 'ABORTED',
          reason: 'TICKET_FINISHED',
          domain: 'support',
          message: 'The ticket is gone.',
        }),
    });
    entryId = recorded.entryId;
    // Said in the thread of a ticket merged into this one: the message says so, by that ticket's number, as mail
    // written on a merged ticket does.
    if (threadTicketId !== ticketId) {
      const merged = await connection.query
        .selectFrom('tickets')
        .select('number')
        .where('id', '=', threadTicketId)
        .executeTakeFirst();
      if (merged)
        await connection.repository('ticketEntries').updateOne({
          filter: { id: entryId },
          values: {
            changes: [
              {
                field: 'repliedOnNumber',
                from: null,
                to: Number(merged.number),
              },
            ],
          },
        });
    }
  }
  const kept = await storeImFiles(deps.files(), connection, app, files, {
    type: 'ticketEntry',
    id: entryId,
  });
  // Its files where they stood in the message, now that they are stored.
  const written = await connection.query
    .selectFrom('ticketEntries')
    .select('content')
    .where('id', '=', entryId)
    .executeTakeFirst();
  if (typeof written?.content === 'string' && written.content.includes('⁣'))
    await connection.query
      .updateTable('ticketEntries')
      .set({
        content: placeFiles(written.content, kept.stored, context.fileKeys),
      })
      .where('id', '=', entryId)
      .execute();
  return {
    ticketId,
    entryId,
    refused: [...context.refusedFiles, ...kept.refused],
  };
}

/** The handler support registers with the messaging engine: tickets from customers' chats. */
export function ticketMessagingHandler(
  deps: TicketHandlerDeps,
): MessagingHandler {
  const root = () => deps.database.connection();
  return {
    subjectType: IM_THREAD_SUBJECT,

    async admit({ channel, connection, chat, inbound }) {
      const companyId = companyOf(chat);
      const company = companyId
        ? await connection.query
            .selectFrom('companies')
            .select('status')
            .where('id', '=', companyId)
            .executeTakeFirst()
        : undefined;
      const fallback = await chatContact(connection, chat);
      if (company?.status === 'active' && (channel.byPerson || fallback))
        return undefined;
      // Kept, not lost: binding the group picks it up. A customer writing alone is told once per message that it
      // waits; a group's customers are told nothing, and whoever may bind the group is told once that it waits.
      const provider = platformOf(channel);
      const chatId = str(chat.chatId);
      if (Number(inbound.attempts) === 0 && !channel.byPerson)
        await queueImDelivery(connection, {
          provider,
          kind: 'notice',
          chatId,
          targetMessageId: str(inbound.messageId),
          // Someone not yet known: their language only as plain as the script they wrote in.
          content: await imReply(
            connection,
            provider,
            'unbound',
            scriptLanguage(str(inbound.content)),
          ),
        });
      if (channel.byPerson)
        await noticeSafely(connection, 'channelGroupUnbound', (savepoint) =>
          tellUnbound(savepoint, channel, chatId, str(chat.name)),
        );
      return { wait: 'GROUP_NOT_BOUND' };
    },

    locale: () => teamLocale(root()),

    async onMessage(given) {
      // The account the channel acts as: on its settings row, or, for Discord, support's own row of its connection.
      const context: MessagingMessageContext = {
        ...given,
        app: {
          ...given.app,
          serviceUserId: await imServiceUserId(
            given.connection,
            given.channel,
            given.app,
          ),
        },
      };
      if (!context.thread) {
        const opened = await openTicket(deps, context);
        return {
          subject: { type: IM_THREAD_SUBJECT, id: opened.ticketId },
          resultId: null,
          refusedFiles: opened.refused,
        };
      }
      let continued: Awaited<ReturnType<typeof continueTicket>>;
      try {
        continued = await continueTicket(
          deps,
          context,
          str(context.thread.subjectId),
        );
      } catch (error) {
        // The ticket finished or went while recording: the message stays in the chat, recorded as refused.
        if (error instanceof ApiError && error.reason === 'TICKET_FINISHED')
          throw new MessagingIgnored('TICKET_FINISHED');
        throw error;
      }
      return {
        subject: { type: IM_THREAD_SUBJECT, id: continued.ticketId },
        resultId: continued.entryId,
        refusedFiles: continued.refused,
      };
    },

    /**
     * A new ticket's acknowledgement in the customer's language, as the channel keeps it for that language, found once
     * as it is first sent and kept on the outbound row so a retry does not ask again: the ticket's, else a model's
     * reading of it, else the script it is plainly written in; the English text it was recorded with when none says,
     * or the language is none of the twelve. Anything else goes as recorded.
     */
    async prepare({ channel, outbound }) {
      const recorded = str(outbound.content);
      const payload =
        parseJson<Record<string, unknown>>(outbound.payload) ?? {};
      if (
        outbound.kind !== 'ack' ||
        !outbound.subjectId ||
        payload.languageChosen
      )
        return undefined;
      const ticketId = str(outbound.subjectId);
      const connection = root();
      let language = await ticketLanguage(connection, ticketId);
      if (!language && ackLanguage)
        language = ackLanguageOf(await ackLanguage(ticketId).catch(() => null));
      const ticket = await connection.query
        .selectFrom('tickets')
        .select(['number', 'title', 'description'])
        .where('id', '=', ticketId)
        .executeTakeFirst();
      // Without a model, words plainly in one script still say whose language it is.
      language ??= scriptLanguage(
        `${str(ticket?.title)}\n${str(ticket?.description)}`,
      );
      const text =
        language && ticket
          ? await imReply(connection, platformOf(channel), 'ack', language, {
              number: str(ticket.number),
            })
          : recorded;
      return { text, payload: { ...payload, languageChosen: true } };
    },

    /** A reply the customer never got is a person's to deal with. */
    async onUndelivered({ outbound }) {
      if (outbound.kind !== 'reply') return;
      const ticketId = str(outbound.subjectId);
      const connection = root();
      const ticket = await connection.query
        .selectFrom('tickets')
        .select(['id', 'number', 'title', 'ownerId'])
        .where('id', '=', ticketId)
        .executeTakeFirst();
      if (!ticket?.ownerId) return;
      const label = ticketLabel(ticket.number);
      await noticeSafely(connection, 'imReplyUndelivered', (savepoint) =>
        recordNotices(savepoint, [
          {
            key: `ticketReplyUndelivered:${str(outbound.id)}`,
            userId: str(ticket.ownerId),
            type: 'ticketReplyUndelivered',
            subject: { type: 'ticket', id: ticketId, label },
            data: {
              ticket: {
                id: ticketId,
                number: Number(ticket.number),
                title: str(ticket.title),
              },
            },
            targetPath: myTicketPath(ticketId),
            params: { label, title: str(ticket.title) },
          },
        ]),
      );
    },

    offline: ({ channel, chatId }) => isDemoChat(root(), channel, chatId),

    /** A platform that can tell whose a chat is (WhatsApp, by phone number) names its default contact too. */
    async chatRegistered({ connection, chat, details }) {
      const contactId = details.data?.contactId;
      if (typeof contactId === 'string' && contactId)
        await setChatContact(connection, str(chat.id), contactId);
    },

    /** The bot added to a group nobody has bound: whoever may bind it is told it waits. */
    async chatAdded({ channel, chat }) {
      if (companyOf(chat) || !channel.byPerson) return;
      await root().transaction((connection) =>
        noticeSafely(connection, 'channelGroupUnbound', (savepoint) =>
          tellUnbound(savepoint, channel, str(chat.chatId), str(chat.name)),
        ),
      );
    },

    async chatRemoved({ connection, chat }) {
      await setChatContact(connection, str(chat.id), null);
    },
  };
}
