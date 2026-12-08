import { randomUUID } from 'node:crypto';

import {
  connectionsToken,
  type ConnectionsService,
} from '@nocobase/app-plugin-connections/server';
import {
  wechatToken,
  type WechatChannel,
  type WechatService,
} from '@nocobase/app-plugin-wechat/server';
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
import { reopenWithinDays } from '../support/tickets.js';
import { lifecycleRuntimeToken } from './lifecycles.js';
import { replyFiles } from './support-im/files.js';
import { str, type ImLogger } from './support-im/values.js';
import {
  DEMO_WECHAT_CORP_ID,
  DEMO_WECHAT_SECRET,
  DemoWechatGateway,
} from './support-wechat/demo-gateway.js';

// Support's WeChat customer service: the plugin `@nocobase/app-plugin-wechat` holds the connection, the callback, the
// message fetching and the channel; support says which connection is its own, which account its tickets are created by,
// which ticket a customer's message continues, what a reply's files are, what is said when they could not be sent, and
// that the demo's secret never reaches WeCom.

export const SUPPORT_WECHAT_CONNECTIONS: string = 'supportWechatConnections';

/** Support's WeCom connection and its messaging channel. */
export class SupportWechat extends SupportChannelConnection {
  /** The demo's customer service account's name, until its first test keeps the count as the connection's identity. */
  demoAccountName: string | null = null;

  constructor(
    database: DatabaseManager,
    private readonly wechat: () => WechatService,
    connections: () => ConnectionsService,
    secrets: SecretsService,
    logger: ImLogger,
  ) {
    super(database, connections, secrets, logger, {
      platform: 'wechat',
      table: SUPPORT_CHANNEL_CONNECTIONS.wechat ?? SUPPORT_WECHAT_CONNECTIONS,
      // Sealed by `supportWechatApps`, moved by `202612010700_move_support_wechat_to_connections`.
      legacySecrets: {
        appSecret: 'legacyAppSecret',
        callbackToken: 'legacyCallbackToken',
        encodingAesKey: 'legacyEncodingAesKey',
      },
    });
  }

  /** The messaging channel of support's connection. */
  channel(): WechatChannel {
    return this.wechat().channel(this.connectionId);
  }

  /** Whether the saved connection is the demo's, whose gateway never reaches WeCom. */
  async isDemo(): Promise<boolean> {
    return (await this.open())?.secrets.appSecret === DEMO_WECHAT_SECRET;
  }

  /**
   * The demo's connection, made only while support's WeCom is not connected: a made-up enterprise whose secret the
   * gateway hook answers with `DemoWechatGateway`, with one customer service account. Answers its id, or null when there
   * was one.
   */
  async createDemoConnection(input: {
    readonly serviceUserId: string;
    readonly botName: string;
  }): Promise<string | null> {
    if (!this.canSeal || (await this.record())) return null;
    const id = this.connectionId;
    await this.setServiceUserId(input.serviceUserId);
    this.demoAccountName = input.botName;
    await this.connections().create({
      id,
      platform: 'wechat',
      name: input.botName,
      enabled: true,
      settings: { corpId: DEMO_WECHAT_CORP_ID },
      secrets: { appSecret: DEMO_WECHAT_SECRET },
    });
    // Signed in and its accounts counted, as the demo's gateway says, without asking WeCom.
    await this.connections().test(id);
    return id;
  }

  /**
   * When the demo's conversations were last written in, as WeCom's callback would have said: one callback, already
   * handled, in the connection's inbox, so nothing reads it again.
   */
  async markDemoCallback(at: Date): Promise<void> {
    await this.database
      .connection()
      .query.insertInto('connectionWebhookEvents')
      .values({
        id: randomUUID(),
        connectionId: this.connectionId,
        externalId: null,
        headers: JSON.stringify({}),
        body: '',
        state: 'handled',
        attempts: 1,
        nextAttemptAt: null,
        claimedUntil: null,
        lastError: null,
        receivedAt: at,
        handledAt: at,
      })
      .execute();
  }

  /** The locale new chats are kept with: what was chosen when connecting, `zh-CN` otherwise. */
  async locale(): Promise<'zh-CN' | 'en-US'> {
    const row = await this.database
      .connection()
      .query.selectFrom(this.spec.table)
      .select('locale')
      .where('id', '=', this.connectionId)
      .executeTakeFirst();
    return row?.locale === 'en-US' ? 'en-US' : 'zh-CN';
  }

