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
  ChannelError,
  type InboundMessage,
  type StatusUpdate,
  type WhatsAppChannel,
} from './cloud-api.js';
import { phoneDigits, whatsappText } from './content.js';
import { sendTemplateMessage } from './templates.js';
import type { WhatsappBusiness, WhatsappCredentials } from './tokens.js';

// One WhatsApp number (a connection) as a messaging channel. One customer's number stands as the chat; there are no
// groups and no threads, so which ticket a message continues is the business's to say (`threadRoot`). Sending is the
// Cloud API's, within 24 hours of the customer's last message, or a template at any time.

export const WHATSAPP_PLATFORM: string = 'whatsapp';
/** Meta's codes that say to try later, which it can answer with a 400: rate limits and a passing failure. */
const RETRYABLE_CODES = new Set([
  'meta_4',
  'meta_80007',
  'meta_130429',
  'meta_131000',
  'meta_131056',
]);
/** Past the 24-hour window: a file is not refused for itself, so the whole message is failed. */
const WINDOW_CLOSED = 'meta_131047';
const MIME_EXTENSIONS: Readonly<Record<string, string>> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'audio/ogg': 'ogg',
  'audio/mpeg': 'mp3',
  'video/mp4': 'mp4',
  'application/pdf': 'pdf',
};
/** WhatsApp shows an image inline up to this size; anything larger or of another type goes as a document. */
const IMAGE_BYTES = 5 * 1024 * 1024;
/** A connection without its secrets: nothing to send with. */
const NO_SECRETS = 'NO_SECRETS';

export interface WhatsappChannelDeps {
  readonly database: DatabaseManager;
  readonly connections: () => ConnectionsService;
  readonly logger: MessagingLogger;
  readonly graphBase: string;
  readonly business: () => WhatsappBusiness;
  readonly cloudApi: (
    credentials: WhatsappCredentials & { readonly connectionId: string },
  ) => WhatsAppChannel;
}

/** What is kept of a received message, read back only by this channel. */
interface StoredContent {
  readonly type: string;
  readonly text?: string;
  readonly caption?: string;
  readonly media?: InboundMessage['media'];
  readonly profileName?: string;
}

/** How far a reply with files got, kept on its outbound row so a retry does not send twice. */
interface SendProgress {
  textDone: boolean;
  done: string[];
  refused: string[];
  noteDone: boolean;
  lastId: string;
}

const PROGRESS = 'whatsappProgress';

const str = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : typeof value === 'number' || typeof value === 'boolean'
      ? String(value)
      : '';

export class WhatsappChannel extends MessagingChannel {
  readonly platform: string = WHATSAPP_PLATFORM;
  // The customer is the conversation: one person, not several told apart.
  override readonly byPerson: boolean = false;
  private api: { key: string; value: WhatsAppChannel } | null = null;
  /** The file a message brought that was not downloaded, and why, until the message's change records it. */
  private readonly notDownloaded = new WeakMap<
    MessagingRow,
    readonly MessagingRefusedFile[]
  >();

  constructor(
    readonly connectionId: string,
    private readonly deps: WhatsappChannelDeps,
  ) {
    super(deps.database, deps.logger);
  }

  protected defaultLocale(): string {
    return this.deps.business().chatLocale?.(this.connectionId) ?? 'en-US';
  }

  /**
   * The connection as the engine reads it: whether it is enabled, the number and business account, and the display
   * name as its last test found it. Undefined when there is no such WhatsApp connection.
   */
  async app(): Promise<MessagingRow | undefined> {
    const record = await this.deps.connections().get(this.connectionId);
    if (record?.platform !== WHATSAPP_PLATFORM) return undefined;
    const identity = record.identity ?? {};
    return {
      id: record.id,
      enabled: record.enabled,
      name: record.name,
      phoneNumberId: str(record.settings.phoneNumberId),
      wabaId: str(record.settings.wabaId) || null,
      displayName: str(identity.name) || null,
      displayPhone: str(identity.displayPhone) || null,
      updatedAt: record.updatedAt,
    };
  }

