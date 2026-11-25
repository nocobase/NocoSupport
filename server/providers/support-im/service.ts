import { randomUUID } from 'node:crypto';

import { ApiError } from '@nocobase/app-server/router';
import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';
import type { LifecycleRuntime } from '@nocobase/lifecycle';

import { recordCustomerMessage } from '../../support/customer-message.js';
import { writeTicketEntry } from '../../support/ticket-reply.js';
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
import { ackLanguageOf } from '../../support/acknowledgements.js';
import {
  imReply,
  readImAutoReplies,
  scriptLanguage,
  ticketLanguage,
} from '../../support/im-auto-replies.js';
import { IM_GROUPS_SETTINGS } from '../../support/resources.js';
import { readSetting } from '../../support/settings.js';
import { parseJson } from '../../support/ticket-rows.js';
import {
  placeFiles,
  type RefusedImFile,
  type StoredImFiles,
  withoutFileMarkers,
} from './files.js';
import { titleOf } from './title.js';
import { activeUsers, createTicket } from '../../support/tickets.js';

// A customer group as a channel, whichever service the group is on. Mentioning the bot opens a ticket, and writing in that
// ticket's thread continues it. What matters is stored the moment it arrives, because these services send it again unless
// it is answered within seconds, and handled afterwards; everything else said in a group is never stored at all. Failures
// come back to people: a message that keeps failing shows in settings, and a reply that could not be sent tells the
// ticket's owner.

export type Row = Record<string, unknown>;

export type ImConnectionState = 'off' | 'connecting' | 'connected' | 'error';

export interface ImLogger {
  warn(bindings: Record<string, unknown>, message: string): void;
}

/** A message that concerns a ticket, as the channel's service delivered it. */
export interface ImInbound {
  readonly messageId: string;
  readonly chatId: string;
  /** The message a reply hangs off; the message itself when it starts one. */
  readonly rootMessageId: string;
  readonly senderId: string | null;
  /** Written by someone of the organization running this application. */
  readonly fromOwnTenant: boolean;
  readonly mentionsBot: boolean;
  readonly messageType: string;
  readonly content: string;
  readonly mentions: readonly unknown[] | null;
}

const BACKOFF_MINUTES = [1, 5, 15, 60] as const;
/** A chat thread's ticket reopens whenever it is written in: a hundred years stands for always. */
const ALWAYS_REOPEN_DAYS = 36_500;
const CLAIM_MS = 2 * 60_000;
const BATCH = 20;
const RETENTION_DAYS = 30;
const DAY_MS = 86_400_000;

export const str = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : typeof value === 'number' || typeof value === 'boolean'
      ? String(value)
      : '';

export interface ImGroupDetails {
  readonly name: string | null;
  readonly external: boolean;
  readonly companyId?: string;
  readonly contactId?: string;
}

export abstract class ImChannelService {
  abstract readonly provider: ImProvider;
  private draining: Promise<void> | null = null;
  private drainAgain = false;
  protected connection: { state: ImConnectionState; error: string | null } = {
    state: 'off',
    error: null,
  };

  constructor(
    protected readonly database: DatabaseManager,
    protected readonly runtime: () => LifecycleRuntime,
    protected readonly logger: ImLogger,
  ) {}

  protected root(): DatabaseConnection {
    return this.database.connection();
  }

  get connectionStatus(): { state: ImConnectionState; error: string | null } {
    return this.connection;
  }

  /** The saved connection settings, when there are any. */
  abstract app(): Promise<Row | undefined>;
  /** Sends a text into a thread and answers the sent message's id; `uuid` stays the same across attempts. */
  protected abstract send(
    app: Row,
    target: {
      chatId: string;
      messageId: string;
      text: string;
      uuid: string;
      payload: unknown;
      /** The ticket it is about, for a reply or an acknowledgement; none for a notice. */
      ticketId?: string | null;
      kind?: string;
    },
  ): Promise<string>;
  /** What the service says about a group; a channel that can tell who it is names its company and contact too. */
  protected abstract groupDetails(
    app: Row,
    chatId: string,
    message: Row,
  ): Promise<ImGroupDetails>;
  /** The sender's name as far as the service says it; a message with none just goes unsigned. */
  protected abstract senderName(
    app: Row,
    chatId: string,
    senderId: string,
  ): Promise<string | null>;
  /** What a stored message says, in words for a timeline. */
  protected abstract wordsOf(
    app: Row,
    message: Row,
    locale: unknown,
  ): Promise<string>;
  /** An error's short code for the delivery log. */
  protected abstract errorCode(error: unknown): string;

