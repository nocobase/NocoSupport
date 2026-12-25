import type { ConnectionsService } from '@nocobase/app-plugin-connections/server';
import {
  MessagingChannel,
  type MessagingChatDetails,
  type MessagingLogger,
  type MessagingRefusedFile,
  type MessagingRow,
  type MessagingSendTarget,
} from '@nocobase/app-plugin-messaging/server';
import type { DatabaseManager } from '@nocobase/db';

import {
  messageFiles,
  messageWords,
  type FeishuFileRef,
  type FeishuMention,
} from './content.js';
import {
  FEISHU_UNREACHABLE,
  FeishuApiError,
  FeishuGateway,
  type FeishuDomain,
  type FeishuMessageEvent,
} from './gateway.js';
import type {
  FeishuBusiness,
  FeishuFilePolicy,
  FeishuGatewayInput,
} from './tokens.js';

// One Feishu connection as a messaging channel: the long connection hands over what concerns a business record, and
// replies go back as rich text in the message's thread, files as their own messages.

export const FEISHU_PLATFORM: string = 'feishu';
/** What Feishu answers a reply into a topic closed in Feishu (seen in November 2026; its documentation does not list it). */
export const FEISHU_TOPIC_CLOSED: string = '230019';
/** What received files may be when the business sets no policy of its own (`FeishuBusiness.filePolicy`). */
export const FEISHU_DEFAULT_FILE_POLICY: FeishuFilePolicy = {
  maxFiles: 50,
  maxBytes: 30 * 1024 * 1024,
  blockedExtensions: [],
};
const NAMES_FOR_MS = 10 * 60_000;
/** A connection without an app secret: nothing to open. */
const NO_SECRET = 'NO_SECRET';
/** The extension a file that came without a name is given, by the type Feishu served it as. */
const MIME_EXTENSIONS: Readonly<Record<string, string>> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/bmp': 'bmp',
  'application/pdf': 'pdf',
  'text/plain': 'txt',
  'text/markdown': 'md',
  'text/csv': 'csv',
  'application/json': 'json',
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav',
  'audio/ogg': 'ogg',
  'audio/mp4': 'm4a',
  'audio/opus': 'opus',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
    'docx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation':
    'pptx',
};
/** The type a file served without one is given, by its extension. */
const EXTENSION_TYPES: Readonly<Record<string, string>> = {
  ...Object.fromEntries(
    Object.entries(MIME_EXTENSIONS).map(([mime, ext]) => [ext, mime]),
  ),
  jpeg: 'image/jpeg',
  log: 'text/plain',
};
const KIND_EXTENSIONS: Readonly<Record<FeishuFileRef['kind'], string>> = {
  image: 'png',
  video: 'mp4',
  audio: 'opus',
  file: 'bin',
};

export interface FeishuChannelOptions {
  /** Opens the long connection on start; off on a process that should not receive Feishu's events. */
  readonly longConnection: boolean;
}

export interface FeishuChannelDeps {
  readonly database: DatabaseManager;
  readonly connections: () => ConnectionsService;
  readonly logger: MessagingLogger;
  readonly options: FeishuChannelOptions;
  readonly business: () => FeishuBusiness;
  readonly gatewayFor: (input: FeishuGatewayInput) => FeishuGateway;
  /** The plugin's own words for a file not kept and a message the words cannot carry, in a locale. */
  readonly notes: (locale: string) => Promise<{
    readonly attachment: string;
    nonText(type: string): string;
  }>;
}

const str = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : typeof value === 'number' || typeof value === 'boolean'
      ? String(value)
      : '';

const parseJson = <T>(value: unknown): T | null => {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string') return value as T;
  try {
    return JSON.parse(value) as T;
  } catch {
    return null;
  }
};