  /** The Cloud API client of the connection as saved now, made again when its settings or secrets change. */
  async cloudApiOf(app: MessagingRow): Promise<WhatsAppChannel> {
    const updatedAt =
      app.updatedAt instanceof Date ? app.updatedAt.getTime() : 0;
    const key = `${str(app.id)}:${updatedAt}`;
    if (this.api?.key === key) return this.api.value;
    const secrets = (await this.deps.connections().open(this.connectionId))
      ?.secrets;
    if (!secrets?.accessToken || !secrets.appSecret)
      throw new ChannelError(NO_SECRETS, false);
    const value = this.deps.cloudApi({
      accessToken: secrets.accessToken,
      appSecret: secrets.appSecret,
      connectionId: this.connectionId,
    });
    this.api = { key, value };
    return value;
  }

  private async accessToken(): Promise<string> {
    const token = (await this.deps.connections().open(this.connectionId))
      ?.secrets.accessToken;
    if (!token) throw new ChannelError(NO_SECRETS, false);
    return token;
  }

  /** A customer's message. Reactions and system notices say nothing to act on, and the team's own are not stored. */
  async receive(message: InboundMessage): Promise<void> {
    if (
      message.direction !== 'in' ||
      message.origin !== 'customer' ||
      message.type === 'reaction' ||
      message.type === 'system'
    )
      return;
    const chatId =
      message.waId ?? (message.userId ? `user:${message.userId}` : null);
    if (!chatId) return;
    const content: StoredContent = {
      type: message.type,
      text: message.text,
      caption: message.caption,
      media: message.media,
      profileName: message.profileName,
    };
    await this.store({
      messageId: message.waMessageId,
      chatId,
      rootMessageId: message.waMessageId,
      senderId: chatId,
      fromOwnTenant: false,
      mentionsBot: false,
      messageType: message.type,
      content: JSON.stringify(content),
      mentions: null,
    });
  }

  /** A status Meta sends for a message it took: a failure fails the outbound message it was, and tells the business. */
  async status(update: StatusUpdate): Promise<void> {
    if (update.status !== 'failed') return;
    await this.deliveryFailed(
      update.waMessageId,
      update.errorCode ? `meta_${update.errorCode}` : 'failed',
    );
  }

  private contentOf(message: MessagingRow): StoredContent {
    return JSON.parse(str(message.content)) as StoredContent;
  }

  protected override async rootOf(
    _app: MessagingRow,
    message: MessagingRow,
  ): Promise<string> {
    const business = this.deps.business();
    return business.threadRoot
      ? business.threadRoot({
          connectionId: this.connectionId,
          chatId: str(message.chatId),
          messageId: str(message.messageId),
        })
      : str(message.messageId);
  }

  /** A conversation is named by the customer's profile and number; what it is bound to is the business's to say. */
  protected async chatDetails(
    _app: MessagingRow,
    chatId: string,
    message: MessagingRow,
  ): Promise<MessagingChatDetails> {
    const { profileName } = this.contentOf(message);
    const waId = phoneDigits(chatId.startsWith('user:') ? '' : chatId);
    const name =
      [profileName, waId ? `+${waId}` : null].filter(Boolean).join(' ') ||
      chatId;
    const bound = await this.deps.business().chatSubject?.({
      connectionId: this.connectionId,
      chatId,
      waId,
      profileName: profileName ?? null,
    });
    return bound
      ? {
          name,
          external: false,
          subject: bound.subject,
          ...(bound.data ? { data: bound.data } : {}),
        }
      : { name, external: false };
  }

  /** The customer is the conversation, so there is nobody else to name. */
  protected senderName(): Promise<string | null> {
    return Promise.resolve(null);
  }

  protected async read(
    _app: MessagingRow,
    message: MessagingRow,
    locale: string,
  ): Promise<string> {
    const { type, text, caption, media } = this.contentOf(message);
    const words = (text ?? caption ?? '').trim();
    if (words) return words;
    // A file alone is kept with the message, so no words stand in for it.
    if (media) return '';
    return (
      (await this.deps.business().nonTextWords?.({ type, locale })) ??
      `[${type}]`
    );
  }

