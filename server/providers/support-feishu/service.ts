import type { ServerFileRepositoryManager } from '@nocobase/app-plugin-file/server';
import type { SecretsService } from '@nocobase/app-server/secrets';
import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';
import type { LifecycleRuntime } from '@nocobase/lifecycle';

import {
  FILES_COLLECTION,
  fileContents,
  PREVIEWABLE,
  servedMimeType,
} from '../../support/files.js';
import { imReply, scriptLanguage } from '../../support/im-auto-replies.js';
import { readSetting } from '../../support/settings.js';
import { parseJson } from '../../support/ticket-rows.js';
import { type RefusedImFile, storeImFiles } from '../support-im/files.js';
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
  FEISHU_UNREACHABLE,
  FeishuApiError,
  FeishuGateway,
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
    const cached = this.topics.get(chatId);
    if (cached && Date.now() - cached.at < NAMES_FOR_MS) return cached.topic;
    let topic: boolean;
    try {
      topic = (await this.gatewayOf(app).chat(chatId)).topic;
    } catch {
      // Not known now: a mention still opens a ticket, and the next message asks again.
      return false;
    }
    this.topics.set(chatId, { at: Date.now(), topic });
    return topic;
  }

  /**
   * Sends a reply's words, then each of its files, into the thread, each its own message under its own `uuid`. A file
   * Feishu refuses (the app lacks `im:resource`, say) is not tried again: the thread is told how many did not come.
   * Not reaching Feishu throws, so the whole reply is tried again; what was sent within the hour is not sent twice.
   */
  protected async send(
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
    const sent: string[] = [];
    // Headed by who wrote it, as "Name:", when the outbox signed it: the bot posts it, the customer sees a person
    // answered. The colon is the reply's: full width in Chinese and Japanese.
    const colon = /^(zh|ja)/u.test(scriptLanguage(target.text) ?? '')
      ? '：'
      : ':';
    const signedBy = (target.payload as { signedBy?: unknown } | null)
      ?.signedBy;
    if (target.text.trim())
      sent.push(
        await gateway.reply({
          ...target,
          title:
            typeof signedBy === 'string' ? `${signedBy}${colon}` : undefined,
        }),
      );
    const fileIds = (target.payload as { fileIds?: unknown } | null)?.fileIds;
    const ids = Array.isArray(fileIds) ? fileIds.map(str).filter(Boolean) : [];
    if (!ids.length) return sent[0] ?? '';
    const rows = await this.root()
      .query.selectFrom(FILES_COLLECTION)
      .selectAll()
      .where('id', 'in', ids)
      .execute();
    const ordered = (rows as Row[]).sort(
      (a, b) => ids.indexOf(str(a.id)) - ids.indexOf(str(b.id)),
    );
    let refused = ids.length - ordered.length;
    for (const [index, file] of (await fileContents(ordered)).entries()) {
      try {
        sent.push(
          await gateway.replyFile({
            messageId: target.messageId,
            file,
            uuid: `${target.uuid}:${index + 1}`,
          }),
        );
      } catch (error) {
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
          kept.push(
            new File([new Uint8Array(bytes)], filename, {
              type:
                mimeType === 'application/octet-stream'
                  ? servedMimeType(ext)
                  : mimeType,
            }),
          );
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

  protected override refusedOf(message: Row): readonly RefusedImFile[] {
    return this.notDownloaded.get(message) ?? [];
  }

  protected override storeFiles(
    connection: DatabaseConnection,
    app: Row,
    files: readonly File[],
    owner: { readonly type: 'ticket' | 'ticketEntry'; readonly id: string },
  ): Promise<RefusedImFile[]> {
    return storeImFiles(this.files, connection, app, files, owner);
  }

  protected errorCode(error: unknown): string {
    return error instanceof FeishuApiError ? error.code : 'SEND_FAILED';
  }
}