export class FeishuChannel extends MessagingChannel {
  readonly platform: string = FEISHU_PLATFORM;
  private gateway: { key: string; value: FeishuGateway } | null = null;
  private closeConnection: (() => void) | null = null;
  private readonly names = new Map<
    string,
    { at: number; names: ReadonlyMap<string, string> }
  >();
  /** Which groups are topic groups, asked of Feishu once in a while rather than for every message said in them. */
  private readonly topics = new Map<string, { at: number; topic: boolean }>();
  /** The files a message's words were written with, downloaded then, until the message's change stores them. */
  private readonly downloaded = new WeakMap<MessagingRow, readonly File[]>();
  /** The files a message brought that were not downloaded, and why, until the message's change records them. */
  private readonly notDownloaded = new WeakMap<
    MessagingRow,
    readonly MessagingRefusedFile[]
  >();
  /** The downloaded files by their Feishu key, for those written into a rich text's words to stand where they were. */
  private readonly keys = new WeakMap<
    MessagingRow,
    ReadonlyMap<File, string>
  >();

  constructor(
    readonly connectionId: string,
    private readonly deps: FeishuChannelDeps,
  ) {
    super(deps.database, deps.logger);
  }

  protected defaultLocale(): string {
    return this.deps.business().chatLocale?.(this.connectionId) ?? 'en-US';
  }

  /**
   * The connection as the engine reads it: whether it is enabled, the app and domain, and the bot as its last test found
   * it. Undefined when there is no such Feishu connection.
   */
  async app(): Promise<MessagingRow | undefined> {
    const record = await this.deps.connections().get(this.connectionId);
    if (record?.platform !== FEISHU_PLATFORM) return undefined;
    const identity = record.identity ?? {};
    return {
      id: record.id,
      enabled: record.enabled,
      name: record.name,
      appId: str(record.settings.appId),
      domain: str(record.settings.domain) || 'feishu',
      botOpenId: str(identity.userId) || null,
      botName: str(identity.name) || record.name,
      updatedAt: record.updatedAt,
    };
  }

  /** The gateway of the connection as saved now, made again when its settings or secret change. */
  async gatewayOf(app: MessagingRow): Promise<FeishuGateway> {
    const updatedAt =
      app.updatedAt instanceof Date ? app.updatedAt.getTime() : 0;
    const key = `${str(app.id)}:${updatedAt}`;
    if (this.gateway?.key === key) return this.gateway.value;
    const connection = await this.deps.connections().open(this.connectionId);
    const appSecret = connection?.secrets.appSecret;
    if (!appSecret)
      throw new FeishuApiError(NO_SECRET, 'The connection has no app secret.');
    const value = this.deps.gatewayFor({
      connectionId: this.connectionId,
      appId: str(app.appId),
      appSecret,
      domain: (str(app.domain) || 'feishu') as FeishuDomain,
      name: str(app.botName) || null,
    });
    this.gateway = { key, value };
    return value;
  }

