import type { ServerFileRepositoryManager } from '@nocobase/app-plugin-file/server';
import type { SecretsService } from '@nocobase/app-server/secrets';
import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';
import { LifecycleError, type LifecycleRuntime } from '@nocobase/lifecycle';

import {
  TICKET_LIFECYCLE,
  WAITING_CUSTOMER_SUBSTATUS,
} from '../../lifecycles/tickets.js';

import {
  FILES_COLLECTION,
  fileContents,
  PREVIEWABLE,
  servedMimeType,
} from '../../support/files.js';
import {
  imReply,
  scriptLanguage,
  ticketLanguage,
} from '../../support/im-auto-replies.js';
import { ackLanguageOf } from '../../support/acknowledgements.js';
import { readSetting } from '../../support/settings.js';
import { parseJson } from '../../support/ticket-rows.js';
import {
  type RefusedImFile,
  type StoredImFiles,
  storeImFiles,
} from '../support-im/files.js';
import {
  ImChannelService,
  str,
  type ImLogger,
  type Row,
} from '../support-im/service.js';
import {
  messageFiles,
  messageWords,
  type FeishuFileRef,
  type FeishuMention,
} from './content.js';
import {
  buttonCard,
  FEISHU_UNREACHABLE,
  FeishuApiError,
  FeishuGateway,
  textCard,
  type FeishuCardAction,
  type FeishuCredentials,
  type FeishuDomain,
  type FeishuMessageEvent,
} from './gateway.js';

// Feishu as a group channel: its connection, what its events and messages look like, and what it can say about a group.

export const FEISHU_SECRET_PURPOSE = 'support.feishu';
export const FEISHU_APP_ID = 'default';
const NAMES_FOR_MS = 10 * 60_000;
/** The extension a file that came without a name is given, by the type Feishu served it as. */
const MIME_EXTENSIONS: Readonly<Record<string, string>> = {
  ...Object.fromEntries(
    Object.entries(PREVIEWABLE).map(([ext, mime]) => [mime, ext]),
  ),
  'image/jpeg': 'jpg',
  'video/mp4': 'mp4',
  'audio/opus': 'opus',
};
const KIND_EXTENSIONS: Readonly<Record<FeishuFileRef['kind'], string>> = {
  image: 'png',
  video: 'mp4',
  audio: 'opus',
  file: 'bin',
};

export interface FeishuOptions {
  /** Where the API is, in place of Feishu's own: for tests. */
  readonly baseUrl?: string;
  /** Opens the long connection on start; off in tests, which hand events to `receive`. */
  readonly longConnection: boolean;
}

export class SupportFeishuService extends ImChannelService {
  readonly provider = 'feishu';
  private gateway: { key: string; value: FeishuGateway } | null = null;
  private closeConnection: (() => void) | null = null;
  private readonly names = new Map<
    string,
    { at: number; names: ReadonlyMap<string, string> }
  >();
  /** Which groups are topic groups, asked of Feishu once in a while rather than for every message said in them. */
  private readonly topics = new Map<string, { at: number; topic: boolean }>();
  /** The files a message's words were written with, downloaded then, until the message's change stores them. */
  private readonly downloaded = new WeakMap<Row, readonly File[]>();
  /** The files a message brought that were not downloaded, and why, until the message's change records them. */
  private readonly notDownloaded = new WeakMap<Row, readonly RefusedImFile[]>();
  /** The downloaded files by their Feishu key, for those written into a rich text's words to stand where they were. */
  private readonly keys = new WeakMap<Row, ReadonlyMap<File, string>>();

  constructor(
    database: DatabaseManager,
    private readonly secrets: SecretsService,
    runtime: () => LifecycleRuntime,
    private readonly files: ServerFileRepositoryManager,
    private readonly options: FeishuOptions,
    logger: ImLogger,
  ) {
    super(database, runtime, logger);
  }

  get canSeal(): boolean {
    return this.secrets.ready;
  }

  private sealOptions() {
    return { purpose: FEISHU_SECRET_PURPOSE, aad: [FEISHU_APP_ID] };
  }