  protected override async fetchFiles(
    app: MessagingRow,
    message: MessagingRow,
  ): Promise<readonly File[]> {
    const { media, type } = this.contentOf(message);
    this.notDownloaded.delete(message);
    if (!media) return [];
    const nameOf = (mimeType: string) =>
      media.filename ??
      `${type}-${str(message.messageId).slice(-8)}.${MIME_EXTENSIONS[mimeType] ?? 'bin'}`;
    let downloaded;
    try {
      downloaded = await (await this.cloudApiOf(app)).media(media);
    } catch (error) {
      // A file past the limit stays too large however often it is fetched: it is refused, and the message goes in
      // with its words and the refusal. Any other failure, a network one included, is tried again with the message.
      if (error instanceof ChannelError && error.reason === 'size') {
        this.notDownloaded.set(message, [
          {
            name: nameOf((media.mimeType ?? '').split(';')[0].trim()),
            reason: 'FILE_TOO_LARGE',
          },
        ]);
        return [];
      }
      throw error;
    }
    const mimeType = downloaded.mimeType.split(';')[0].trim();
    return [
      new File([Buffer.from(downloaded.data)], nameOf(mimeType), {
        type: mimeType,
      }),
    ];
  }

  protected override refusedOf(
    message: MessagingRow,
  ): readonly MessagingRefusedFile[] {
    return this.notDownloaded.get(message) ?? [];
  }

  protected async send(
    app: MessagingRow,
    target: MessagingSendTarget,
  ): Promise<string> {
    const payload = (target.payload ?? {}) as Record<string, unknown>;
    const number = str(app.phoneNumberId);
    if (payload.template)
      return sendTemplateMessage(
        { base: this.deps.graphBase, accessToken: await this.accessToken() },
        {
          phoneNumberId: number,
          to: target.chatId,
          template: payload.template,
        },
      );
    const api = await this.cloudApiOf(app);
    const text = target.text.trim() ? whatsappText(target.text) : '';
    const ids = Array.isArray(payload.fileIds)
      ? [...new Set(payload.fileIds.map(str).filter(Boolean))]
      : [];
    if (!ids.length)
      return text
        ? (await api.send(number, { to: target.chatId, text })).waMessageId
        : '';
    // A reply with files is several messages: each step is kept on the outbound row once sent, so a retry goes on.
    const state = (payload[PROGRESS] as SendProgress | undefined) ?? {
      textDone: false,
      done: [],
      refused: [],
      noteDone: false,
      lastId: '',
    };
    const save = async () => {
      await this.root()
        .query.updateTable('messagingOutbound')
        .set({ payload: JSON.stringify({ ...payload, [PROGRESS]: state }) })
        .where('id', '=', target.uuid)
        .execute();
    };
    const remaining = ids.filter(
      (id) => !state.done.includes(id) && !state.refused.includes(id),
    );
    if (!state.textDone && text) {
      state.lastId = (
        await api.send(number, { to: target.chatId, text })
      ).waMessageId;
      state.textDone = true;
      await save();
    }
    const business = this.deps.business();
    const files =
      remaining.length && business.outboundFiles
        ? await business.outboundFiles({ fileIds: remaining })
        : [];
    for (const id of remaining) {
      const file = files.find((item) => item.id === id);
      if (!file) {
        state.refused.push(id);
        await save();
        continue;
      }
      try {
        state.lastId = (
          await api.send(number, {
            to: target.chatId,
            media: {
              kind:
                ['image/jpeg', 'image/png'].includes(file.mimeType) &&
                file.bytes.length <= IMAGE_BYTES
                  ? 'image'
                  : 'document',
              data: file.bytes,
              mimeType: file.mimeType,
              filename: file.filename,
            },
          })
        ).waMessageId;
        state.done.push(id);
      } catch (error) {
        if (
          !(error instanceof ChannelError) ||
          error.transient ||
          RETRYABLE_CODES.has(error.reason) ||
          error.reason === WINDOW_CLOSED
        )
          throw error;
        state.refused.push(id);
      }
      await save();
    }
    if (state.refused.length && !state.noteDone) {
      const notice = await business.filesNotSent?.({
        connectionId: this.connectionId,
        text: target.text,
        count: state.refused.length,
      });
      if (notice)
        state.lastId = (
          await api.send(number, { to: target.chatId, text: notice })
        ).waMessageId;
      state.noteDone = true;
      await save();
    }
    return state.lastId;
  }

  protected errorCode(error: unknown): string {
    return error instanceof ChannelError ? error.reason : 'SEND_FAILED';
  }

  protected override isPermanent(error: unknown): boolean {
    return (
      error instanceof ChannelError &&
      !error.transient &&
      !RETRYABLE_CODES.has(error.reason)
    );
  }
}
