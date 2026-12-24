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
import { randomUUID } from 'node:crypto';

import { splitMessage, wechatText } from './content.js';
import { decrypt, signature, signatureMatches, xmlField } from './crypto.js';
import {
  WechatApiError,
  type WechatAccount,
  type WechatGateway,
  type WechatMessage,
} from './gateway.js';
import type { WechatBusiness, WechatGatewayInput } from './tokens.js';

// One WeCom connection as a messaging channel: WeChat customer service over WeCom's API. A customer of an account stands as
// the chat (`openKfId:externalUserId`); nothing WeChat says about them matches a contact, so the business binds each. WeCom's
// callback carries no message, only that there is something to fetch, and messages are read by a cursor kept per account
// (`wechatCursors`). A reply can reach the customer within 48 hours of their last message, five messages at most, until they
// write again.

export const WECHAT_PLATFORM: string = 'wechat';
export const WECHAT_CURSORS = 'wechatCursors';
export const WINDOW_CLOSED = 'WINDOW_CLOSED';
export const TOO_MANY_MESSAGES = 'TOO_MANY_MESSAGES';
const WINDOW_MS = 48 * 60 * 60_000;
const MOST_MESSAGES = 5;
const CUSTOMER = 3;
const SYSTEM = 4;
/** More than WeCom keeps in three days, for a cursor that stops advancing. */
const MOST_PAGES = 50;
const MEDIA_TYPES: readonly string[] = ['image', 'voice', 'video', 'file'];
const MIME_EXTENSIONS: Readonly<Record<string, string>> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'audio/amr': 'amr',
  'video/mp4': 'mp4',
  'application/pdf': 'pdf',
};
/** A connection without its secret: nothing to sign in with. */
const NO_SECRET = 'NO_SECRET';

export interface WechatChannelDeps {
  readonly database: DatabaseManager;
  readonly connections: () => ConnectionsService;
  readonly logger: MessagingLogger;
  readonly business: () => WechatBusiness;
  readonly gatewayFor: (input: WechatGatewayInput) => WechatGateway;
  /** What stands for a message with neither words nor a file, in a locale. */
  readonly nonTextNote: (locale: string, type: string) => Promise<string>;
}

interface StoredContent {
  readonly type: string;
  readonly text?: string;
  readonly mediaId?: string;
}

interface WechatProgress {
  readonly original: string;
  planned: string[];
  refused: string[];
  done: string[];
  textDone: number;
  times: string[];
  lastId: string;
  omitted: number;
  reserve: number;
}

/** What a callback's query says about its signature. */
export interface WechatSignedQuery {
  readonly signature?: string;
  readonly timestamp?: string;
  readonly nonce?: string;
}

const str = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : typeof value === 'number' || typeof value === 'boolean'
      ? String(value)
      : '';

