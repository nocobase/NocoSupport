import {
  connectionsToken,
  type ConnectionsService,
} from '@nocobase/app-plugin-connections/server';
import type { MessagingRefusedFile } from '@nocobase/app-plugin-messaging/server';
import {
  slackToken,
  type SlackChannel,
  type SlackFileRef,
  type SlackService,
} from '@nocobase/app-plugin-slack/server';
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
import { servedMimeType, UPLOAD_POLICY } from '../support/files.js';
import { imReply, scriptLanguage } from '../support/im-auto-replies.js';
import { replyFiles } from './support-im/files.js';
import type { ImLogger } from './support-im/values.js';
import {
  DEMO_SLACK_APP_TOKEN,
  DEMO_SLACK_BOT_TOKEN,
  DemoSlackGateway,
} from './support-slack/demo-gateway.js';

// Support's Slack: the plugin `@nocobase/app-plugin-slack` holds the connection, Socket Mode and the channel; support
// says which connection is its own, which account its tickets are created by, what is said when files could not be
// sent, which files may be kept, and that the demo's tokens never reach Slack.

/** An image written into a reply's words, which Slack shows as a file of the reply's rather than in its text. */
const INLINE_IMAGE = /!\[[^\]]*\]\(attachment:\/\/[^)\s]+\)/gu;

/** Support's Slack connection and its messaging channel. */
export class SupportSlack extends SupportChannelConnection {
  /** The workspace the demo's connection is made in, until its first test keeps it as the connection's identity. */
  demoTeamName: string | null = null;

  constructor(
    database: DatabaseManager,
    private readonly slack: () => SlackService,
    connections: () => ConnectionsService,
    secrets: SecretsService,
    logger: ImLogger,
  ) {
    super(database, connections, secrets, logger, {
      platform: 'slack',
      table: 'supportSlackConnections',
      // Sealed by `supportSlackApps`, moved by `202612010500_move_support_slack_to_connections`.
      legacySecrets: { botToken: 'legacyBotToken', appToken: 'legacyAppToken' },
    });
  }

  /** The messaging channel of support's connection. */
  channel(): SlackChannel {
    return this.slack().channel(this.connectionId);
  }

  /** Whether the saved connection is the demo's, whose gateway never reaches Slack. */
  async isDemo(): Promise<boolean> {
    return (await this.open())?.secrets.botToken === DEMO_SLACK_BOT_TOKEN;
  }

  /**
   * The demo's connection, made only while support's Slack is not connected: the demo's tokens, which the gateway hook
   * answers with `DemoSlackGateway`. Answers its id, or null when there was one.
   */
  async createDemoConnection(input: {
    readonly serviceUserId: string;
    readonly botName: string;
    readonly teamName: string;
  }): Promise<string | null> {
    if (!this.canSeal || (await this.record())) return null;
    const id = this.connectionId;
    await this.setServiceUserId(input.serviceUserId);
    await this.connections().create({
      id,
      platform: 'slack',
      name: input.botName,
      enabled: true,
      settings: {},
      secrets: {
        botToken: DEMO_SLACK_BOT_TOKEN,
        appToken: DEMO_SLACK_APP_TOKEN,
      },
    });
    // Its bot and workspace, as the demo's gateway says, without asking Slack.
    this.demoTeamName = input.teamName;
    await this.connections().test(id);
    return id;
  }
}

export const supportSlackToken =
  createServiceToken<SupportSlack>('app/support-slack');

/**
 * Downloads a Slack message's files held to the upload policy: how many, how large, which types. A file shared from
 * another workspace is named only once fetched, so its size and type are checked on what came.
 */
async function slackFiles(
  refs: readonly (SlackFileRef & { readonly fallbackName: string })[],
  download: (ref: SlackFileRef, maxBytes: number) => Promise<File>,
): Promise<{ files: File[]; refused: MessagingRefusedFile[] }> {
  const policy = UPLOAD_POLICY;
  const maxBytes = policy.maxFileSizeMb * 1024 * 1024;
  const files: File[] = [];
  const refused: MessagingRefusedFile[] = [];
  for (const ref of refs) {
    let name = ref.name ?? ref.fallbackName;
    if (files.length >= policy.maxFiles) {
      refused.push({ name, reason: 'FILES_TOO_MANY' });
      continue;
    }
    let file: File;
    try {
      file = await download(ref, maxBytes);
    } catch (error) {
      refused.push({
        name,
        reason:
          error instanceof Error && error.message === 'FILE_TOO_LARGE'
            ? 'FILE_TOO_LARGE'
            : 'FILE_NOT_FETCHED',
      });
      continue;
    }
    name = file.name;
    const ext = /\.([^.]+)$/u.exec(name)?.[1]?.toLowerCase() ?? '';
    if (policy.blockedExtensions.includes(ext)) {
      refused.push({ name, reason: 'FILE_TYPE_BLOCKED' });
      continue;
    }
    files.push(
      file.type === 'application/octet-stream' || !file.type
        ? new File([await file.arrayBuffer()], name, {
            type: servedMimeType(ext),
          })
        : file,
    );
  }
  return { files, refused };
}

/** Support's part in Slack: its own connection, and what the plugin asks of the business. */
export default class SupportSlackProvider extends ServiceProvider<Application> {
  readonly name = 'app/support-slack';

  override register(): void {
    const { container } = this.app;
    container.singleton(
      supportSlackToken,
      () =>
        new SupportSlack(
          container.resolve(databaseManagerToken),
          () => container.resolve(slackToken),
          () => container.resolve(connectionsToken),
          container.resolve(secretsServiceToken),
          container.resolve(loggingToken).getLogger('support-slack'),
        ),
    );
  }

  override boot(): Promise<void> {
    const { container } = this.app;
    const database = container.resolve(databaseManagerToken);
    const root = () => database.connection();
    // So `secrets rotate` reseals tokens waiting to be moved into their connection along with everything else.
    const legacy = container.resolve(supportSlackToken).legacyStore();
    if (legacy) container.resolve(secretsServiceToken).registerStore(legacy);
    container.resolve(slackToken).use({
      // Kept on a chat for its column; what the bot says goes in the customer's language instead.
      chatLocale: () => 'zh-CN',
      gateway: ({ botToken, name, teamName }) =>
        botToken === DEMO_SLACK_BOT_TOKEN
          ? new DemoSlackGateway(
              name ?? 'NocoBase Support',
              teamName ??
                container.resolve(supportSlackToken).demoTeamName ??
                'NocoBase Demo',
            )
          : undefined,
      // The images written into a reply's words go as its files instead.
      outboundText: (text) => text.replace(INLINE_IMAGE, ''),
      outboundFiles: async (payload) => {
        const { files, missing } = await replyFiles(root(), payload);
        return {
          files: files.map((file) => ({
            filename: file.filename,
            bytes: file.bytes,
          })),
          missing,
        };
      },
      // In the language the reply is plainly written in, which is the customer's.
      filesNotSent: ({ text, count }) =>
        imReply(root(), 'slack', 'filesNotSent', scriptLanguage(text), {
          count,
        }),
      inboundFiles: slackFiles,
    });
    return Promise.resolve();
  }

  override async start(): Promise<void> {
    const support = this.app.container.resolve(supportSlackToken);
    await support.reconcile();
    // Added to the messaging service now, so what waits for it is drained whether it is connected or not.
    support.channel();
  }
}