  seal(secret: string): string {
    return this.secrets.seal(secret, this.sealOptions());
  }

  gatewayFor(credentials: FeishuCredentials): FeishuGateway {
    return new FeishuGateway(credentials, this.options.baseUrl);
  }

  /** A gateway with the secret already saved, for checking a changed id or domain against it. */
  savedGateway(
    sealed: string,
    appId: string,
    domain: FeishuDomain,
  ): FeishuGateway {
    return this.gatewayFor({
      appId,
      domain,
      appSecret: this.secrets.open(sealed, this.sealOptions()),
    });
  }

  async app(): Promise<Row | undefined> {
    return this.root()
      .query.selectFrom('supportFeishuApps')
      .selectAll()
      .where('id', '=', FEISHU_APP_ID)
      .executeTakeFirst();
  }

  /** The saved app's gateway, kept while its settings stand so its token is reused. */
  private gatewayOf(app: Row): FeishuGateway {
    const key = [app.appId, app.domain, app.appSecret].map(str).join('|');
    if (this.gateway?.key !== key)
      this.gateway = {
        key,
        value: this.gatewayFor({
          appId: str(app.appId),
          appSecret: this.secrets.open(str(app.appSecret), this.sealOptions()),
          domain: str(app.domain) as FeishuDomain,
        }),
      };
    return this.gateway.value;
  }

  /** Opens the connection the saved settings ask for, closing any other. */
  async connect(): Promise<void> {
    this.disconnect();
    const app = await this.app();
    if (!app?.enabled || !this.options.longConnection) return;
    let gateway: FeishuGateway;
    try {
      gateway = this.gatewayOf(app);
    } catch {
      this.connection = { state: 'error', error: 'SECRET_UNAVAILABLE' };
      return;
    }
    this.connection = { state: 'connecting', error: null };
    this.closeConnection = gateway.connect({
      onMessage: (event) => this.receive(event),
      onBotAdded: (chatId) => this.addGroup(chatId),
      onDisbanded: (chatId) => this.disbanded(chatId),
      onChatUpdated: (chatId, name) => this.chatUpdated(chatId, name),
      onCardAction: (event) => this.cardAction(event),
      onReady: () => {
        this.connection = { state: 'connected', error: null };
      },
      onError: (error) => {
        this.connection = {
          state: 'error',
          error: error.message.slice(0, 200),
        };
        this.logger.warn(
          { error: error.message },
          'The Feishu connection failed.',
        );
      },
    });
  }

  disconnect(): void {
    this.closeConnection?.();
    this.closeConnection = null;
    this.connection = { state: 'off', error: null };
  }

  /** A disbanded group is removed as by hand, so it leaves the list and its tickets stop replying into it. */
  async disbanded(chatId: string): Promise<void> {
    const app = await this.app();
    if (!app?.enabled) return;
    await this.removeGroup(chatId);
  }

  /**
   * A group's settings changed: its new name is taken, read from Feishu where the event did not say it (the name was not
   * what changed, then, or the event left it out).
   */
  async chatUpdated(chatId: string, name: string | null): Promise<void> {
    const app = await this.app();
    if (!app?.enabled) return;
    if (name !== null) {
      await this.renameGroup(chatId, name);
      return;
    }
    await this.chatInfo(app, chatId, true).catch(() => undefined);
  }

  /** The group's name as Feishu says it, read at most every ten minutes; as a ticket of it is opened, say. */
  override async refreshGroup(chatId: string): Promise<void> {
    const app = await this.app();
    if (!app?.enabled) return;
    await this.chatInfo(app, chatId);
  }

  /**
   * What Feishu says of a group now, read at most every ten minutes unless `fresh`: whether it is a topic group, and its
   * name, which the group takes when it changed, so a renamed group reads as renamed within minutes of anyone writing.
   */
  private async chatInfo(
    app: Row,
    chatId: string,
    fresh = false,
  ): Promise<{ topic: boolean }> {
    const cached = this.topics.get(chatId);
    if (!fresh && cached && Date.now() - cached.at < NAMES_FOR_MS)
      return cached;
    const chat = await this.gatewayOf(app).chat(chatId);
    this.topics.set(chatId, { at: Date.now(), topic: chat.topic });
    await this.renameGroup(chatId, chat.name);
    return { topic: chat.topic };
  }