  private scoped(table: string) {
    return this.root()
      .query.selectFrom(table)
      .selectAll()
      .where('provider', '=', this.provider);
  }

  /** Kept on a group for its column; what the bot says goes in the customer's language instead. */
  protected defaultLocale(_app: Row): string {
    return 'zh-CN';
  }

  /** Finds the language of a new ticket's customer, a model asked where the ticket does not know; set by the agents. */
  private static ackLanguage:
    ((ticketId: string) => Promise<string | null>) | null = null;

  /** How a new ticket's acknowledgement finds the customer's language (the channels depend on nothing there). */
  static languageAcknowledgementsWith(
    find: (ticketId: string) => Promise<string | null>,
  ): void {
    ImChannelService.ackLanguage = find;
  }

  /**
   * The language what lands on a ticket from here is written in where the channel has no words of its own, such as a
   * placeholder for a nameless member or a file left in the group: the team's, which is who reads the ticket.
   */
  private async teamLocale(): Promise<string> {
    try {
      const { values } = await readSetting(this.root(), 'agent');
      return values.workingLanguage.startsWith('zh') ? 'zh-CN' : 'en-US';
    } catch {
      return 'zh-CN';
    }
  }

  /**
   * Whether tickets go under the contact each writer is (a group, where several customers talk), rather than under the
   * one contact the conversation is bound to (a channel where one customer talks to you alone).
   */
  readonly byPerson: boolean = true;

  /** The message a message hangs off, when it is decided only as it is handled; by default as it arrived. */
  protected rootOf(_app: Row, message: Row): Promise<string> {
    return Promise.resolve(str(message.rootMessageId));
  }

  /** Whether trying a failed send again cannot help, so a person should know now. */
  protected isPermanent(_error: unknown): boolean {
    return false;
  }

  /** The files a message brought, fetched before its transaction opens. A channel that keeps none has none. */
  protected fetchFiles(_app: Row, _message: Row): Promise<readonly File[]> {
    return Promise.resolve([]);
  }

  /** The files a message brought that could not be fetched or were refused before it, each with why. */
  protected refusedOf(_message: Row): readonly RefusedImFile[] {
    return [];
  }

  /** The files written into a message's words, by the key their marker there names (`fileMarker`); none by default. */
  protected fileKeys(_message: Row): ReadonlyMap<File, string> {
    return new Map();
  }

  /**
   * Stores fetched files on what they belong to, in the transaction of the change, and answers those the upload policy
   * refused, each with why.
   */
  protected storeFiles(
    _connection: DatabaseConnection,
    _app: Row,
    _files: readonly File[],
    _owner: { readonly type: 'ticket' | 'ticketEntry'; readonly id: string },
  ): Promise<StoredImFiles> {
    return Promise.resolve({ stored: [], refused: [] });
  }

  /** A message the service took for sending and later could not deliver: a person's to deal with. */
  protected async deliveryFailed(
    sentMessageId: string,
    code: string,
  ): Promise<void> {
    const row = await this.scoped('supportImDeliveries')
      .where('sentMessageId', '=', sentMessageId)
      .executeTakeFirst();
    if (!row || row.state === 'failed') return;
    await this.root()
      .query.updateTable('supportImDeliveries')
      .set({ state: 'failed', lastError: code.slice(0, 64) })
      .where('id', '=', str(row.id))
      .execute();
    if (row.kind === 'reply') await this.tellOwner(row);
  }

  /** Whether a thread is a ticket's, so writing in it needs no mention. */
  protected async isTicketThread(rootMessageId: string): Promise<boolean> {
    return Boolean(
      await this.scoped('supportImThreads')
        .where('rootMessageId', '=', rootMessageId)
        .executeTakeFirst(),
    );
  }

  /** Stores a message that concerns a ticket, once however often it is delivered, and starts handling it. */
  protected async store(inbound: ImInbound): Promise<void> {
    const known = () =>
      this.scoped('supportImMessages')
        .where('messageId', '=', inbound.messageId)
        .executeTakeFirst();
    if (await known()) return;
    const now = new Date();
    try {
      await this.root()
        .query.insertInto('supportImMessages')
        .values({
          id: randomUUID(),
          provider: this.provider,
          messageId: inbound.messageId,
          chatId: inbound.chatId,
          rootMessageId: inbound.rootMessageId,
          senderId: inbound.senderId,
          fromOwnTenant: inbound.fromOwnTenant,
          mentionsBot: inbound.mentionsBot,
          messageType: inbound.messageType,
          content: inbound.content,
          mentions: inbound.mentions,
          state: 'pending',
          attempts: 0,
          nextAttemptAt: now,
          createdAt: now,
        })
        .execute();
    } catch (error) {
      // The same message can reach two connections at once: the unique id stops the second.
      if (!(await known())) throw error;
      return;
    }
    void this.drain().catch((error: unknown) => {
      this.logger.warn({ error: String(error) }, 'IM handling failed.');
    });
  }

