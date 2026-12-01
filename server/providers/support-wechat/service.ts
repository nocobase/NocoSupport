import type { MessagingChatDetails } from '@nocobase/app-plugin-messaging/server';
import type { SecretsService } from '@nocobase/app-server/secrets';
import type { DatabaseManager } from '@nocobase/db';
import type { LifecycleRuntime } from '@nocobase/lifecycle';

import { imReply, scriptLanguage } from '../../support/im-auto-replies.js';
import { replyFiles } from '../support-im/files.js';
import { imCopy } from '../../support/im-outbox.js';
import { toDate, parseJson } from '../../support/ticket-rows.js';
import { PersonChannelService } from '../support-im/person-channel.js';
import { str, type ImLogger, type Row } from '../support-im/values.js';
import { splitMessage, wechatText } from './content.js';
import { decrypt, signature, signatureMatches, xmlField } from './crypto.js';
import {
  WECHAT_API_BASE,
  WechatApiError,
  WechatGateway,
  type WechatAccount,
  type WechatMessage,
} from './gateway.js';

// WeChat customer service as a channel, over WeCom's API. A customer of an account stands as the group; nothing WeChat says
// about them matches a contact, so each is bound by hand. WeCom's callback carries no message, only that there is something
// to fetch, and messages are read by a cursor kept per account. A reply can reach the customer within 48 hours of their last
// message, five messages at most, until they write again.

export const WECHAT_SECRET_PURPOSE = 'support.wechat';
export const WECHAT_APP_ID = 'default';
const WINDOW_MS = 48 * 60 * 60_000;
const MOST_MESSAGES = 5;
const CUSTOMER = 3;
const SYSTEM = 4;
const CALLBACK_MARK_EVERY_MS = 60_000;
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

export const WINDOW_CLOSED = 'WINDOW_CLOSED';
export const TOO_MANY_MESSAGES = 'TOO_MANY_MESSAGES';

export interface WechatOptions {
  /** Where the API is, in place of WeCom's own: for tests. */
  readonly apiBase?: string;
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

const chatOf = (openKfId: string, externalUserId: string) =>
  `${openKfId}:${externalUserId}`;

export class SupportWechatService extends PersonChannelService {
  readonly platform = 'wechat';
  readonly connectionId = WECHAT_APP_ID;
  private gateway: { key: string; value: WechatGateway } | null = null;
  private lastMarkedAt = 0;
  private readonly syncing = new Map<
    string,
    { run: Promise<void>; again: string | undefined | false }
  >();

  constructor(
    database: DatabaseManager,
    private readonly secrets: SecretsService,
    lifecycle: () => LifecycleRuntime,
    private readonly options: WechatOptions,
    logger: ImLogger,
  ) {
    super(database, lifecycle, logger);
  }

  get canSeal(): boolean {
    return this.secrets.ready;
  }

  private sealOptions() {
    return { purpose: WECHAT_SECRET_PURPOSE, aad: [WECHAT_APP_ID] };
  }

  seal(value: string): string {
    return this.secrets.seal(value, this.sealOptions());
  }

  open(sealed: string): string {
    return this.secrets.open(sealed, this.sealOptions());
  }

  gatewayFor(credentials: {
    readonly corpId: string;
    readonly appSecret: string;
  }): WechatGateway {
    return new WechatGateway(
      credentials,
      this.options.apiBase ?? WECHAT_API_BASE,
    );
  }

  gatewayOf(app: Row): WechatGateway {
    const key = `${str(app.corpId)}|${str(app.appSecret)}`;
    if (this.gateway?.key !== key)
      this.gateway = {
        key,
        value: this.gatewayFor({
          corpId: str(app.corpId),
          appSecret: this.open(str(app.appSecret)),
        }),
      };
    return this.gateway.value;
  }

  async app(): Promise<Row | undefined> {
    return this.root()
      .query.selectFrom('supportWechatApps')
      .selectAll()
      .where('id', '=', WECHAT_APP_ID)
      .executeTakeFirst();
  }

  /** WeCom's check of the address: the decrypted `echostr`, only when the signature is right. */
  async verifyCallback(query: {
    readonly signature?: string;
    readonly timestamp?: string;
    readonly nonce?: string;
    readonly echostr?: string;
  }): Promise<string | null> {
    const app = await this.app();
    if (!app || !query.echostr) return null;
    const expected = signature(
      this.open(str(app.callbackToken)),
      query.timestamp ?? '',
      query.nonce ?? '',
      query.echostr,
    );
    if (!signatureMatches(expected, query.signature)) return null;
    try {
      return decrypt(
        this.open(str(app.encodingAesKey)),
        query.echostr,
        str(app.corpId),
      );
    } catch {
      return null;
    }
  }

  /**
   * A callback from WeCom, kept only when its signature and encryption prove it, and answered at once, because WeCom gives up
   * after five seconds and sends it again. It says only that an account has something to fetch.
   */
  async accept(
    body: string,
    query: {
      readonly signature?: string;
      readonly timestamp?: string;
      readonly nonce?: string;
    },
  ): Promise<boolean> {
    const app = await this.app();
    if (!app) return false;
    const encrypted = xmlField(body, 'Encrypt');
    if (!encrypted) return false;
    const expected = signature(
      this.open(str(app.callbackToken)),
      query.timestamp ?? '',
      query.nonce ?? '',
      encrypted,
    );
    if (!signatureMatches(expected, query.signature)) return false;
    let event: string;
    try {
      event = decrypt(
        this.open(str(app.encodingAesKey)),
        encrypted,
        str(app.corpId),
      );
    } catch {
      return false;
    }
    await this.markCallback();
    const openKfId = xmlField(event, 'OpenKfId');
    if (
      app.enabled &&
      openKfId &&
      xmlField(event, 'Event') === 'kf_msg_or_event'
    )
      void this.sync(openKfId, xmlField(event, 'Token') ?? undefined).catch(
        (error: unknown) => {
          this.logger.warn(
            { openKfId, error: String(error) },
            'WeChat messages could not be fetched.',
          );
        },
      );
    return true;
  }