const toDate = (value: unknown): Date | null => {
  if (value instanceof Date) return value;
  if (typeof value === 'string' || typeof value === 'number') {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  return null;
};

const parseJson = <T>(value: unknown): T | null => {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string') return value as T;
  try {
    return JSON.parse(value) as T;
  } catch {
    return null;
  }
};

const chatOf = (openKfId: string, externalUserId: string) =>
  `${openKfId}:${externalUserId}`;

export class WechatChannel extends MessagingChannel {
  readonly platform: string = WECHAT_PLATFORM;
  // The customer is the conversation: their records go under whatever the chat is bound to.
  override readonly byPerson: boolean = false;
  private gateway: { key: string; value: WechatGateway } | null = null;
  private readonly syncing = new Map<
    string,
    { run: Promise<void>; again: string | undefined | false }
  >();
  /** The file a message brought that WeCom does not hand over, until the message's change records it. */
  private readonly notDownloaded = new WeakMap<
    MessagingRow,
    readonly MessagingRefusedFile[]
  >();

  constructor(
    readonly connectionId: string,
    private readonly deps: WechatChannelDeps,
  ) {
    super(deps.database, deps.logger);
  }

  protected defaultLocale(app: MessagingRow): string {
    return str(app.locale) || 'en-US';
  }

  /**
   * The connection as the engine reads it: whether it is enabled, the enterprise, when it was made (messages from before
   * are not read), and the locale the business keeps new chats with. Undefined when there is no such WeCom connection.
   */
  async app(): Promise<MessagingRow | undefined> {
    const record = await this.deps.connections().get(this.connectionId);
    if (record?.platform !== WECHAT_PLATFORM) return undefined;
    return {
      id: record.id,
      enabled: record.enabled,
      name: record.name,
      corpId: str(record.settings.corpId),
      locale:
        (await this.deps.business().chatLocale?.(this.connectionId)) ?? 'en-US',
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
  }

  /** The gateway of the connection as saved now, made again when its settings or secret change. */
  async gatewayOf(app: MessagingRow): Promise<WechatGateway> {
    const updatedAt = toDate(app.updatedAt)?.getTime() ?? 0;
    const key = `${str(app.id)}:${updatedAt}`;
    if (this.gateway?.key === key) return this.gateway.value;
    const connection = await this.deps.connections().open(this.connectionId);
    const appSecret = connection?.secrets.appSecret;
    if (!appSecret)
      throw new WechatApiError(NO_SECRET, 'The connection has no secret.');
    const value = this.deps.gatewayFor({
      connectionId: this.connectionId,
      corpId: str(app.corpId),
      appSecret,
    });
    this.gateway = { key, value };
    return value;
  }

  /** The customer service accounts the connection's app manages. */
  async accounts(): Promise<WechatAccount[]> {
    const app = await this.app();
    if (!app) return [];
    return (await this.gatewayOf(app)).accounts();
  }

  /** Fetches what an account has received. A call during a run asks for another after it, with its newer token. */
  sync(openKfId: string, token?: string): Promise<void> {
    const running = this.syncing.get(openKfId);
    if (running) {
      running.again = token;
      return running.run;
    }
    const state = {
      run: Promise.resolve(),
      again: false as string | undefined | false,
    };
    state.run = (async () => {
      let next: string | undefined | false = token;
      try {
        while (next !== false) {
          state.again = false;
          await this.fetchAll(openKfId, next);
          next = state.again;
        }
      } finally {
        this.syncing.delete(openKfId);
      }
    })();
    this.syncing.set(openKfId, state);
    return state.run;
  }

  /** For what a lost callback left behind, since WeCom says not to rely on them. */
  async syncAll(): Promise<void> {
    const app = await this.app();
    if (!app?.enabled) return;
    for (const { openKfId } of await (await this.gatewayOf(app)).accounts())
      await this.sync(openKfId);
  }

  /**
   * A callback's event, decrypted: an account has something to fetch. Answers without fetching for a disabled connection
   * or another kind of event.
   */
  async callback(event: string): Promise<void> {
    const app = await this.app();
    const openKfId = xmlField(event, 'OpenKfId');
    if (
      !app?.enabled ||
      !openKfId ||
      xmlField(event, 'Event') !== 'kf_msg_or_event'
    )
      return;
    await this.sync(openKfId, xmlField(event, 'Token') ?? undefined);
  }

  private async fetchAll(openKfId: string, token?: string): Promise<void> {
    const app = await this.app();
    if (!app?.enabled) return;
    const gateway = await this.gatewayOf(app);
    const connectedAt = toDate(app.createdAt)?.getTime() ?? 0;
    let cursor = (
      await this.root()
        .query.selectFrom(WECHAT_CURSORS)
        .select('cursor')
        .where('connectionId', '=', this.connectionId)
        .where('openKfId', '=', openKfId)
        .executeTakeFirst()
    )?.cursor as string | undefined;
    for (let page = 0; page < MOST_PAGES; page++) {
      const { messages, nextCursor, hasMore } = await gateway.sync({
        openKfId,
        cursor,
        token,
      });
      for (const message of messages)
        await this.handleMessage(message, connectedAt);
      if (nextCursor && nextCursor !== cursor) {
        await this.keepCursor(openKfId, nextCursor);
        cursor = nextCursor;
      }
      if (!hasMore) return;
    }
  }

  private async keepCursor(openKfId: string, cursor: string): Promise<void> {
    const now = new Date();
    const updated = await this.root()
      .query.updateTable(WECHAT_CURSORS)
      .set({ cursor, updatedAt: now })
      .where('connectionId', '=', this.connectionId)
      .where('openKfId', '=', openKfId)
      .execute();
    if (updated.updatedCount) return;
    await this.root()
      .query.insertInto(WECHAT_CURSORS)
      .values({
        id: randomUUID(),
        connectionId: this.connectionId,
        openKfId,
        cursor,
        updatedAt: now,
      })
      .execute();
  }

  /**
   * One item of what an account received. What a receptionist writes in the WeCom client is not read, and neither is what
   * came before this connection, which the first fetch would otherwise bring in from the last three days.
   */
  private async handleMessage(
    message: WechatMessage,
    connectedAt: number,
  ): Promise<void> {
    if (message.origin === SYSTEM) {
      const { event } = message;
      if (event?.event_type === 'msg_send_fail' && event.fail_msgid)
        await this.deliveryFailed(
          event.fail_msgid,
          `wechat_fail_${event.fail_type ?? 0}`,
        );
      return;
    }
    if (
      message.origin !== CUSTOMER ||
      !message.open_kfid ||
      !message.external_userid ||
      (message.send_time ?? 0) * 1000 < connectedAt
    )
      return;
    const chatId = chatOf(message.open_kfid, message.external_userid);
    const type = message.msgtype ?? 'unknown';
    const media = MEDIA_TYPES.includes(type)
      ? message[type as 'image']
      : undefined;
    const content: StoredContent = {
      type,
      text: message.text?.content,
      mediaId: media?.media_id,
    };
    await this.store({
      messageId: message.msgid,
      chatId,
      rootMessageId: message.msgid,
      senderId: message.external_userid,
      fromOwnTenant: false,
      mentionsBot: false,
      messageType: type,
      content: JSON.stringify(content),
      mentions: null,
    });
  }

  private contentOf(message: MessagingRow): StoredContent {
    return JSON.parse(str(message.content)) as StoredContent;
  }

  /**
   * There are no threads: the business says which record a message continues (`WechatBusiness.rootOf`); without it, the
   * chat's latest thread.
   */
  protected override async rootOf(
    _app: MessagingRow,
    message: MessagingRow,
  ): Promise<string> {
    const decided = await this.deps.business().rootOf?.({
      connectionId: this.connectionId,
      chatId: str(message.chatId),
      messageId: str(message.messageId),
    });
    if (decided) return decided;
    const thread = await this.root()
      .query.selectFrom('messagingThreads')
      .select('rootMessageId')
      .where('platform', '=', this.platform)
      .where('connectionId', '=', this.connectionId)
      .where('chatId', '=', str(message.chatId))
      .orderBy('createdAt', 'desc')
      .limit(1)
      .executeTakeFirst();
    return thread ? str(thread.rootMessageId) : str(message.messageId);
  }

  /** The customer is the sender, named by the chat. */
  protected senderName(): Promise<string | null> {
    return Promise.resolve(null);
  }

  /** Nothing WeChat says about a customer matches a contact, so a person always says who this is. */
  protected async chatDetails(
    app: MessagingRow,
    chatId: string,
  ): Promise<MessagingChatDetails> {
    const externalUserId = chatId.slice(chatId.indexOf(':') + 1);
    const name = await (
      await this.gatewayOf(app)
    )
      .customerName(externalUserId)
      .catch(() => null);
    return { name: name ?? externalUserId, external: false };
  }

  protected async read(
    _app: MessagingRow,
    message: MessagingRow,
    locale: string,
  ): Promise<string> {
    const { type, text, mediaId } = this.contentOf(message);
    const words = (text ?? '').trim();
    if (words) return words;
    // A file alone is kept with the message, so no words stand in for it.
    return mediaId ? '' : this.deps.nonTextNote(locale, type);
  }

  /** The customer's last message, from which the window and the count run. */
  private async lastInbound(chatId: string): Promise<Date | null> {
    const row = await this.root()
      .query.selectFrom('messagingInbound')
      .select('createdAt')
      .where('platform', '=', this.platform)
      .where('connectionId', '=', this.connectionId)
      .where('chatId', '=', chatId)
      .orderBy('createdAt', 'desc')
      .limit(1)
      .executeTakeFirst();
    return toDate(row?.createdAt);
  }

  /** How many more messages can reach the customer before they write again. A long reply takes several. */
  async messagesLeft(chatId: string): Promise<number> {
    const since = await this.lastInbound(chatId);
    if (!since) return 0;
    const sent = await this.root()
      .query.selectFrom('messagingOutbound')
      .select(['content', 'payload'])
      .where('platform', '=', this.platform)
      .where('connectionId', '=', this.connectionId)
      .where('chatId', '=', chatId)
      .where('sentAt', '>=', since)
      .limit(MOST_MESSAGES + 1)
      .execute();
    const used = sent.reduce((total, { content, payload }) => {
      const progress = parseJson<{ wechatProgress?: WechatProgress }>(
        payload,
      )?.wechatProgress;
      return (
        total +
        (progress
          ? progress.times.filter((at) => new Date(at) >= since).length
          : splitMessage(wechatText(str(content))).length)
      );
    }, 0);
    return Math.max(0, MOST_MESSAGES - used);
  }

  protected async send(
    app: MessagingRow,
    target: MessagingSendTarget,
  ): Promise<string> {
    const since = await this.lastInbound(target.chatId);
    if (!since || Date.now() - since.getTime() > WINDOW_MS)
      throw new WechatApiError(
        WINDOW_CLOSED,
        'Past the 48 hours since their last message.',
      );
    const payload = (target.payload ?? {}) as {
      wechatProgress?: WechatProgress;
    };
    const business = this.deps.business();
    const given = (payload as { fileIds?: unknown }).fileIds;
    const gateway = await this.gatewayOf(app);
    const separator = target.chatId.indexOf(':');
    const openKfId = target.chatId.slice(0, separator);
    const to = target.chatId.slice(separator + 1);
    // Text-only messages keep the simple path; only messages with files need progress kept across attempts.
    if (!payload.wechatProgress && (!Array.isArray(given) || !given.length)) {
      const pieces = splitMessage(wechatText(target.text));
      if (pieces.length > (await this.messagesLeft(target.chatId)))
        throw new WechatApiError(
          TOO_MANY_MESSAGES,
          'WeChat takes five messages until the customer writes again.',
        );
      let sent = '';
      for (const text of pieces)
        sent = await gateway.send({ openKfId, to, text });
      return sent;
    }
    const { files, missing } = (await business.outboundFiles?.(
      target.payload,
    )) ?? { files: [], missing: 0 };
    const note = async (count: number) =>
      (await business.filesNotSent?.({
        connectionId: this.connectionId,
        text: target.text,
        count,
      })) ?? '';
    let progress = payload.wechatProgress;
    if (!progress) {
      const original = wechatText(target.text);
      let reserve = splitMessage(
        [
          original,
          files.length + missing ? await note(files.length + missing) : '',
        ]
          .filter(Boolean)
          .join('\n\n'),
      ).length;
      const left = await this.messagesLeft(target.chatId);
      if (!original && !missing && files.length <= left) reserve = 0;
      if (reserve > left)
        throw new WechatApiError(
          TOO_MANY_MESSAGES,
          'WeChat takes five messages until the customer writes again.',
        );
      const planned = files
        .slice(0, Math.max(0, left - reserve))
        .map(({ id }) => id);
      progress = {
        original,
        planned,
        refused: [],
        done: [],
        textDone: 0,
        times: [],
        lastId: '',
        omitted: missing + files.length - planned.length,
        reserve,
      };
    }
    const state = progress;
    const save = async (content?: string) => {
      await this.root()
        .query.updateTable('messagingOutbound')
        .set({
          payload: { ...payload, wechatProgress: state },
          ...(state.times.length
            ? { sentAt: new Date(state.times.at(-1)!) }
            : {}),
          ...(content !== undefined ? { content } : {}),
        })
        .where('id', '=', target.uuid)
        .execute();
    };
    await save();
    // The whole body is reserved first. Files go before it, so files refused at once are said in it without another message.
    for (const id of state.planned) {
      if (state.done.includes(id) || state.refused.includes(id)) continue;
      if ((await this.messagesLeft(target.chatId)) <= state.reserve) {
        state.refused.push(id);
        await save();
        continue;
      }
      const file = files.find((file) => file.id === id);
      if (!file) {
        state.refused.push(id);
        await save();
        continue;
      }
      try {
        const type =
          ['image/jpeg', 'image/png'].includes(file.mimeType) &&
          file.bytes.length <= 10 * 1024 * 1024
            ? 'image'
            : file.mimeType === 'video/mp4' &&
                file.bytes.length <= 10 * 1024 * 1024
              ? 'video'
              : 'file';
        const mediaId = await gateway.upload(type, file);
        state.lastId = await gateway.sendMedia({ openKfId, to, type, mediaId });
        state.done.push(id);
        state.times.push(new Date().toISOString());
      } catch (error) {
        if (!(error instanceof WechatApiError) || error.transient) throw error;
        state.refused.push(id);
      }
      await save();
    }
    const refused = state.omitted + state.refused.length;
    const body = [state.original, refused ? await note(refused) : '']
      .filter(Boolean)
      .join('\n\n');
    const pieces = body ? splitMessage(body) : [];
    if (
      pieces.length - state.textDone >
      (await this.messagesLeft(target.chatId))
    )
      throw new WechatApiError(
        TOO_MANY_MESSAGES,
        'WeChat takes five messages until the customer writes again.',
      );
    for (let index = state.textDone; index < pieces.length; index++) {
      state.lastId = await gateway.send({ openKfId, to, text: pieces[index] });
      state.textDone = index + 1;
      state.times.push(new Date().toISOString());
      await save(body);
    }
    return state.lastId;
  }

  protected errorCode(error: unknown): string {
    return error instanceof WechatApiError ? error.code : 'SEND_FAILED';
  }

  protected override isPermanent(error: unknown): boolean {
    return error instanceof WechatApiError && !error.transient;
  }

  /**
   * A file WeCom no longer has is recorded as not fetched, so a message that is only a file still reaches the ticket;
   * a passing failure is tried again with the message.
   */
  protected override async fetchFiles(
    app: MessagingRow,
    message: MessagingRow,
  ): Promise<readonly File[]> {
    const { mediaId, type } = this.contentOf(message);
    this.notDownloaded.delete(message);
    if (!mediaId) return [];
    let found: Awaited<ReturnType<WechatGateway['media']>>;
    try {
      found = await (await this.gatewayOf(app)).media(mediaId);
    } catch (error) {
      if (error instanceof WechatApiError && !error.transient) {
        this.logger.warn(
          { code: error.code },
          'A WeChat file could not be kept.',
        );
        this.notDownloaded.set(message, [
          {
            name: `${type}-${str(message.messageId).slice(-8)}`,
            reason: 'FILE_NOT_FETCHED',
          },
        ]);
        return [];
      }
      throw error;
    }
    const filename =
      found.filename ??
      `${type}-${str(message.messageId).slice(-8)}.${MIME_EXTENSIONS[found.mimeType] ?? 'bin'}`;
    return [
      new File([Buffer.from(found.data)], filename, { type: found.mimeType }),
    ];
  }

  protected override refusedOf(
    message: MessagingRow,
  ): readonly MessagingRefusedFile[] {
    return this.notDownloaded.get(message) ?? [];
  }
}

interface CallbackSecrets {
  readonly callbackToken: string;
  readonly encodingAesKey: string;
  readonly corpId: string;
}

const MAX_CLOCK_SKEW_SECONDS = 300;

const nonBlank = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0;

function openSignedMessage(
  encrypted: string | null | undefined,
  query: WechatSignedQuery,
  { callbackToken, encodingAesKey, corpId }: CallbackSecrets,
): string | null {
  const { timestamp, nonce } = query;
  if (
    !nonBlank(callbackToken) ||
    !nonBlank(encodingAesKey) ||
    !nonBlank(corpId) ||
    !nonBlank(query.signature) ||
    !nonBlank(nonce) ||
    !nonBlank(encrypted) ||
    typeof timestamp !== 'string' ||
    !/^\d+$/.test(timestamp)
  )
    return null;

  const now = Math.floor(Date.now() / 1000);
  if (Math.abs(now - Number(timestamp)) > MAX_CLOCK_SKEW_SECONDS) return null;

  const expected = signature(callbackToken, timestamp, nonce, encrypted);
  if (!signatureMatches(expected, query.signature)) return null;
  try {
    return decrypt(encodingAesKey, encrypted, corpId);
  } catch {
    return null;
  }
}

/** The decrypted event, or null if the callback cannot be verified. */
export function openCallback(
  body: string,
  query: WechatSignedQuery,
  secrets: CallbackSecrets,
): string | null {
  return openSignedMessage(xmlField(body, 'Encrypt'), query, secrets);
}

/** The decrypted `echostr` for WeCom's address check. */
export function verifyAddress(
  query: WechatSignedQuery & { readonly echostr?: string },
  secrets: CallbackSecrets,
): string | null {
  return openSignedMessage(query.echostr, query, secrets);
}