  /** Handles what arrived and sends what is owed. Concurrent calls in this process share one run. */
  drain(): Promise<void> {
    // What arrives during a run may be behind what it has already read, so a call during one asks for another after it.
    this.drainAgain = this.draining !== null;
    this.draining ??= this.runUntilSettled().finally(() => {
      this.draining = null;
    });
    return this.draining;
  }

  private async runUntilSettled(): Promise<void> {
    do {
      this.drainAgain = false;
      await this.run();
    } while (this.drainAgain);
  }

  private async run(): Promise<void> {
    const app = await this.app();
    // A channel turned off or disconnected neither takes in nor sends: what waits goes once it is on again.
    if (!app?.enabled) return;
    await this.drainTable('supportImMessages', (row, now) =>
      this.handleClaimed(app, row, now),
    );
    await this.drainTable('supportImDeliveries', (row, now) =>
      this.sendClaimed(app, row, now),
    );
  }

  /** One at a time, oldest first: a ticket's messages stay in order, and these services limit how fast a group is written. */
  private async drainTable(
    table: string,
    work: (row: Row, now: Date) => Promise<void>,
  ): Promise<void> {
    for (;;) {
      const now = new Date();
      const due = await this.scoped(table)
        .where((eb) =>
          eb.or([
            eb.and([
              eb('state', '=', 'pending'),
              eb('nextAttemptAt', '<=', now),
            ]),
            eb.and([
              eb('state', '=', 'processing'),
              eb('claimedUntil', '<=', now),
            ]),
          ]),
        )
        .orderBy('createdAt', 'asc')
        .orderBy('id', 'asc')
        .limit(BATCH)
        .execute();
      if (!due.length) return;
      for (const row of due) await work(row, now);
      if (due.length < BATCH) return;
    }
  }

  private async claim(table: string, row: Row, now: Date): Promise<boolean> {
    const result = await this.root()
      .query.updateTable(table)
      .set({
        state: 'processing',
        claimedUntil: new Date(now.getTime() + CLAIM_MS),
      })
      .where('id', '=', str(row.id))
      .where('state', '=', str(row.state))
      .where('attempts', '=', Number(row.attempts))
      .execute();
    return result.updatedCount === 1;
  }

  private ticketRow(ticketId: string) {
    return this.root()
      .query.selectFrom('tickets')
      .select(['mergedIntoId', 'contactId'])
      .where('id', '=', ticketId)
      .executeTakeFirst();
  }

  private async setMessage(id: string, values: Row): Promise<void> {
    await this.root()
      .query.updateTable('supportImMessages')
      .set({ claimedUntil: null, nextAttemptAt: null, ...values })
      .where('id', '=', id)
      .execute();
  }

  private async handleClaimed(app: Row, row: Row, now: Date): Promise<void> {
    if (!(await this.claim('supportImMessages', row, now))) return;
    const id = str(row.id);
    try {
      await this.handle(app, row);
    } catch (error) {
      const attempts = Number(row.attempts) + 1;
      const wait = BACKOFF_MINUTES[attempts - 1];
      this.logger.warn(
        { messageId: str(row.messageId), error: String(error) },
        'An IM message could not be handled.',
      );
      await this.setMessage(id, {
        state: wait === undefined ? 'failed' : 'pending',
        attempts,
        reason: 'HANDLING_FAILED',
        nextAttemptAt:
          wait === undefined ? null : new Date(Date.now() + wait * 60_000),
      });
    }
  }

  /** The group a message came from, registered the first time it is seen so it can be bound in settings. */
  private async groupOf(app: Row, chatId: string, message: Row): Promise<Row> {
    const read = () =>
      this.scoped('supportImGroups')
        .where('chatId', '=', chatId)
        .executeTakeFirst();
    const found = await read();
    if (found) return found;
    let details: ImGroupDetails = {
      name: null,
      external: false,
    };
    try {
      details = await this.groupDetails(app, chatId, message);
    } catch (error) {
      // The group still needs to appear; settings names it as unnamed until someone binds it.
      this.logger.warn(
        { chatId, error: String(error) },
        'Could not read a group.',
      );
    }
    const now = new Date();
    try {
      await this.root()
        .query.insertInto('supportImGroups')
        .values({
          id: randomUUID(),
          provider: this.provider,
          chatId,
          name: details.name,
          external: details.external,
          companyId: details.companyId ?? null,
          contactId: details.contactId ?? null,
          locale: this.defaultLocale(app),
          createdAt: now,
          updatedAt: now,
        })
        .execute();
    } catch {
      // Another process registered it first; it is read below either way.
    }
    const group = await read();
    if (!group) throw new Error('The group could not be registered.');
    return group;
  }

