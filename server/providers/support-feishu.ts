import {
  connectionsToken,
  type ConnectionsService,
} from '@nocobase/app-plugin-connections/server';
import {
  feishuToken,
  type FeishuChannel,
  type FeishuService,
} from '@nocobase/app-plugin-feishu/server';
import type { Application } from '@nocobase/app-server/application';
import { loggingToken } from '@nocobase/app-server/logging';
import {
  secretsServiceToken,
  type SecretsService,
} from '@nocobase/app-server/secrets';
import { databaseManagerToken, type DatabaseManager } from '@nocobase/db';
import {
  createServiceToken,
  ServiceProvider,
} from '@nocobase/service-provider';

import { SupportChannelConnection } from '../support/channel-connection.js';
import { UPLOAD_POLICY } from '../support/files.js';
import { imReply, scriptLanguage } from '../support/im-auto-replies.js';
import { imCopy, IM_TOPIC_CLOSED } from '../support/im-outbox.js';
import { fileMarker, replyFiles } from './support-im/files.js';
import type { ImLogger } from './support-im/values.js';
import {
  DEMO_FEISHU_APP_ID,
  DEMO_FEISHU_SECRET,
  DemoFeishuGateway,
} from './support-feishu/demo-gateway.js';

// Support's Feishu: the plugin `@nocobase/app-plugin-feishu` holds the connection, the long connection and the channel;
// support says which connection is its own, which account its tickets are created by, what is said when files could not
// be sent or were not kept, which files may be kept, and that the demo's secret never reaches Feishu.

/** Support's Feishu connection and its messaging channel. */
export class SupportFeishu extends SupportChannelConnection {
  constructor(
    database: DatabaseManager,
    private readonly feishu: () => FeishuService,
    connections: () => ConnectionsService,
    secrets: SecretsService,
    logger: ImLogger,
  ) {
    super(database, connections, secrets, logger, {
      platform: 'feishu',
      table: 'supportFeishuConnections',
      // Sealed by `supportFeishuApps`, moved by `202612010400_move_support_feishu_to_connections`.
      legacySecrets: { appSecret: 'legacyAppSecret' },
    });
  }

  /** The messaging channel of support's connection. */
  channel(): FeishuChannel {
    return this.feishu().channel(this.connectionId);
  }

  /** Whether the saved connection is the demo's, whose gateway never reaches Feishu. */
  async isDemo(): Promise<boolean> {
    return (await this.open())?.secrets.appSecret === DEMO_FEISHU_SECRET;
  }

  /**
   * The demo's connection, made only while support's Feishu is not connected: the demo's secret, which the gateway hook
   * answers with `DemoFeishuGateway`, a made-up app, and the channel's own account (a disconnected app's, or one the
   * import made). Answers its id, or null when there was one or the application cannot seal a secret.
   */
  async createDemoConnection(input: {
    readonly serviceUserId: string;
    readonly botName: string;
  }): Promise<string | null> {
    if (!this.canSeal || (await this.record())) return null;
    const id = this.connectionId;
    await this.setServiceUserId(input.serviceUserId);
    await this.connections().create({
      id,
      platform: 'feishu',
      name: input.botName,
      enabled: true,
      settings: { appId: DEMO_FEISHU_APP_ID, domain: 'feishu' },
      secrets: { appSecret: DEMO_FEISHU_SECRET },
    });
    // Its bot, as the demo's gateway says, without asking Feishu.
    await this.connections().test(id);
    return id;
  }
}

export const supportFeishuToken =
  createServiceToken<SupportFeishu>('app/support-feishu');

/** Support's part in Feishu: its own connection, and what the plugin asks of the business. */
export default class SupportFeishuProvider extends ServiceProvider<Application> {
  readonly name = 'app/support-feishu';

  override register(): void {
    const { container } = this.app;
    container.singleton(
      supportFeishuToken,
      () =>
        new SupportFeishu(
          container.resolve(databaseManagerToken),
          () => container.resolve(feishuToken),
          () => container.resolve(connectionsToken),
          container.resolve(secretsServiceToken),
          container.resolve(loggingToken).getLogger('support-feishu'),
        ),
    );
  }

  override boot(): Promise<void> {
    const { container } = this.app;
    const database = container.resolve(databaseManagerToken);
    const root = () => database.connection();
    // So `secrets rotate` reseals a secret waiting to be moved into its connection along with everything else.
    const legacy = container.resolve(supportFeishuToken).legacyStore();
    if (legacy) container.resolve(secretsServiceToken).registerStore(legacy);
    container.resolve(feishuToken).use({
      // Kept on a chat for its column; what the bot says goes in the customer's language instead.
      chatLocale: () => 'zh-CN',
      gateway: ({ appSecret, name }) =>
        appSecret === DEMO_FEISHU_SECRET
          ? new DemoFeishuGateway(name ?? DEMO_FEISHU_APP_ID)
          : undefined,
      outboundFiles: (payload) => replyFiles(root(), payload),
      // In the language the reply is plainly written in, which is the customer's.
      filesNotSent: ({ text, count }) =>
        imReply(root(), 'feishu', 'filesNotSent', scriptLanguage(text), {
          count,
        }),
      filePolicy: () => ({
        maxFiles: UPLOAD_POLICY.maxFiles,
        maxBytes: UPLOAD_POLICY.maxFileSizeMb * 1024 * 1024,
        blockedExtensions: UPLOAD_POLICY.blockedExtensions,
      }),
      fileMarker,
      // What lands on a ticket where Feishu sent something its words cannot carry, in the team's language.
      notes: (locale) => ({
        attachment: imCopy(locale, 'attachment'),
        nonText: (type) => imCopy(locale, 'nonText', { type }),
      }),
      // A reply into a closed topic is held until the customer writes there again (`im-outbox.ts`).
      topicClosedCode: IM_TOPIC_CLOSED,
    });
    return Promise.resolve();
  }

  override async start(): Promise<void> {
    const support = this.app.container.resolve(supportFeishuToken);
    await support.reconcile();
    // Added to the messaging service now, so what waits for it is drained whether it is connected or not.
    support.channel();
  }
}