  /**
   * What the connection hands over. Answers fast and writes only what concerns a ticket: a mention of the bot, a message
   * in a thread that is a ticket, or a customer's new topic in a topic group the bot knows. Anything else said in the group is
   * dropped here, unread and unstored.
   */
  async receive(event: FeishuMessageEvent): Promise<void> {
    if (event.senderType !== 'user' || event.chatType !== 'group') return;
    const app = await this.app();
    if (!app?.enabled) return;
    const botOpenId = str(app.botOpenId);
    const mentionsBot = event.mentions.some(
      (mention) => mention.openId === botOpenId,
    );
    const inTicket =
      event.rootId !== null && (await this.isTicketThread(event.rootId));
    const fromOwnTenant =
      Boolean(event.tenantKey) && event.senderTenantKey === event.tenantKey;
    if (
      !mentionsBot &&
      !inTicket &&
      (event.rootId !== null ||
        !(await this.opensTopic(app, event.chatId, fromOwnTenant)))
    )
      return;
    await this.store({
      messageId: event.messageId,
      chatId: event.chatId,
      rootMessageId: event.rootId ?? event.messageId,
      senderId: event.senderOpenId,
      fromOwnTenant,
      mentionsBot,
      messageType: event.messageType,
      content: event.content,
      mentions: event.mentions,
    });
    // Someone wrote in a group the bot keeps: its name follows Feishu's, read now and then, never holding this up.
    void this.chatInfo(app, event.chatId).catch(() => undefined);
  }

  /**
   * Whether a new topic opens a ticket without a mention: in a topic group a new topic is how a customer asks, so there
   * it does, in any group the bot knows; before the binding it waits like a mention would. Our own colleagues' topics in
   * an external group are not a customer asking.
   */
  private async opensTopic(
    app: Row,
    chatId: string,
    fromOwnTenant: boolean,
  ): Promise<boolean> {
    const group = await this.root()
      .query.selectFrom('supportImGroups')
      .select('external')
      .where('provider', '=', this.provider)
      .where('chatId', '=', chatId)
      .executeTakeFirst();
    if (!group || (group.external && fromOwnTenant)) return false;
    try {
      return (await this.chatInfo(app, chatId)).topic;
    } catch {
      // Not known now: a mention still opens a ticket, and the next message asks again.
      return false;
    }
  }