  /** So settings can say the address works. A busy account needs no write per message for that. */
  private async markCallback(): Promise<void> {
    const now = Date.now();
    if (now - this.lastMarkedAt < CALLBACK_MARK_EVERY_MS) return;
    this.lastMarkedAt = now;
    await this.root()
      .query.updateTable('supportWechatApps')
      .set({ lastCallbackAt: new Date(now) })
      .where('id', '=', WECHAT_APP_ID)
      .execute();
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

  private async fetchAll(openKfId: string, token?: string): Promise<void> {
    const app = await this.app();
    if (!app?.enabled) return;
    const gateway = this.gatewayOf(app);
    const connectedAt = toDate(app.createdAt)?.getTime() ?? 0;
    let cursor = (
      await this.root()
        .query.selectFrom('supportWechatCursors')
        .select('cursor')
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
      .query.updateTable('supportWechatCursors')
      .set({ cursor, updatedAt: now })
      .where('openKfId', '=', openKfId)
      .execute();
    if (updated.updatedCount) return;
    await this.root()
      .query.insertInto('supportWechatCursors')
      .values({ openKfId, cursor, updatedAt: now })
      .execute();
  }

  /** For what a lost callback left behind, since WeCom says not to rely on them. */
  async syncAll(): Promise<void> {
    const app = await this.app();
    if (!app?.enabled) return;
    for (const { openKfId } of await this.accounts(app))
      await this.sync(openKfId);
  }

  accounts(app: Row): Promise<WechatAccount[]> {
    return this.gatewayOf(app).accounts();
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

  private contentOf(message: Row): StoredContent {
    return JSON.parse(str(message.content)) as StoredContent;
  }

  /** Nothing WeChat says about a customer matches a contact, so a person always says who this is. */
  protected async chatDetails(
    app: Row,
    chatId: string,
  ): Promise<MessagingChatDetails> {
    const externalUserId = chatId.slice(chatId.indexOf(':') + 1);
    const name = await this.gatewayOf(app)
      .customerName(externalUserId)
      .catch(() => null);
    return { name: name ?? externalUserId, external: false };
  }

  protected read(_app: Row, message: Row, locale: unknown): Promise<string> {
    const { type, text, mediaId } = this.contentOf(message);
    const words = (text ?? '').trim();
    if (words) return Promise.resolve(words);
    // A file alone is kept with the message, so no words stand in for it.
    return Promise.resolve(mediaId ? '' : imCopy(locale, 'nonText', { type }));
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
    app: Row,
    target: { chatId: string; text: string; uuid: string; payload?: unknown },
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
    const given = (payload as { fileIds?: unknown }).fileIds;
    // Keep ordinary notices and text-only replies on their existing path; only attachment deliveries need progress receipts.
    if (!payload.wechatProgress && (!Array.isArray(given) || !given.length)) {
      const pieces = splitMessage(wechatText(target.text));
      if (pieces.length > (await this.messagesLeft(target.chatId)))
        throw new WechatApiError(
          TOO_MANY_MESSAGES,
          'WeChat takes five messages until the customer writes again.',
        );
      const separator = target.chatId.indexOf(':');
      let sent = '';
      for (const text of pieces)
        sent = await this.gatewayOf(app).send({
          openKfId: target.chatId.slice(0, separator),
          to: target.chatId.slice(separator + 1),
          text,
        });
      return sent;
    }
    const { files, missing } = await replyFiles(this.root(), payload);
    const note = (count: number) =>
      imReply(
        this.root(),
        this.platform,
        'filesNotSent',
        scriptLanguage(target.text),
        { count },
      );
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
          payload: JSON.stringify({ ...payload, wechatProgress: state }),
          ...(state.times.length
            ? { sentAt: new Date(state.times.at(-1)!) }
            : {}),
          ...(content !== undefined ? { content } : {}),
        })
        .where('id', '=', target.uuid)
        .execute();
    };
    await save();
    const separator = target.chatId.indexOf(':');
    const openKfId = target.chatId.slice(0, separator);
    const to = target.chatId.slice(separator + 1);
    const gateway = this.gatewayOf(app);
    // Reserve the entire body first. Media precedes the final body so synchronous refusals fit in that body without spending another message.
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

  /** A file WeCom no longer has says it existed in the words; anything else is tried again. */
  protected override async fetchFiles(
    app: Row,
    message: Row,
  ): Promise<readonly File[]> {
    const { mediaId, type } = this.contentOf(message);
    if (!mediaId) return [];
    let found: Awaited<ReturnType<WechatGateway['media']>>;
    try {
      found = await this.gatewayOf(app).media(mediaId);
    } catch (error) {
      if (error instanceof WechatApiError && !error.transient) {
        this.logger.warn(
          { code: error.code },
          'A WeChat file could not be kept.',
        );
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
}