  async setLocale(locale: 'zh-CN' | 'en-US'): Promise<void> {
    await this.database
      .connection()
      .query.updateTable(this.spec.table)
      .set({ locale, updatedAt: new Date() })
      .where('id', '=', this.connectionId)
      .execute();
  }

  /** When WeCom last called the address with something it could prove: the latest callback in the connection's inbox. */
  async lastCallbackAt(): Promise<Date | null> {
    const row = await this.database
      .connection()
      .query.selectFrom('connectionWebhookEvents')
      .select('receivedAt')
      .where('connectionId', '=', this.connectionId)
      .orderBy('receivedAt', 'desc')
      .limit(1)
      .executeTakeFirst();
    const at = row?.receivedAt;
    if (at instanceof Date) return at;
    return typeof at === 'string' || typeof at === 'number'
      ? new Date(at)
      : null;
  }
}

export const supportWechatToken =
  createServiceToken<SupportWechat>('app/support-wechat');

/**
 * The customer's current ticket, when there is one to continue: an open one, or a finished one within the reopen
 * period. Otherwise this message starts a new one.
 */
async function ticketRoot(
  database: DatabaseManager,
  lifecycle: () => LifecycleRuntime,
  input: {
    readonly connectionId: string;
    readonly chatId: string;
    readonly messageId: string;
  },
): Promise<string> {
  const root = database.connection();
  const thread = await root.query
    .selectFrom('messagingThreads')
    .select(['subjectId', 'rootMessageId'])
    .where('platform', '=', 'wechat')
    .where('connectionId', '=', input.connectionId)
    .where('chatId', '=', input.chatId)
    .orderBy('createdAt', 'desc')
    .limit(1)
    .executeTakeFirst();
  if (!thread) return input.messageId;
  const ticket = await root.query
    .selectFrom('tickets')
    .selectAll()
    .where('id', '=', str(thread.subjectId))
    .executeTakeFirst();
  if (!ticket || ticket.mergedIntoId) return input.messageId;
  if (ticket.status !== 'done') return str(thread.rootMessageId);
  const until = reopenUntil(
    ticket.completedAt,
    await reopenWithinDays(lifecycle(), ticket),
  );
  return until !== null && new Date() <= until
    ? str(thread.rootMessageId)
    : input.messageId;
}

/** Support's part in WeChat: its own connection, and what the plugin asks of the business. */
export default class SupportWechatProvider extends ServiceProvider<Application> {
  readonly name = 'app/support-wechat';

  override register(): void {
    const { container } = this.app;
    container.singleton(
      supportWechatToken,
      () =>
        new SupportWechat(
          container.resolve(databaseManagerToken),
          () => container.resolve(wechatToken),
          () => container.resolve(connectionsToken),
          container.resolve(secretsServiceToken),
          container.resolve(loggingToken).getLogger('support-wechat'),
        ),
    );
  }

  override boot(): Promise<void> {
    const { container } = this.app;
    const database = container.resolve(databaseManagerToken);
    const root = () => database.connection();
    const support = container.resolve(supportWechatToken);
    // So `secrets rotate` reseals secrets waiting to be moved into the connection along with everything else.
    const legacy = support.legacyStore();
    if (legacy) container.resolve(secretsServiceToken).registerStore(legacy);
    container.resolve(wechatToken).use({
      // Kept on a chat for its column; what the bot says goes in the customer's language instead.
      chatLocale: (connectionId) =>
        connectionId === support.connectionId
          ? support.locale()
          : Promise.resolve('zh-CN'),
      gateway: ({ appSecret }) =>
        appSecret === DEMO_WECHAT_SECRET
          ? new DemoWechatGateway(support.demoAccountName ?? '栖木技术支持')
          : undefined,
      rootOf: (input) =>
        ticketRoot(
          database,
          () => container.resolve(lifecycleRuntimeToken),
          input,
        ),
      outboundFiles: (payload) => replyFiles(root(), payload),
      filesNotSent: ({ text, count }) =>
        imReply(root(), 'wechat', 'filesNotSent', scriptLanguage(text), {
          count,
        }),
    });
    return Promise.resolve();
  }

  override async start(): Promise<void> {
    const support = this.app.container.resolve(supportWechatToken);
    await support.reconcile();
    // Added to the messaging service now, so what waits for it is drained whether it is connected or not.
    support.channel();
  }
}
