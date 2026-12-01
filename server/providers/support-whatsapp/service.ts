import { randomBytes } from 'node:crypto';

import type { MessagingChatDetails } from '@nocobase/app-plugin-messaging/server';
import type { SecretsService } from '@nocobase/app-server/secrets';
import type { DatabaseManager } from '@nocobase/db';
import type { LifecycleRuntime } from '@nocobase/lifecycle';

import { imReply, scriptLanguage } from '../../support/im-auto-replies.js';
import { replyFiles } from '../support-im/files.js';
import { replyProgress } from '../support-im/reply-progress.js';
import { imCopy } from '../../support/im-outbox.js';
import { parseJson } from '../../support/ticket-rows.js';
import { PersonChannelService } from '../support-im/person-channel.js';
import { str, type ImLogger, type Row } from '../support-im/values.js';
import {
  ChannelError,
  cloudApiChannel,
  GRAPH_BASE,
  webhookEvents,
  type InboundMessage,
  type WhatsAppChannel,
} from './channel.js';
import { phoneDigits, samePhone, whatsappText } from './content.js';
import {
  fetchTemplates,
  renderTemplate,
  sendTemplateMessage,
  templateMessage,
  templateObstacle,
  templateValue,
  templateVariables,
  type MetaTemplate,
  type TemplateComponent,
  type TemplateObstacle,
} from './templates.js';

// WhatsApp as a channel. One customer's number stands as the group, known by their phone when a contact has it and bound
// by hand when none or several do. Sending is the Cloud API's, within 24 hours of the customer's last message.

export const WHATSAPP_SECRET_PURPOSE = 'support.whatsapp';
export const WHATSAPP_APP_ID = 'default';
/** Meta's codes that say to try later, which it can answer with a 400: rate limits and a passing failure. */
const RETRYABLE_CODES = new Set([
  'meta_4',
  'meta_80007',
  'meta_130429',
  'meta_131000',
  'meta_131056',
]);
const MIME_EXTENSIONS: Readonly<Record<string, string>> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'audio/ogg': 'ogg',
  'audio/mpeg': 'mp3',
  'video/mp4': 'mp4',
  'application/pdf': 'pdf',
};

export interface WhatsappOptions {
  /** Where the Graph API is, in place of Meta's own: for tests. */
  readonly graphBase?: string;
}

interface StoredContent {
  readonly type: string;
  readonly text?: string;
  readonly caption?: string;
  readonly media?: InboundMessage['media'];
  readonly profileName?: string;
}

export class SupportWhatsappService extends PersonChannelService {
  readonly platform = 'whatsapp';
  readonly connectionId = WHATSAPP_APP_ID;
  private channel: { key: string; value: WhatsAppChannel } | null = null;

  constructor(
    database: DatabaseManager,
    private readonly secrets: SecretsService,
    lifecycle: () => LifecycleRuntime,
    private readonly options: WhatsappOptions,
    logger: ImLogger,
  ) {
    super(database, lifecycle, logger);
  }

  get canSeal(): boolean {
    return this.secrets.ready;
  }

  private sealOptions() {
    return { purpose: WHATSAPP_SECRET_PURPOSE, aad: [WHATSAPP_APP_ID] };
  }

  seal(value: string): string {
    return this.secrets.seal(value, this.sealOptions());
  }

  open(sealed: string): string {
    return this.secrets.open(sealed, this.sealOptions());
  }

  newVerifyToken(): string {
    return randomBytes(24).toString('base64url');
  }

  channelFor(credentials: {
    accessToken: string;
    appSecret: string;
  }): WhatsAppChannel {
    return cloudApiChannel({
      ...credentials,
      base: this.options.graphBase ?? GRAPH_BASE,
    });
  }

  private channelOf(app: Row): WhatsAppChannel {
    const key = `${str(app.accessToken)}|${str(app.appSecret)}`;
    if (this.channel?.key !== key)
      this.channel = {
        key,
        value: this.channelFor({
          accessToken: this.open(str(app.accessToken)),
          appSecret: this.open(str(app.appSecret)),
        }),
      };
    return this.channel.value;
  }

  async app(): Promise<Row | undefined> {
    return this.root()
      .query.selectFrom('supportWhatsappApps')
      .selectAll()
      .where('id', '=', WHATSAPP_APP_ID)
      .executeTakeFirst();
  }

  /** Meta's subscription check: whether this is the token it was given. */
  async challenge(
    mode: string | undefined,
    token: string | undefined,
  ): Promise<boolean> {
    if (mode !== 'subscribe' || !token) return false;
    const app = await this.app();
    if (!app) return false;
    return this.open(str(app.verifyToken)) === token;
  }