  private async nameOf(
    app: Row,
    chatId: string,
    senderId: string,
  ): Promise<string | null> {
    // A demo group's people are known only by the names its messages were stored with.
    if (await this.isDemoChat(chatId)) {
      const said = await this.scoped('supportImMessages')
        .where('chatId', '=', chatId)
        .where('senderId', '=', senderId)
        .where('senderName', 'is not', null)
        .orderBy('createdAt', 'desc')
        .executeTakeFirst();
      return said?.senderName ? str(said.senderName) : null;
    }
    try {
      return await this.senderName(app, chatId, senderId);
    } catch {
      return null;
    }
  }

  /**
   * The contact someone in a group is, among its company's contacts: the one they were matched to before; else the one
   * contact there with their name; else a contact made for them with it. Only when the channel cannot name them does the
   * group's default contact stand in, or, without one, a contact made under a placeholder. `byName` says whether the
   * contact is the writer themself, so their words need no signature.
   */
  /**
   * Tells whoever may bind this channel's groups that a group waits for a company: once for the group, however many
   * messages wait in it. A group chat is bound on its channel's groups page, so it is those who hold `support.imGroups`
   * `update`; a person channel's conversation in its settings, so those who hold its settings' `update`. The
   * unrestricted administrators always.
   */
  private async tellUnbound(
    connection: DatabaseConnection,
    chatId: string,
    groupName: string,
  ): Promise<void> {
    const settings = this.byPerson
      ? IM_GROUPS_SETTINGS
      : `support.${this.provider}`;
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
        key: `channelGroupUnbound:${this.provider}:${chatId}:${userId}`,
        userId,
        type: 'channelGroupUnbound' as const,
        subject: null,
        data: { group: groupName, channel: this.provider },
        targetPath: this.byPerson
          ? `/channel-groups/${this.provider}`
          : `/settings/${this.provider}`,
        params: { label: groupName },
      })),
    );
  }

  /** Whether the channel is connected and on, for a contact's page to offer matching someone here to them. */
  async isOn(): Promise<boolean> {
    if (!this.byPerson) return false;
    return Boolean((await this.app())?.enabled);
  }

  /**
   * Who has written in the groups bound to a company, as candidates to match to one of its contacts by hand: the
   * channel's id for them, the name it gives them, and the contact they are matched to now, if any. Our own colleagues
   * in a customer's group are not among them.
   */
  async peopleOf(companyId: string): Promise<
    {
      senderId: string;
      name: string | null;
      contactId: string | null;
      group: string | null;
    }[]
  > {
    const app = await this.app();
    if (!app) return [];
    const senders = await this.root()
      .query.selectFrom('supportImMessages as m')
      .innerJoin('supportImGroups as g', (join) =>
        join
          .onRef('g.chatId', '=', 'm.chatId')
          .onRef('g.provider', '=', 'm.provider'),
      )
      .select([
        'm.senderId',
        'm.chatId',
        'm.fromOwnTenant',
        'g.external',
        'g.name',
      ])
      .where('m.provider', '=', this.provider)
      .where('g.companyId', '=', companyId)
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
      ? await this.root()
          .query.selectFrom('supportImPeople')
          .select(['senderId', 'contactId', 'name'])
          .where('provider', '=', this.provider)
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
          (await this.nameOf(app, chatId, senderId)) ??
          (link?.name ? str(link.name) : null),
        contactId: link ? str(link.contactId) : null,
        group,
      });
    }
    return people;
  }

  /** Matches someone in this channel to a contact by hand, in place of whoever they were matched to before. */
  async linkPerson(
    connection: DatabaseConnection,
    input: { senderId: string; contactId: string; name: string | null },
  ): Promise<{ id: string; createdAt: Date }> {
    const id = randomUUID();
    const createdAt = new Date();
    await connection.query
      .deleteFrom('supportImPeople')
      .where('provider', '=', this.provider)
      .where('senderId', '=', input.senderId)
      .execute();
    await connection.query
      .insertInto('supportImPeople')
      .values({
        id,
        provider: this.provider,
        senderId: input.senderId,
        contactId: input.contactId,
        name: input.name,
        createdAt,
      })
      .execute();
    return { id, createdAt };
  }

  private async personContact(
    connection: DatabaseConnection,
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
          provider: this.provider,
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
        .where('provider', '=', this.provider)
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
                .where('provider', '=', this.provider)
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
        name:
          name ?? imCopy(locale, 'unnamedMember', { id: senderId.slice(-6) }),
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

  private async handle(app: Row, row: Row): Promise<void> {
    const id = str(row.id);
    const chatId = str(row.chatId);
    const messageId = str(row.messageId);
    const provider = this.provider;
    const group = await this.groupOf(app, chatId, row);
    const company = group.companyId
      ? await this.root()
          .query.selectFrom('companies')
          .select('status')
          .where('id', '=', str(group.companyId))
          .executeTakeFirst()
      : undefined;
    // The group's default contact, if it has one still employed: only for someone the channel cannot say who they are.
    const fallback = group.contactId
      ? await this.root()
          .query.selectFrom('contacts')
          .select(['id', 'userId', 'name'])
          .where('id', '=', str(group.contactId))
          .where('employed', '=', true)
          .executeTakeFirst()
      : undefined;
    const locale = await this.teamLocale();
    if (company?.status !== 'active' || (!this.byPerson && !fallback)) {
      // Kept, not lost: binding the group picks it up. A customer writing alone is told once per message that it
      // waits; a group's customers are told nothing, and whoever may bind the group is told once that it waits.
      await this.root().transaction(async (connection) => {
        await connection.query
          .updateTable('supportImMessages')
          .set({
            state: 'waiting',
            reason: 'GROUP_NOT_BOUND',
            claimedUntil: null,
            nextAttemptAt: null,
          })
          .where('id', '=', id)
          .execute();
        if (Number(row.attempts) === 0 && !this.byPerson)
          await queueImDelivery(connection, {
            provider,
            kind: 'notice',
            chatId,
            targetMessageId: messageId,
            // Someone not yet known: their language only as plain as the script they wrote in.
            content: await imReply(
              connection,
              provider,
              'unbound',
              scriptLanguage(str(row.content)),
            ),
          });
        if (this.byPerson)
          await noticeSafely(connection, 'channelGroupUnbound', (savepoint) =>
            this.tellUnbound(savepoint, chatId, str(group.name)),
          );
      });
      return;
    }
    const rootMessageId = await this.rootOf(app, row);
    const words = await this.wordsOf(app, row, locale);
    const files = await this.fetchFiles(app, row);
    const notFetched = this.refusedOf(row);
    if (!words && !files.length && !notFetched.length) {
      // Only a mention, nothing said: nothing to open a ticket about.
      await this.setMessage(id, { state: 'processed', reason: 'EMPTY' });
      return;
    }
    const senderId = str(row.senderId);
    const name = senderId ? await this.nameOf(app, chatId, senderId) : null;
    // Files alone carry no words to sign: who sent them is the message's contact, or its sender's name on the side.
    const signed = name && words ? `${name}：${words}` : words;
    // What the message brought that its ticket does not hold, for the ticket to list under it, and who sent it.
    const recorded = (refused: readonly RefusedImFile[]) => ({
      senderName: name,
      refusedFiles: refused.length ? JSON.stringify(refused) : null,
    });
    // Whose words they are among the company's contacts: their ticket goes under them, and what they write is theirs.
    const person = async (connection: DatabaseConnection) =>
      this.byPerson
        ? this.personContact(connection, {
            companyId: str(group.companyId),
            senderId,
            name,
            locale,
            fallback: fallback ?? null,
            colleague: staffInExternalGroup,
          })
        : {
            id: str(fallback!.id),
            userId: fallback!.userId ? str(fallback!.userId) : null,
            byName: false,
          };
    const actorId = str(app.serviceUserId);
    const runtime = this.runtime();
    const thread = await this.scoped('supportImThreads')
      .where('rootMessageId', '=', rootMessageId)
      .executeTakeFirst();
    const staffInExternalGroup =
      Boolean(group.external) && Boolean(row.fromOwnTenant);

    if (!thread) {
      await this.root().transaction(async (connection) => {
        const contact = await person(connection);
        const created = await createTicket(
          connection,
          runtime,
          {
            // Files alone are named for them.
            title: titleOf(
              withoutFileMarkers(words) ||
                [
                  ...files.map((file) => file.name),
                  ...notFetched.map((file) => file.name),
                ].join(', '),
              chatId,
            ),
            // The ticket is theirs: their name is its contact's, so the words need no signature.
            description: contact.byName ? words : signed,
            companyId: str(group.companyId),
            contactId: str(contact.id),
            priority: 'normal',
            tagIds: [],
            ownerId: null,
            source: provider,
          },
          actorId,
          // The channel's service account creates it; the timeline names the customer who asked, as a mail's does. A
          // colleague asking for them in the group stays the channel's.
          staffInExternalGroup
            ? {}
            : { createdBy: { type: 'customer', id: contact.userId } },
        );
        await connection.query
          .insertInto('supportImThreads')
          .values({
            id: randomUUID(),
            provider,
            ticketId: created.id,
            chatId,
            rootMessageId,
            createdAt: new Date(),
          })
          .execute();
        const kept = await this.storeFiles(connection, app, files, {
          type: 'ticket',
          id: created.id,
        });
        const refused = [...notFetched, ...kept.refused];
        // Its files where they stood in what was asked, now that they are stored.
        const description = contact.byName ? words : signed;
        if (description.includes('\u2063'))
          await connection.query
            .updateTable('tickets')
            .set({
              description: placeFiles(
                description,
                kept.stored,
                this.fileKeys(row),
              ),
            })
            .where('id', '=', created.id)
            .execute();
        // Recorded in English, and put in the customer's language as it is sent (`sendClaimed`).
        if ((await readImAutoReplies(connection, provider)).ackEnabled)
          await queueImDelivery(connection, {
            provider,
            kind: 'ack',
            chatId,
            targetMessageId: rootMessageId,
            content: await imReply(connection, provider, 'ack', null, {
              number: created.number,
            }),
            ticketId: created.id,
          });
        await connection.query
          .updateTable('supportImMessages')
          .set({
            state: 'processed',
            reason: null,
            ticketId: created.id,
            claimedUntil: null,
            nextAttemptAt: null,
            ...recorded(refused),
          })
          .where('id', '=', id)
          .execute();
      });
      return;
    }

    // The thread's ticket, or the one it was merged into: what is said in the thread goes on there.
    let ticketId = str(thread.ticketId);
    let ticket = await this.ticketRow(ticketId);
    for (let hops = 0; ticket?.mergedIntoId && hops < 5; hops += 1) {
      ticketId = str(ticket.mergedIntoId);
      ticket = await this.ticketRow(ticketId);
    }
    // Only a ticket that is gone leaves a message nowhere to go; it stays in the group, recorded as refused.
    const refuse = () =>
      this.setMessage(id, {
        state: 'rejected',
        reason: 'TICKET_FINISHED',
      });
    if (!ticket || ticket.mergedIntoId) {
      await refuse();
      return;
    }
    try {
      await this.root().transaction(async (connection) => {
        let entryId: string;
        if (staffInExternalGroup) {
          // A colleague answering in the customer's group: the customer read it, so it is the reply it is, its
          // response timers met as any reply's; it is in the group already, so not sent there. Who said it is the
          // message's sender name, shown as the reply's author, so the words stand as they were written.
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
          const contact = await person(connection);
          const recorded = await recordCustomerMessage(connection, runtime, {
            ticketId,
            // A chat thread cannot be closed, so whatever is written in it is heard: a finished ticket reopens however
            // long ago it finished.
            reopenDays: ALWAYS_REOPEN_DAYS,
            actorId,
            authorId: contact.userId ? str(contact.userId) : null,
            // The ticket's own contact needs no signature; anyone else in its thread is named.
            content:
              contact.byName && contact.id === str(ticket.contactId)
                ? words
                : signed,
            requestKey: `${provider}:${messageId}`,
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
          // Said in the thread of a ticket merged into this one: the message says so, by that ticket's number, as
          // mail written on a merged ticket does.
          if (str(thread.ticketId) !== ticketId) {
            const merged = await connection.query
              .selectFrom('tickets')
              .select('number')
              .where('id', '=', str(thread.ticketId))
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
        const kept = await this.storeFiles(connection, app, files, {
          type: 'ticketEntry',
          id: entryId,
        });
        const refused = [...notFetched, ...kept.refused];
        // Its files where they stood in the message, now that they are stored.
        const written = await connection.query
          .selectFrom('ticketEntries')
          .select('content')
          .where('id', '=', entryId)
          .executeTakeFirst();
        if (
          typeof written?.content === 'string' &&
          written.content.includes('\u2063')
        )
          await connection.query
            .updateTable('ticketEntries')
            .set({
              content: placeFiles(
                written.content,
                kept.stored,
                this.fileKeys(row),
              ),
            })
            .where('id', '=', entryId)
            .execute();
        await connection.query
          .updateTable('supportImMessages')
          .set({
            state: 'processed',
            reason: null,
            ticketId,
            entryId,
            claimedUntil: null,
            nextAttemptAt: null,
            ...recorded(refused),
          })
          .where('id', '=', id)
          .execute();
      });
    } catch (error) {
      if (!(error instanceof ApiError) || error.reason !== 'TICKET_FINISHED')
        throw error;
      await refuse();
    }
  }

  private async sendClaimed(app: Row, row: Row, now: Date): Promise<void> {
    if (!(await this.claim('supportImDeliveries', row, now))) return;
    const id = str(row.id);
    const finish = (values: Row) =>
      this.root()
        .query.updateTable('supportImDeliveries')
        .set({ claimedUntil: null, nextAttemptAt: null, ...values })
        .where('id', '=', id)
        .execute();
    try {
      const text = await this.acknowledgementIn(row);
      // A demo group is in no chat: what is owed to it is recorded as sent, as the demo mailbox records its mail.
      const sentMessageId = (await this.isDemoChat(str(row.chatId)))
        ? `demo:${id}`
        : await this.send(app, {
            chatId: str(row.chatId),
            messageId: str(row.targetMessageId),
            text,
            uuid: id,
            payload: parseJson<unknown>(row.payload),
            ticketId: row.ticketId ? str(row.ticketId) : null,
            kind: str(row.kind),
          });
      await finish({
        state: 'sent',
        attempts: Number(row.attempts) + 1,
        lastError: null,
        sentMessageId,
        sentAt: new Date(),
      });
    } catch (error) {
      const attempts = Number(row.attempts) + 1;
      const wait = this.isPermanent(error)
        ? undefined
        : BACKOFF_MINUTES[attempts - 1];
      await finish({
        state: wait === undefined ? 'failed' : 'pending',
        attempts,
        lastError: this.errorCode(error).slice(0, 64),
        nextAttemptAt:
          wait === undefined ? null : new Date(Date.now() + wait * 60_000),
      });
      if (wait === undefined && row.kind === 'reply') await this.tellOwner(row);
    }
  }

  /**
   * A new ticket's acknowledgement in the customer's language, as the channel keeps it for that language, found once as
   * it is first sent and kept on the delivery so a retry does not ask again: the ticket's, else a model's reading of it,
   * else the script it is plainly written in; the English text it was recorded with when none says, or the language is
   * none of the twelve. Anything else goes as recorded.
   */
  private async acknowledgementIn(row: Row): Promise<string> {
    const recorded = str(row.content);
    const payload = parseJson<Record<string, unknown>>(row.payload) ?? {};
    if (row.kind !== 'ack' || !row.ticketId || payload.languageChosen)
      return recorded;
    const ticketId = str(row.ticketId);
    let language = await ticketLanguage(this.root(), ticketId);
    if (!language && ImChannelService.ackLanguage)
      language = ackLanguageOf(
        await ImChannelService.ackLanguage(ticketId).catch(() => null),
      );
    const ticket = await this.root()
      .query.selectFrom('tickets')
      .select(['number', 'title', 'description'])
      .where('id', '=', ticketId)
      .executeTakeFirst();
    // Without a model, words plainly in one script still say whose language it is.
    language ??= scriptLanguage(
      `${str(ticket?.title)}\n${str(ticket?.description)}`,
    );
    const text =
      language && ticket
        ? await imReply(this.root(), this.provider, 'ack', language, {
            number: str(ticket.number),
          })
        : recorded;
    await this.root()
      .query.updateTable('supportImDeliveries')
      .set({
        content: text,
        payload: JSON.stringify({ ...payload, languageChosen: true }),
      })
      .where('id', '=', str(row.id))
      .execute();
    return text;
  }

  /** A reply the customer never got is a person's to deal with. */
  protected async tellOwner(row: Row): Promise<void> {
    const ticketId = str(row.ticketId);
    const connection = this.root();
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
          key: `ticketReplyUndelivered:${str(row.id)}`,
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
  }

  /** A failed reply goes round again from the first attempt; false when there is no failed one by this id. */
  async retryDelivery(ticketId: string, deliveryId: string): Promise<boolean> {
    const result = await this.root()
      .query.updateTable('supportImDeliveries')
      .set({
        state: 'pending',
        attempts: 0,
        nextAttemptAt: new Date(),
        lastError: null,
      })
      .where('id', '=', deliveryId)
      .where('ticketId', '=', ticketId)
      .where('provider', '=', this.provider)
      .where('state', '=', 'failed')
      .execute();
    return result.updatedCount === 1;
  }

  /**
   * Marks a group shared with another company, once the service shows it is: whether a group is shared is read when it
   * first appears, and a channel registered as the bot joined may be shared only later. Our own people in it then count
   * as colleagues, not the customer.
   */
  protected async markExternal(chatId: string): Promise<void> {
    await this.root()
      .query.updateTable('supportImGroups')
      .set({ external: true, updatedAt: new Date() })
      .where('provider', '=', this.provider)
      .where('chatId', '=', chatId)
      .where('external', '=', false)
      .execute();
  }

  /**
   * Registers a group the bot was just added to, where the service says so, so it can be bound before anyone mentions
   * the bot there; whoever may bind it is told it waits, as for a group first seen by a message.
   */
  async addGroup(chatId: string): Promise<void> {
    const app = await this.app();
    if (!app?.enabled) return;
    const group = await this.groupOf(app, chatId, {});
    if (group.companyId || !this.byPerson) return;
    await this.root().transaction((connection) =>
      noticeSafely(connection, 'channelGroupUnbound', (savepoint) =>
        this.tellUnbound(savepoint, chatId, str(group.name)),
      ),
    );
  }

  /** What waited for this group, or failed in it, is tried again. */
  async requeueGroup(chatId: string): Promise<number> {
    const result = await this.root()
      .query.updateTable('supportImMessages')
      .set({
        state: 'pending',
        attempts: 1,
        nextAttemptAt: new Date(),
        reason: null,
      })
      .where('provider', '=', this.provider)
      .where('chatId', '=', chatId)
      .where('state', 'in', ['waiting', 'failed'])
      .execute();
    return result.updatedCount ?? 0;
  }

  /**
   * Whether a group is one the demo dataset made up (`server/support/demo/im.ts`): it is in no chat, so nothing about it
   * is asked of the service and nothing is sent there; what is owed to it is recorded as sent.
   */
  async isDemoChat(chatId: string): Promise<boolean> {
    const row = await this.root()
      .query.selectFrom('supportImGroups as g')
      .innerJoin('supportDemoRecords as r', 'r.recordId', 'g.id')
      .select('g.id')
      .where('r.collection', '=', 'supportImGroups')
      .where('g.provider', '=', this.provider)
      .where('g.chatId', '=', chatId)
      .executeTakeFirst();
    return Boolean(row);
  }

  /**
   * Asks the service for a group's name now and then, for a channel that can say it, so a renamed group reads as
   * renamed even where its events do not say so. Nothing by default.
   */
  async refreshGroup(_chatId: string): Promise<void> {
    return Promise.resolve();
  }

  /** Takes a group's new name, as the service says it now, where the group is known and its name changed. */
  async renameGroup(chatId: string, name: string | null): Promise<void> {
    const named = name?.trim();
    if (!named) return;
    await this.root()
      .query.updateTable('supportImGroups')
      .set({ name: named, updatedAt: new Date() })
      .where('provider', '=', this.provider)
      .where('chatId', '=', chatId)
      .where((w) => w.or([w('name', 'is', null), w('name', '!=', named)]))
      .execute();
  }

  /**
   * Forgets a group that is gone, by hand or because the service says it was disbanded: what waits or failed in it, the
   * replies not yet sent there, and which tickets had a thread in it, so replies on them stay on the ticket. The tickets,
   * their timelines and the replies already sent stay. Mentioned again, the group comes back unbound.
   */
  async removeGroup(chatId: string): Promise<boolean> {
    return this.root().transaction(async (connection) => {
      const removed = await connection.query
        .deleteFrom('supportImGroups')
        .where('provider', '=', this.provider)
        .where('chatId', '=', chatId)
        .execute();
      await connection.query
        .deleteFrom('supportImMessages')
        .where('provider', '=', this.provider)
        .where('chatId', '=', chatId)
        .execute();
      await connection.query
        .deleteFrom('supportImDeliveries')
        .where('provider', '=', this.provider)
        .where('chatId', '=', chatId)
        .where('state', '!=', 'sent')
        .execute();
      await connection.query
        .deleteFrom('supportImThreads')
        .where('provider', '=', this.provider)
        .where('chatId', '=', chatId)
        .execute();
      return Number(removed.deletedCount ?? 0) > 0;
    });
  }

  /** Handled messages and sent replies are kept for a month; what still needs a person is kept until it is dealt with. */
  async prune(now = new Date()): Promise<void> {
    const before = new Date(now.getTime() - RETENTION_DAYS * DAY_MS);
    await this.root()
      .query.deleteFrom('supportImMessages')
      .where('provider', '=', this.provider)
      .where('state', 'in', ['processed', 'rejected'])
      .where('createdAt', '<', before)
      .execute();
    await this.root()
      .query.deleteFrom('supportImDeliveries')
      .where('provider', '=', this.provider)
      .where('state', '=', 'sent')
      .where('createdAt', '<', before)
      .execute();
  }
}
