import {
  connectionsToken,
  type ConnectionsService,
} from '@nocobase/app-plugin-connections/server';
import {
  whatsappToken,
  type WhatsappChannel,
  type WhatsappFilledTemplate,
  type WhatsappService,
  type WhatsappTemplate,
} from '@nocobase/app-plugin-whatsapp/server';
import type { Application } from '@nocobase/app-server/application';
import { loggingToken } from '@nocobase/app-server/logging';
import {
  secretsServiceToken,
  type SecretsService,
} from '@nocobase/app-server/secrets';
import { databaseManagerToken, type DatabaseManager } from '@nocobase/db';
import type { LifecycleRuntime } from '@nocobase/lifecycle';
import {
  createServiceToken,
  ServiceProvider,
} from '@nocobase/service-provider';

import { reopenUntil } from '../lifecycles/tickets.js';
import {
  SUPPORT_CHANNEL_CONNECTIONS,
  SupportChannelConnection,
} from '../support/channel-connection.js';
import { imReply, scriptLanguage } from '../support/im-auto-replies.js';
import { imCopy } from '../support/im-outbox.js';
import { reopenWithinDays } from '../support/tickets.js';
import { lifecycleRuntimeToken } from './lifecycles.js';
import { replyFiles } from './support-im/files.js';
import { str, type ImLogger } from './support-im/values.js';
import { samePhone } from './support-whatsapp/content.js';
import {
  DEMO_WHATSAPP_ACCESS_TOKEN,
  DEMO_WHATSAPP_APP_SECRET,
  DEMO_WHATSAPP_PHONE_NUMBER_ID,
  DEMO_WHATSAPP_VERIFY_TOKEN,
  demoWhatsappCloudApi,
} from './support-whatsapp/demo-gateway.js';

// Support's WhatsApp: the plugin `@nocobase/app-plugin-whatsapp` holds the connection, Meta's webhook, the channel and the
// templates; support says which connection is its own, which account its tickets are created by, that a customer's
// number belongs to the one contact with that phone, that a message continues the customer's open ticket (or reopens it
// within the reopen period), what is said for a message without words, what is said when files could not be sent, and
// that the demo's token never reaches Meta.

/** Support's WhatsApp connection and its messaging channel. */
export class SupportWhatsapp extends SupportChannelConnection {
  /** The locale new conversations are kept with, as saved (older clients still send it). */
  private locale = 'en-US';

  constructor(
    database: DatabaseManager,
    private readonly whatsapp: () => WhatsappService,
    connections: () => ConnectionsService,
    secrets: SecretsService,
    private readonly lifecycle: () => LifecycleRuntime,
    logger: ImLogger,
  ) {
    super(database, connections, secrets, logger, {
      platform: 'whatsapp',
      table: SUPPORT_CHANNEL_CONNECTIONS.whatsapp,
      // Sealed by `supportWhatsappApps`, moved by `202612010800_move_support_whatsapp_to_connections`.
      legacySecrets: {
        accessToken: 'legacyAccessToken',
        appSecret: 'legacyAppSecret',
        verifyToken: 'legacyVerifyToken',
      },
    });
  }

  /** The messaging channel of support's connection. */
  channel(): WhatsappChannel {
    return this.whatsapp().channel(this.connectionId);
  }

  /** The demo's display name, until its first test keeps it as the connection's identity. */
  demoDisplayName: string | null = null;

  /** Whether the saved connection is the demo's, whose Cloud API client never reaches Meta. */
  async isDemo(): Promise<boolean> {
    return (
      (await this.open())?.secrets.accessToken === DEMO_WHATSAPP_ACCESS_TOKEN
    );
  }

  /**
   * The demo's connection, made only while support's WhatsApp is not connected: a made-up number whose token the gateway
   * hook answers with `demoWhatsappCloudApi`, with no business account and so no templates. Answers its id, or null when
   * there was one.
   */
  async createDemoConnection(input: {
    readonly serviceUserId: string;
    readonly botName: string;
  }): Promise<string | null> {
    if (!this.canSeal || (await this.record())) return null;
    const id = this.connectionId;
    await this.setServiceUserId(input.serviceUserId);
    this.demoDisplayName = input.botName;
    await this.connections().create({
      id,
      platform: 'whatsapp',
      name: input.botName,
      enabled: true,
      settings: { phoneNumberId: DEMO_WHATSAPP_PHONE_NUMBER_ID },
      secrets: {
        accessToken: DEMO_WHATSAPP_ACCESS_TOKEN,
        appSecret: DEMO_WHATSAPP_APP_SECRET,
        verifyToken: DEMO_WHATSAPP_VERIFY_TOKEN,
      },
    });
    // Its display name and number, as the demo's client says, without asking Meta.
    await this.connections().test(id);
    return id;
  }

  /** When the demo's conversations were last written in, as a delivery from Meta would have said. */
  async markDemoWebhook(at: Date): Promise<void> {
    await this.database
      .connection()
      .query.updateTable(this.spec.table)
      .set({ lastWebhookAt: at })
      .where('id', '=', this.connectionId)
      .execute();
  }

  /** The locale a new conversation is kept with. */
  chatLocale(): string {
    return this.locale;
  }

  /** What support keeps beside the connection: the locale and when Meta last called before the inbox did. */
  async supportRow(): Promise<{
    readonly locale: string;
    readonly lastWebhookAt: unknown;
  }> {
    const row = await this.database
      .connection()
      .query.selectFrom(this.spec.table)
      .select(['locale', 'lastWebhookAt'])
      .where('id', '=', this.connectionId)
      .executeTakeFirst();
    return {
      locale: row?.locale === 'zh-CN' ? 'zh-CN' : 'en-US',
      lastWebhookAt: row?.lastWebhookAt ?? null,
    };
  }