  /**
   * Sends a reply as one rich text: its words, and its images, each a paragraph of its own, where it was written into the
   * words or after them; then each of its other files, and any image too large for rich text, as a message of its own
   * under its own `uuid`. A file Feishu refuses (the app lacks `im:resource`, say) is not tried again: the thread is told
   * how many did not come. Not reaching Feishu throws, so the whole reply is tried again; what was sent within the hour
   * is not sent twice.
   */
  private async sendWords(
    app: Row,
    target: {
      chatId: string;
      messageId: string;
      text: string;
      uuid: string;
      payload: unknown;
    },
  ): Promise<string> {
    const gateway = this.gatewayOf(app);
    const fileIds = (target.payload as { fileIds?: unknown } | null)?.fileIds;
    const ids = Array.isArray(fileIds) ? fileIds.map(str).filter(Boolean) : [];
    const rows: Row[] = ids.length
      ? await this.root()
          .query.selectFrom(FILES_COLLECTION)
          .selectAll()
          .where('id', 'in', ids)
          .execute()
      : [];
    const ordered = rows.sort(
      (a, b) => ids.indexOf(str(a.id)) - ids.indexOf(str(b.id)),
    );
    let refused = ids.length - ordered.length;
    const refusedBy = (error: unknown): void => {
      if (
        !(error instanceof FeishuApiError) ||
        error.code === FEISHU_UNREACHABLE
      )
        throw error;
      refused += 1;
      this.logger.warn(
        { code: error.code, error: error.message },
        'Feishu refused a reply’s file.',
      );
    };
    const contents = await fileContents(ordered);
    // The images that go into the rich text, uploaded first: by the file's id, their Feishu key.
    const imageKeys = new Map<string, string>();
    const others: (typeof contents)[number][] = [];
    for (const file of contents) {
      if (
        !FeishuGateway.fitsPost({
          mimeType: file.mimeType,
          size: file.bytes.length,
        })
      ) {
        others.push(file);
        continue;
      }
      try {
        imageKeys.set(file.id, await gateway.uploadImage(file.bytes));
      } catch (error) {
        refusedBy(error);
      }
    }
    // The words, broken where an image was written into them, and the images not written in after them.
    const blocks: ({ words: string } | { imageKey: string })[] = [];
    const placed = new Set<string>();
    const pieces = target.text.split(
      /!\[[^\]]*\]\(attachment:\/\/([^)\s]+)\)/u,
    );
    for (const [index, piece] of pieces.entries()) {
      if (index % 2 === 0) {
        if (piece.trim()) blocks.push({ words: piece.trim() });
        continue;
      }
      const key = imageKeys.get(piece);
      if (key && !placed.has(piece)) {
        blocks.push({ imageKey: key });
        placed.add(piece);
      }
    }
    for (const [id, key] of imageKeys)
      if (!placed.has(id)) blocks.push({ imageKey: key });
    const sent: string[] = [];
    if (blocks.length)
      sent.push(
        await gateway.replyPost({
          messageId: target.messageId,
          blocks,
          uuid: target.uuid,
        }),
      );
    for (const [index, file] of others.entries()) {
      try {
        sent.push(
          await gateway.replyFile({
            messageId: target.messageId,
            file,
            uuid: `${target.uuid}:${index + 1}`,
          }),
        );
      } catch (error) {
        refusedBy(error);
      }
    }
    if (refused) {
      // In the language the reply is plainly written in, which is the customer's.
      const note = await imReply(
        this.root(),
        this.provider,
        'filesNotSent',
        scriptLanguage(target.text),
        { count: refused },
      );
      sent.push(
        await gateway.reply({
          messageId: target.messageId,
          text: note,
          uuid: `${target.uuid}:files`,
        }),
      );
    }
    return sent[0] ?? '';
  }

  /** A reply, its files, and then, when its ticket now waits for the customer, the card asking whether it is solved. */
  protected async send(
    app: Row,
    target: {
      chatId: string;
      messageId: string;
      text: string;
      uuid: string;
      payload: unknown;
      ticketId?: string | null;
      kind?: string;
    },
  ): Promise<string> {
    const sent = await this.sendWords(app, target);
    if (target.kind === 'reply' && target.ticketId)
      await this.askResolved(app, {
        ticketId: target.ticketId,
        messageId: target.messageId,
        text: target.text,
        uuid: target.uuid,
      });
    return sent;
  }

  /**
   * After a reply on a ticket waiting for the customer, a card in the thread asks in their language whether the issue is
   * solved, with a button that resolves it as theirs. The reply went already: a card that does not go is only logged.
   */
  private async askResolved(
    app: Row,
    target: {
      readonly ticketId: string;
      readonly messageId: string;
      readonly text: string;
      readonly uuid: string;
    },
  ): Promise<void> {
    const ticket = await this.root()
      .query.selectFrom('tickets')
      .innerJoin(
        'ticketSubstatuses',
        'ticketSubstatuses.id',
        'tickets.substatusId',
      )
      .select(['tickets.status', 'ticketSubstatuses.key'])
      .where('tickets.id', '=', target.ticketId)
      .executeTakeFirst();
    if (
      ticket?.status !== 'paused' ||
      ticket.key !== WAITING_CUSTOMER_SUBSTATUS
    )
      return;
    const language =
      (await ticketLanguage(this.root(), target.ticketId)) ??
      scriptLanguage(target.text);
    const say = (text: 'resolvePrompt' | 'resolveButton') =>
      imReply(this.root(), this.provider, text, language);
    try {
      await this.gatewayOf(app).replyCard({
        messageId: target.messageId,
        card: buttonCard({
          text: await say('resolvePrompt'),
          button: await say('resolveButton'),
          // The card's language travels with it, for what it says once pressed.
          value: {
            action: 'resolve',
            ticketId: target.ticketId,
            language: language ?? '',
          },
        }),
        uuid: `${target.uuid}:resolve`,
      });
    } catch (error) {
      this.logger.warn(
        { error: error instanceof Error ? error.message : String(error) },
        'The card asking whether a ticket is solved did not go.',
      );
    }
  }

  /**
   * A press of the card's button: the ticket is resolved as the customer's, recorded as the account of the contact who
   * pressed it where they have one, else as the channel's. Only a press in the ticket's own group counts. The answer is
   * Feishu's reply to the press: the card then says it is resolved, as it does for a ticket finished meanwhile.
   */
  async cardAction(event: FeishuCardAction): Promise<unknown> {
    const value: { action?: unknown; ticketId?: unknown; language?: unknown } =
      typeof event.value === 'object' && event.value !== null
        ? event.value
        : {};
    if (value.action !== 'resolve' || typeof value.ticketId !== 'string')
      return {};
    const app = await this.app();
    if (!app?.enabled) return {};
    const ticketId = value.ticketId;
    const thread = await this.root()
      .query.selectFrom('supportImThreads')
      .select('chatId')
      .where('provider', '=', this.provider)
      .where('ticketId', '=', ticketId)
      .executeTakeFirst();
    if (!thread || str(thread.chatId) !== event.chatId) return {};
    const ticket = await this.root()
      .query.selectFrom('tickets')
      .select(['number', 'status', 'mergedIntoId'])
      .where('id', '=', ticketId)
      .executeTakeFirst();
    if (!ticket || ticket.mergedIntoId) return {};
    const done = async () => {
      const words = await imReply(
        this.root(),
        this.provider,
        'resolved',
        (await ticketLanguage(this.root(), ticketId)) ??
          ackLanguageOf(
            typeof value.language === 'string' ? value.language : null,
          ),
        { number: Number(ticket.number) },
      );
      return {
        toast: { type: 'success', content: words },
        card: { type: 'raw', data: textCard(words) },
      };
    };
    if (ticket.status === 'done') return done();
    const person = event.openId
      ? await this.root()
          .query.selectFrom('supportImPeople')
          .innerJoin('contacts', 'contacts.id', 'supportImPeople.contactId')
          .select('contacts.userId')
          .where('supportImPeople.provider', '=', this.provider)
          .where('supportImPeople.senderId', '=', event.openId)
          .executeTakeFirst()
      : undefined;
    try {
      await this.runtime().fire(
        TICKET_LIFECYCLE,
        ticketId,
        'customerResolved',
        {
          actor: {
            id: person?.userId ? str(person.userId) : str(app.serviceUserId),
          },
          requestId: `customerResolved:feishu:${event.messageId ?? ticketId}`,
        },
      );
    } catch (error) {
      // Finished meanwhile, by someone else: it is resolved all the same.
      if (
        !(error instanceof LifecycleError) ||
        (error.code !== 'INVALID_STATE' && error.code !== 'CONFLICT')
      )
        throw error;
    }
    return done();
  }

  protected groupDetails(app: Row, chatId: string) {
    return this.gatewayOf(app).chat(chatId);
  }

  /** Feishu says names by group, and external members may not be among them. */
  protected async senderName(
    app: Row,
    chatId: string,
    senderId: string,
  ): Promise<string | null> {
    const cached = this.names.get(chatId);
    if (cached && Date.now() - cached.at < NAMES_FOR_MS)
      return cached.names.get(senderId) ?? null;
    try {
      const names = await this.gatewayOf(app).memberNames(chatId);
      this.names.set(chatId, { at: Date.now(), names });
      return names.get(senderId) ?? null;
    } catch {
      this.names.set(chatId, { at: Date.now(), names: new Map() });
      return null;
    }
  }

  /**
   * What a message says, its files downloaded first. One that could not be kept is left out of the words and listed with
   * why (`refusedOf`): any the upload policy refuses by count, size or type, and any Feishu does not hand over (an
   * external group's, or without the `im:message:readonly` scope). Those stay in the group; the message goes on
   * without them.
   */
  protected async wordsOf(
    app: Row,
    message: Row,
    locale: unknown,
  ): Promise<string> {
    const stored = parseJson<unknown>(message.mentions);
    const messageType = str(message.messageType);
    const content = str(message.content);
    const refs = messageFiles(messageType, content);
    const missed = new Set<string>();
    const refused: RefusedImFile[] = [];
    const refuse = (key: string, name: string, reason: string): void => {
      missed.add(key);
      refused.push({ name, reason });
    };
    if (refs.length) {
      const policy = (await readSetting(this.root(), 'uploads')).values;
      const kept: File[] = [];
      const keys = new Map<File, string>();
      for (const [index, ref] of refs.entries()) {
        // One that came without a name is named as a downloaded one would be, without the type only its bytes tell.
        const named =
          ref.name ??
          `${ref.kind}-${str(message.messageId).slice(-8)}-${index + 1}`;
        if (kept.length >= policy.maxFiles) {
          refuse(ref.key, named, 'FILES_TOO_MANY');
          continue;
        }
        try {
          const { bytes, mimeType } = await this.gatewayOf(app).resource({
            messageId: str(message.messageId),
            key: ref.key,
            type: ref.type,
          });
          const filename =
            ref.name ??
            `${ref.kind}-${str(message.messageId).slice(-8)}-${index + 1}.${MIME_EXTENSIONS[mimeType] ?? KIND_EXTENSIONS[ref.kind]}`;
          const ext = /\.([^.]+)$/u.exec(filename)?.[1]?.toLowerCase() ?? '';
          if (bytes.length > policy.maxFileSizeMb * 1024 * 1024) {
            refuse(ref.key, filename, 'FILE_TOO_LARGE');
            continue;
          }
          if (policy.blockedExtensions.includes(ext)) {
            refuse(ref.key, filename, 'FILE_TYPE_BLOCKED');
            continue;
          }
          const file = new File([new Uint8Array(bytes)], filename, {
            type:
              mimeType === 'application/octet-stream'
                ? servedMimeType(ext)
                : mimeType,
          });
          kept.push(file);
          keys.set(file, ref.key);
        } catch (error) {
          refuse(ref.key, named, 'FILE_NOT_FETCHED');
          this.logger.warn(
            {
              code: error instanceof FeishuApiError ? error.code : undefined,
              error: error instanceof Error ? error.message : String(error),
            },
            'A Feishu message’s file could not be downloaded.',
          );
        }
      }
      this.downloaded.set(message, kept);
      this.keys.set(message, keys);
      this.notDownloaded.set(message, refused);
    }
    return messageWords({
      messageType,
      content,
      mentions: (Array.isArray(stored) ? stored : []) as FeishuMention[],
      botOpenId: str(app.botOpenId) || null,
      locale,
      missed,
    });
  }

  protected override fetchFiles(
    _app: Row,
    message: Row,
  ): Promise<readonly File[]> {
    return Promise.resolve(this.downloaded.get(message) ?? []);
  }

  protected override fileKeys(message: Row): ReadonlyMap<File, string> {
    return this.keys.get(message) ?? new Map();
  }

  protected override refusedOf(message: Row): readonly RefusedImFile[] {
    return this.notDownloaded.get(message) ?? [];
  }

  protected override storeFiles(
    connection: DatabaseConnection,
    app: Row,
    files: readonly File[],
    owner: { readonly type: 'ticket' | 'ticketEntry'; readonly id: string },
  ): Promise<StoredImFiles> {
    return storeImFiles(this.files, connection, app, files, owner);
  }

  protected errorCode(error: unknown): string {
    return error instanceof FeishuApiError ? error.code : 'SEND_FAILED';
  }
}