  /** Opens the long connection the saved connection asks for, closing any other. */
  async connect(): Promise<void> {
    this.disconnect();
    if (!this.deps.options.longConnection) return;
    const app = await this.app();
    if (!app?.enabled) return;
    let gateway: FeishuGateway;
    try {
      gateway = await this.gatewayOf(app);
    } catch (error) {
      if (!(error instanceof FeishuApiError && error.code === NO_SECRET))
        this.connection = { state: 'error', error: 'SECRET_UNAVAILABLE' };
      return;
    }
    this.connection = { state: 'connecting', error: null };
    this.closeConnection = gateway.connect({
      onMessage: (event) => this.receive(event),
      onBotAdded: (chatId) => this.addChat(chatId),
      onBotRemoved: (chatId) => this.botRemoved(chatId),
      onDisbanded: (chatId) => this.disbanded(chatId),
      onChatUpdated: (chatId, name) => this.chatUpdated(chatId, name),
      onReady: () => {
        this.connection = { state: 'connected', error: null };
      },
      onError: (error) => {
        this.connection = {
          state: 'error',
          error: error.message.slice(0, 200),
        };
        this.logger.warn(
          { connectionId: this.connectionId, error: error.message },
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

  /** Removal and disbanding have the same local effect, even though the group may still exist in Feishu. */
  async botRemoved(chatId: string): Promise<void> {
    await this.disbanded(chatId);
  }

  /** A disbanded group is removed as by hand, so it leaves the list and its records stop replying into it. */
  async disbanded(chatId: string): Promise<void> {
    const app = await this.app();
    if (!app?.enabled) return;
    await this.removeChat(chatId);
  }

  /**
   * A group's settings changed: its new name is taken, read from Feishu where the event did not say it (the name was not
   * what changed, then, or the event left it out).
   */
  async chatUpdated(chatId: string, name: string | null): Promise<void> {
    const app = await this.app();
    if (!app?.enabled) return;
    if (name !== null) {
      await this.renameChat(chatId, name);
      return;
    }
    await this.chatInfo(app, chatId, true).catch(() => undefined);
  }

  /** The group's name as Feishu says it, read at most every ten minutes; as a record of it is opened, say. */
  override async refreshChat(chatId: string): Promise<void> {
    const app = await this.app();
    if (!app?.enabled || (await this.isOffline(chatId))) return;
    await this.chatInfo(app, chatId);
  }

  /**
   * What Feishu says of a group now, read at most every ten minutes unless `fresh`: whether it is a topic group, and its
   * name, which the group takes when it changed, so a renamed group reads as renamed within minutes of anyone writing.
   */
  private async chatInfo(
    app: MessagingRow,
    chatId: string,
    fresh = false,
  ): Promise<{ topic: boolean }> {
    const cached = this.topics.get(chatId);
    if (!fresh && cached && Date.now() - cached.at < NAMES_FOR_MS)
      return cached;
    const chat = await (await this.gatewayOf(app)).chat(chatId);
    this.topics.set(chatId, { at: Date.now(), topic: chat.topic });
    await this.renameChat(chatId, chat.name);
    return { topic: chat.topic };
  }

  /**
   * What the connection hands over. Answers fast and stores only what could concern the business: a mention of the bot,
   * a message in a bound thread, or a customer's new topic in a topic group the bot knows. Anything else said in the
   * group is dropped here, unread and unstored.
   */
  async receive(event: FeishuMessageEvent): Promise<void> {
    if (event.senderType !== 'user' || event.chatType !== 'group') return;
    const app = await this.app();
    if (!app?.enabled) return;
    const botOpenId = str(app.botOpenId);
    const mentionsBot = event.mentions.some(
      (mention) => mention.openId === botOpenId,
    );
    const inThread =
      event.rootId !== null && (await this.isBoundThread(event.rootId));
    const fromOwnTenant =
      Boolean(event.tenantKey) && event.senderTenantKey === event.tenantKey;
    if (
      !mentionsBot &&
      !inThread &&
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
   * Whether a new topic is stored without a mention: in a topic group a new topic is how a customer asks, so there it
   * is, in any group the bot knows. The organization's own people's topics in an external group are not a customer
   * asking.
   */
  private async opensTopic(
    app: MessagingRow,
    chatId: string,
    fromOwnTenant: boolean,
  ): Promise<boolean> {
    const group = await this.root()
      .query.selectFrom('messagingChats')
      .select('external')
      .where('platform', '=', this.platform)
      .where('connectionId', '=', this.connectionId)
      .where('chatId', '=', chatId)
      .executeTakeFirst();
    if (!group || (group.external && fromOwnTenant)) return false;
    try {
      return (await this.chatInfo(app, chatId)).topic;
    } catch {
      // Not known now: a mention still counts, and the next message asks again.
      return false;
    }
  }

  /**
   * Sends a reply as one rich text: its words, and its images, each a paragraph of its own, where it was written into the
   * words or after them; then each of its other files, and any image too large for rich text, as a message of its own
   * under its own `uuid`. A file Feishu refuses (the app lacks `im:resource`, say) is not tried again: the thread is told
   * how many did not come, in the business's words. Not reaching Feishu throws, so the whole reply is tried again; what
   * was sent within the hour is not sent twice.
   */
  protected async send(
    app: MessagingRow,
    target: MessagingSendTarget,
  ): Promise<string> {
    const gateway = await this.gatewayOf(app);
    const business = this.deps.business();
    const { files: contents, missing } = (await business.outboundFiles?.(
      target.payload,
    )) ?? { files: [], missing: 0 };
    let refused = missing;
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
      const note = await business.filesNotSent?.({
        connectionId: this.connectionId,
        text: target.text,
        count: refused,
      });
      if (note)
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

  protected async chatDetails(
    app: MessagingRow,
    chatId: string,
  ): Promise<MessagingChatDetails> {
    return (await this.gatewayOf(app)).chat(chatId);
  }

  /** Feishu says names by group, and external members may not be among them. */
  protected async senderName(
    app: MessagingRow,
    chatId: string,
    senderId: string,
  ): Promise<string | null> {
    const cached = this.names.get(chatId);
    if (cached && Date.now() - cached.at < NAMES_FOR_MS)
      return cached.names.get(senderId) ?? null;
    try {
      const names = await (await this.gatewayOf(app)).memberNames(chatId);
      this.names.set(chatId, { at: Date.now(), names });
      return names.get(senderId) ?? null;
    } catch {
      this.names.set(chatId, { at: Date.now(), names: new Map() });
      return null;
    }
  }

  /**
   * What a message says, its files downloaded first. One that could not be kept is left out of the words and listed with
   * why (`refusedOf`): any the business's file policy refuses by count, size or type, and any Feishu does not hand over
   * (an external group's, or without the `im:message:readonly` scope). Those stay in the group; the message goes on
   * without them.
   */
  protected async read(
    app: MessagingRow,
    message: MessagingRow,
    locale: string,
  ): Promise<string> {
    const business = this.deps.business();
    const stored = parseJson<unknown>(message.mentions);
    const messageType = str(message.messageType);
    const content = str(message.content);
    const refs = messageFiles(messageType, content);
    const missed = new Set<string>();
    const refused: MessagingRefusedFile[] = [];
    const refuse = (key: string, name: string, reason: string): void => {
      missed.add(key);
      refused.push({ name, reason });
    };
    if (refs.length) {
      const policy = business.filePolicy?.() ?? FEISHU_DEFAULT_FILE_POLICY;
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
          const { bytes, mimeType } = await (
            await this.gatewayOf(app)
          ).resource({
            messageId: str(message.messageId),
            key: ref.key,
            type: ref.type,
            maxBytes: policy.maxBytes,
          });
          const filename =
            ref.name ??
            `${ref.kind}-${str(message.messageId).slice(-8)}-${index + 1}.${MIME_EXTENSIONS[mimeType] ?? KIND_EXTENSIONS[ref.kind]}`;
          const ext = /\.([^.]+)$/u.exec(filename)?.[1]?.toLowerCase() ?? '';
          if (bytes.length > policy.maxBytes) {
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
                ? (EXTENSION_TYPES[ext] ?? mimeType)
                : mimeType,
          });
          kept.push(file);
          keys.set(file, ref.key);
        } catch (error) {
          if (
            error instanceof FeishuApiError &&
            error.code === 'FILE_TOO_LARGE'
          ) {
            refuse(
              ref.key,
              ref.name ?? `${named}.${KIND_EXTENSIONS[ref.kind]}`,
              'FILE_TOO_LARGE',
            );
            continue;
          }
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
    const notes = business.notes?.(locale) ?? (await this.deps.notes(locale));
    return messageWords({
      messageType,
      content,
      mentions: (Array.isArray(stored) ? stored : []) as FeishuMention[],
      botOpenId: str(app.botOpenId) || null,
      notes: {
        attachment: notes.attachment,
        nonText: (type) => notes.nonText(type),
        fileMarker: (key) => business.fileMarker?.(key) ?? '',
      },
      missed,
    });
  }

  protected override fetchFiles(
    _app: MessagingRow,
    message: MessagingRow,
  ): Promise<readonly File[]> {
    return Promise.resolve(this.downloaded.get(message) ?? []);
  }

  protected override fileKeys(
    message: MessagingRow,
  ): ReadonlyMap<File, string> {
    return this.keys.get(message) ?? new Map();
  }

  protected override refusedOf(
    message: MessagingRow,
  ): readonly MessagingRefusedFile[] {
    return this.notDownloaded.get(message) ?? [];
  }

  /** A topic closed in Feishu takes no reply however often it is tried. */
  protected override isPermanent(error: unknown): boolean {
    return (
      error instanceof FeishuApiError && error.code === FEISHU_TOPIC_CLOSED
    );
  }

  protected errorCode(error: unknown): string {
    if (!(error instanceof FeishuApiError)) return 'SEND_FAILED';
    return error.code === FEISHU_TOPIC_CLOSED
      ? (this.deps.business().topicClosedCode ?? FEISHU_TOPIC_CLOSED)
      : error.code;
  }
}