  async setLocale(locale: string): Promise<void> {
    this.locale = locale;
    await this.database
      .connection()
      .query.updateTable(this.spec.table)
      .set({ locale, updatedAt: new Date() })
      .where('id', '=', this.connectionId)
      .execute();
  }

  override async reconcile(): Promise<void> {
    await super.reconcile();
    this.locale = (await this.supportRow()).locale;
  }

  /** The templates of support's number as last copied from Meta. */
  templates(): Promise<readonly WhatsappTemplate[]> {
    return this.whatsapp().templates(this.connectionId);
  }

  /** A template filled in: the words for the timeline, and what the delivery sends. Null when it may not be sent. */
  templateReply(
    templateId: string,
    values: Readonly<Record<string, string>>,
  ): Promise<WhatsappFilledTemplate | null> {
    return this.whatsapp().fillTemplate(this.connectionId, templateId, values);
  }

  /**
   * The customer's current ticket, when there is one to continue: open, or finished within the reopen period. Otherwise
   * this message starts a new one.
   */
  async threadRoot(chatId: string, messageId: string): Promise<string> {
    const root = this.database.connection();
    const thread = await root.query
      .selectFrom('messagingThreads')
      .select(['subjectId', 'rootMessageId'])
      .where('platform', '=', this.platform)
      .where('connectionId', '=', this.connectionId)
      .where('chatId', '=', chatId)
      .orderBy('createdAt', 'desc')
      .limit(1)
      .executeTakeFirst();
    if (!thread) return messageId;
    const ticket = await root.query
      .selectFrom('tickets')
      .selectAll()
      .where('id', '=', str(thread.subjectId))
      .executeTakeFirst();
    if (!ticket || ticket.mergedIntoId) return messageId;
    if (ticket.status !== 'done') return str(thread.rootMessageId);
    const until = reopenUntil(
      ticket.completedAt,
      await reopenWithinDays(this.lifecycle(), ticket),
    );
    return until !== null && new Date() <= until
      ? str(thread.rootMessageId)
      : messageId;
  }

  /** A number with exactly one contact is that contact's company; none or several wait for a person to say. */
  async chatSubject(waId: string) {
    if (waId.length < 8) return null;
    const candidates = await this.database
      .connection()
      .query.selectFrom('contacts')
      .select(['id', 'companyId', 'phone'])
      .where('employed', '=', true)
      .where('phone', 'like', `%${waId.slice(-4)}%`)
      .limit(50)
      .execute();
    const matches = candidates.filter(({ phone }) => samePhone(phone, waId));
    return matches.length === 1
      ? {
          // Bound to the contact's company, and the contact made the conversation's (`chatRegistered`).
          subject: { type: 'company', id: str(matches[0].companyId) },
          data: { contactId: str(matches[0].id) },
        }
      : null;
  }
}

export const supportWhatsappToken = createServiceToken<SupportWhatsapp>(
  'app/support-whatsapp',
);

/** Support's part in WhatsApp: its own connection, and what the plugin asks of the business. */
export default class SupportWhatsappProvider extends ServiceProvider<Application> {
  readonly name = 'app/support-whatsapp';

  override register(): void {
    const { container } = this.app;
    container.singleton(
      supportWhatsappToken,
      () =>
        new SupportWhatsapp(
          container.resolve(databaseManagerToken),
          () => container.resolve(whatsappToken),
          () => container.resolve(connectionsToken),
          container.resolve(secretsServiceToken),
          () => container.resolve(lifecycleRuntimeToken),
          container.resolve(loggingToken).getLogger('support-whatsapp'),
        ),
    );
  }

  override boot(): Promise<void> {
    const { container } = this.app;
    const database = container.resolve(databaseManagerToken);
    const root = () => database.connection();
    const support = container.resolve(supportWhatsappToken);
    // So `secrets rotate` reseals secrets waiting to be moved into the connection along with everything else.
    const legacy = support.legacyStore();
    if (legacy) container.resolve(secretsServiceToken).registerStore(legacy);
    container.resolve(whatsappToken).use({
      // Kept on a conversation for its column; what the channel says goes in the customer's language instead.
      chatLocale: () => support.chatLocale(),
      gateway: ({ accessToken }) =>
        accessToken === DEMO_WHATSAPP_ACCESS_TOKEN
          ? demoWhatsappCloudApi(support.demoDisplayName ?? 'Perchwood Support')
          : undefined,
      threadRoot: ({ chatId, messageId }) =>
        support.threadRoot(chatId, messageId),
      chatSubject: ({ waId }) => support.chatSubject(waId),
      nonTextWords: ({ type, locale }) =>
        Promise.resolve(imCopy(locale, 'nonText', { type })),
      outboundFiles: async (payload) =>
        (await replyFiles(root(), payload)).files,
      filesNotSent: ({ text, count }) =>
        imReply(root(), 'whatsapp', 'filesNotSent', scriptLanguage(text), {
          count,
        }),
    });
    return Promise.resolve();
  }

  override async start(): Promise<void> {
    const support = this.app.container.resolve(supportWhatsappToken);
    await support.reconcile();
    // Added to the messaging service now, so what waits for it is drained whether it is connected or not.
    support.channel();
  }
}