  /**
   * A delivery from Meta: kept only when it is signed with the app secret, and answered at once, because Meta sends it again
   * otherwise. Anything for another number on the same app is not this channel's.
   */
  async accept(
    body: Uint8Array,
    signature: string | undefined,
  ): Promise<boolean> {
    const app = await this.app();
    if (!app) return false;
    if (!this.channelOf(app).verify(body, signature)) return false;
    const now = new Date();
    await this.root()
      .query.updateTable('supportWhatsappApps')
      .set({ lastWebhookAt: now })
      .where('id', '=', WHATSAPP_APP_ID)
      .execute();
    if (!app.enabled) return true;
    let payload: unknown;
    try {
      payload = JSON.parse(Buffer.from(body).toString('utf8'));
    } catch {
      return true;
    }
    const number = str(app.phoneNumberId);
    for (const event of webhookEvents(payload, now.toISOString())) {
      if (event.phoneNumberId !== number) continue;
      if (event.kind === 'status') {
        if (event.status === 'failed')
          await this.deliveryFailed(
            event.waMessageId,
            event.errorCode ? `meta_${event.errorCode}` : 'failed',
          );
        continue;
      }
      await this.receive(event);
    }
    return true;
  }

  /** A customer's message. Reactions and system notices say nothing to act on, and messages from a phone are not read yet. */
  private async receive(message: InboundMessage): Promise<void> {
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

  private contentOf(message: Row): StoredContent {
    return JSON.parse(str(message.content)) as StoredContent;
  }

  /** A number with exactly one contact is that contact; none or several wait for a person to say. */
  protected async chatDetails(
    _app: Row,
    chatId: string,
    message: Row,
  ): Promise<MessagingChatDetails> {
    const { profileName } = this.contentOf(message);
    const waId = phoneDigits(chatId.startsWith('user:') ? '' : chatId);
    const name =
      [profileName, waId ? `+${waId}` : null].filter(Boolean).join(' ') ||
      chatId;
    if (waId.length < 8) return { name, external: false };
    const candidates = await this.root()
      .query.selectFrom('contacts')
      .select(['id', 'companyId', 'phone'])
      .where('employed', '=', true)
      .where('phone', 'like', `%${waId.slice(-4)}%`)
      .limit(50)
      .execute();
    const matches = candidates.filter(({ phone }) => samePhone(phone, waId));
    return matches.length === 1
      ? {
          name,
          external: false,
          // Bound to the contact's company, and the contact made the conversation's (`chatRegistered`).
          subject: { type: 'company', id: str(matches[0].companyId) },
          data: { contactId: str(matches[0].id) },
        }
      : { name, external: false };
  }

  protected read(_app: Row, message: Row, locale: unknown): Promise<string> {
    const { type, text, caption, media } = this.contentOf(message);
    const words = (text ?? caption ?? '').trim();
    if (words) return Promise.resolve(words);
    // A file alone is kept with the message, so no words stand in for it.
    return Promise.resolve(media ? '' : imCopy(locale, 'nonText', { type }));
  }

  private connectionOf(app: Row) {
    return {
      base: this.options.graphBase ?? GRAPH_BASE,
      accessToken: this.open(str(app.accessToken)),
    };
  }

  protected async send(
    app: Row,
    target: { chatId: string; text: string; uuid: string; payload: unknown },
  ): Promise<string> {
    const template = (target.payload as { template?: unknown } | null)
      ?.template;
    if (template)
      return sendTemplateMessage(this.connectionOf(app), {
        phoneNumberId: str(app.phoneNumberId),
        to: target.chatId,
        template,
      });
    const channel = this.channelOf(app);
    const number = str(app.phoneNumberId);
    const given = (target.payload as { fileIds?: unknown } | null)?.fileIds;
    // Ordinary text and templates keep their existing single-request path.
    if (!Array.isArray(given) || !given.length)
      return target.text.trim()
        ? (
            await channel.send(number, {
              to: target.chatId,
              text: whatsappText(target.text),
            })
          ).waMessageId
        : '';
    const { state, remaining, save } = replyProgress(
      this.root(),
      target.uuid,
      target.payload,
      'whatsappProgress',
    );
    if (!state.textDone && target.text.trim()) {
      state.lastId = (
        await channel.send(number, {
          to: target.chatId,
          text: whatsappText(target.text),
        })
      ).waMessageId;
      state.textDone = true;
      await save();
    }
    const { files } = await replyFiles(this.root(), { fileIds: remaining });
    for (const id of remaining) {
      const file = files.find((file) => file.id === id);
      if (!file) {
        state.refused.push(id);
        await save();
        continue;
      }
      try {
        state.lastId = (
          await channel.send(number, {
            to: target.chatId,
            media: {
              kind:
                ['image/jpeg', 'image/png'].includes(file.mimeType) &&
                file.bytes.length <= 5 * 1024 * 1024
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
          error.reason === 'meta_131047'
        )
          throw error;
        state.refused.push(id);
      }
      await save();
    }
    if (state.refused.length && !state.noteDone) {
      state.lastId = (
        await channel.send(number, {
          to: target.chatId,
          text: await imReply(
            this.root(),
            this.platform,
            'filesNotSent',
            scriptLanguage(target.text),
            { count: state.refused.length },
          ),
        })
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

  protected override async fetchFiles(
    app: Row,
    message: Row,
  ): Promise<readonly File[]> {
    const { media, type } = this.contentOf(message);
    if (!media) return [];
    const downloaded = await this.channelOf(app).media(media);
    const mimeType = downloaded.mimeType.split(';')[0].trim();
    const filename =
      media.filename ??
      `${type}-${str(message.messageId).slice(-8)}.${MIME_EXTENSIONS[mimeType] ?? 'bin'}`;
    return [
      new File([Buffer.from(downloaded.data)], filename, { type: mimeType }),
    ];
  }

  /** Copies the account's templates from Meta. A failure is kept for settings to show, and what was copied stays usable. */
  async syncTemplates(): Promise<void> {
    const app = await this.app();
    if (!app?.wabaId) return;
    const now = new Date();
    const record = (values: Row) =>
      this.root()
        .query.updateTable('supportWhatsappApps')
        .set(values)
        .where('id', '=', WHATSAPP_APP_ID)
        .execute();
    let found;
    try {
      found = await fetchTemplates(this.connectionOf(app), str(app.wabaId));
    } catch (error) {
      await record({
        templatesSyncError: (error instanceof ChannelError
          ? error.reason
          : 'SYNC_FAILED'
        ).slice(0, 64),
      });
      throw error;
    }
    await this.root().transaction(async (connection) => {
      await connection.query
        .deleteFrom('supportWhatsappTemplates')
        .allowAllRows()
        .execute();
      for (const template of found)
        await connection.query
          .insertInto('supportWhatsappTemplates')
          .values({ ...template, syncedAt: now })
          .execute();
    });
    await record({ templatesSyncedAt: now, templatesSyncError: null });
  }

  /** The hourly copy: a failure shows in settings, and is tried again next time. */
  async syncTemplatesQuietly(): Promise<void> {
    try {
      await this.syncTemplates();
    } catch (error) {
      this.logger.warn(
        { error: String(error) },
        'WhatsApp templates could not be read.',
      );
    }
  }

  async templates(): Promise<
    (MetaTemplate & {
      readonly variables: string[];
      readonly obstacle: TemplateObstacle | null;
    })[]
  > {
    const rows = await this.root()
      .query.selectFrom('supportWhatsappTemplates')
      .selectAll()
      .orderBy('name', 'asc')
      .orderBy('language', 'asc')
      .execute();
    return rows.map((row) => {
      const stored = parseJson<unknown>(row.components);
      const template: MetaTemplate = {
        id: str(row.id),
        name: str(row.name),
        language: str(row.language),
        category: str(row.category),
        status: str(row.status),
        parameterFormat:
          row.parameterFormat === 'NAMED' ? 'NAMED' : 'POSITIONAL',
        components: (Array.isArray(stored)
          ? stored
          : []) as TemplateComponent[],
      };
      return {
        ...template,
        variables: templateVariables(template.components),
        obstacle: templateObstacle(template),
      };
    });
  }

  /** A template filled in: the words for the timeline, and what the delivery sends. Null when it may not be sent. */
  async templateReply(
    templateId: string,
    given: Readonly<Record<string, string>>,
  ): Promise<{
    content: string;
    payload: unknown;
    missing: readonly string[];
  } | null> {
    const template = (await this.templates()).find(
      ({ id }) => id === templateId,
    );
    if (!template || template.obstacle) return null;
    const values = Object.fromEntries(
      template.variables.map((name) => [
        name,
        templateValue(given[name] ?? ''),
      ]),
    );
    return {
      content: renderTemplate(template.components, values),
      payload: {
        template: templateMessage(template, template.variables, values),
      },
      missing: template.variables.filter((name) => !values[name]),
    };
  }
}
