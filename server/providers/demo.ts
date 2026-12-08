import { scopedApiKeysToken } from '@nocobase/app-plugin-api-keys/server';
import { agentsToken } from '@nocobase/app-plugin-agents/server/tokens';
import { knowledgeToken } from '@nocobase/app-plugin-knowledge/server/tokens';
import { userAdministrationServiceToken } from '@nocobase/app-plugin-authentication';
import { authorizationToken } from '@nocobase/app-plugin-authorization/server';
import { inAppNotificationStoreToken } from '@nocobase/app-plugin-notification-in-app/server';
import { userManagementServiceToken } from '@nocobase/app-plugin-users/server/tokens';
import type { Application } from '@nocobase/app-server/application';
import { loggingToken } from '@nocobase/app-server/logging';
import { databaseManagerToken } from '@nocobase/db';
import {
  createServiceToken,
  ServiceProvider,
  type ServiceToken,
} from '@nocobase/service-provider';

import type { SupportChannelConnection } from '../support/channel-connection.js';
import type { DemoChatConnection } from '../support/demo/import.js';
import { SupportDemo } from '../support/demo/service.js';
import { EVAL_ROOT_DIR, EVAL_SETS } from './support-agents/eval-sets.js';
import { lifecycleParametersToken } from './lifecycles.js';
import { supportAgentsToken } from './support-agents.js';
import { supportKnowledgeSourcesToken } from './support-knowledge-sources.js';
import { supportGithubToken } from './support-github.js';
import { supportJiraToken } from './support-jira.js';
import { supportStudioToken } from './support-studio.js';
import { supportLinearToken } from './support-linear.js';
import { supportDiscordToken } from './support-discord.js';
import { supportSlackToken } from './support-slack.js';
import { supportFeishuToken } from './support-feishu.js';
import { supportTeamsToken } from './support-teams.js';
import { supportWechatToken } from './support-wechat.js';
import { supportWhatsappToken } from './support-whatsapp.js';
import { supportWebhooksToken } from './support-webhooks.js';
import { supportInboxToken } from './inbox.js';
import { newWebhookSecret } from './support-webhooks/service.js';

/**
 * How the demo's connection of a chat platform is made: support's own account for it, as connecting makes one, and the
 * connection itself (`createDemoConnection`), only where support has none.
 */
function demoChatConnection(
  support: () => SupportChannelConnection & {
    createDemoConnection(input: {
      readonly serviceUserId: string;
      readonly botName: string;
    }): Promise<string | null>;
  },
  createAccount: () => Promise<string>,
  heard?: (at: Date) => Promise<void>,
): DemoChatConnection {
  return {
    account: async () => {
      const channel = support();
      if (!channel.canSeal || (await channel.record())) return null;
      return (await channel.serviceUserId()) ?? (await createAccount());
    },
    connect: (input) => support().createDemoConnection(input),
    ...(heard ? { heard } : {}),
  };
}

/** The demo dataset's state and runs (server/support/demo), for its routes and tests. */
export const supportDemoToken: ServiceToken<SupportDemo> =
  createServiceToken<SupportDemo>('app/support-demo');

/** Gives the demo dataset what it imports and removes through: user management, permissions and the inbox's store. */
export default class DemoProvider extends ServiceProvider<Application> {
  readonly name = 'app/support-demo';
  private demo: SupportDemo | undefined;

  override register(): void {
    this.app.container.singleton(supportDemoToken, () => {
      const container = this.app.container;
      const serviceAccount = (name: string) => async () =>
        (
          await container
            .resolve(userAdministrationServiceToken)
            .createServiceAccount({ name })
        ).id;
      this.demo ??= new SupportDemo({
        database: container.resolve(databaseManagerToken),
        appName: this.app.appName,
        basePath: () => this.app.publicBasePath,
        publicOrigin: () => this.app.config.get<string>('app.publicOrigin'),
        parameters: () => container.resolve(lifecycleParametersToken),
        users: () => container.resolve(userManagementServiceToken),
        accounts: () => container.resolve(userAdministrationServiceToken),
        // A portal account holds no role, as the contacts route makes it.
        withoutRoles: async (connection, userId) => {
          await container
            .resolve(authorizationToken)
            .permissionSets.withTransaction(connection)
            .replaceSubjectAssignments({
              subject: { type: 'user', id: userId },
              managedPermissionSets: ['member'],
              permissionSets: [],
            });
        },
        knowledge: () => container.resolve(knowledgeToken),
        startSource: (sourceId) =>
          container.resolve(supportKnowledgeSourcesToken).start(sourceId),
        issueConnectionId: (platform) =>
          (
            [
              container.resolve(supportGithubToken),
              container.resolve(supportLinearToken),
              container.resolve(supportJiraToken),
              container.resolve(supportStudioToken),
            ] as const
          ).find((tracker) => tracker.platform === platform)?.connectionId ??
          null,
        // As the Evaluations page reads them, so the demo's evaluations compare with one started now.
        evalSets: () =>
          Promise.all(
            EVAL_SETS.map(async (entry) => {
              const loaded = await entry.load(
                EVAL_ROOT_DIR,
                container.resolve(agentsToken),
                container.resolve(databaseManagerToken).connection(),
              );
              return {
                name: entry.name,
                cases: loaded.set.cases,
                metadata: loaded.metadata,
              };
            }),
          ),
        briefSkillVersion: () =>
          container
            .resolve(supportAgentsToken)
            .shippedSkillVersion('ticket-brief'),
        jiraConnection: () =>
          container.resolve(supportJiraToken).createDemoConnection(),
        studioConnection: () =>
          container.resolve(supportStudioToken).createDemoConnection(),
        linearConnection: () =>
          container.resolve(supportLinearToken).createDemoConnection(),
        githubConnection: () =>
          container.resolve(supportGithubToken).createDemoConnection(),
        // The channel's own account, as connecting an app makes it: a disconnected app's is used again.
        feishuAccount: async () => {
          const feishu = container.resolve(supportFeishuToken);
          if (!feishu.canSeal || (await feishu.record())) return null;
          const kept = await feishu.serviceUserId();
          if (kept) return kept;
          const account = await container
            .resolve(userAdministrationServiceToken)
            .createServiceAccount({ name: 'Feishu' });
          return account.id;
        },
        feishuConnection: (_connection, input) =>
          container.resolve(supportFeishuToken).createDemoConnection(input),
        // A demo API access's key, issued as Settings → API access issues one; its secret is dropped here.
        apiKey: async ({ serviceUserId, name, actorId }) => {
          const keys = container.resolve(scopedApiKeysToken);
          const { key } = await keys.create(
            serviceUserId,
            { name, expiresInDays: null, scope: null },
            await keys.identityOf(actorId),
          );
          return key.id;
        },
        sealWebhookSecret: (clientId) => {
          const webhooks = container.resolve(supportWebhooksToken);
          return webhooks.canSeal
            ? webhooks.seal(clientId, newWebhookSecret())
            : null;
        },
        discordAccount: async () => {
          const discord = container.resolve(supportDiscordToken);
          if (!discord.canSeal || (await discord.record())) return null;
          return (
            await container
              .resolve(userAdministrationServiceToken)
              .createServiceAccount({ name: 'Discord' })
          ).id;
        },
        discordConnection: (_connection, input) =>
          container.resolve(supportDiscordToken).createDemoConnection(input),
        slackAccount: async () => {
          const slack = container.resolve(supportSlackToken);
          if (!slack.canSeal || (await slack.record())) return null;
          return (
            await container
              .resolve(userAdministrationServiceToken)
              .createServiceAccount({ name: 'Slack' })
          ).id;
        },
        slackConnection: (_connection, input) =>
          container.resolve(supportSlackToken).createDemoConnection(input),
        // Teams, WeCom and WhatsApp, as connecting one makes it: its own account, a disconnected one's used again.
        chatConnections: {
          teams: demoChatConnection(
            () => container.resolve(supportTeamsToken),
            serviceAccount('Teams'),
            (at) => container.resolve(supportTeamsToken).markDemoActivity(at),
          ),
          wechat: demoChatConnection(
            () => container.resolve(supportWechatToken),
            serviceAccount('WeChat'),
            (at) => container.resolve(supportWechatToken).markDemoCallback(at),
          ),
          whatsapp: demoChatConnection(
            () => container.resolve(supportWhatsappToken),
            serviceAccount('WhatsApp'),
            (at) => container.resolve(supportWhatsappToken).markDemoWebhook(at),
          ),
        },
        // Only the demo's own connection is opened or closed: a real one is left as it is.
        reconnect: async () => {
          const discord = container.resolve(supportDiscordToken);
          if (
            (await discord.record())
              ? await discord.isDemo()
              : discord.channel().connectionStatus.state !== 'off'
          )
            await discord.channel().connect();
          const slack = container.resolve(supportSlackToken);
          if (
            (await slack.record())
              ? await slack.isDemo()
              : slack.channel().connectionStatus.state !== 'off'
          )
            await slack.channel().connect();
          const feishu = container.resolve(supportFeishuToken);
          if (
            (await feishu.record())
              ? await feishu.isDemo()
              : feishu.channel().connectionStatus.state !== 'off'
          )
            await feishu.channel().connect();
        },
        flushInbox: () => container.resolve(supportInboxToken).flush(),
        remind: () => container.resolve(supportInboxToken).remind(),
        inApp: () =>
          container.has(inAppNotificationStoreToken)
            ? container.resolve(inAppNotificationStoreToken)
            : undefined,
        warn: (message, details) =>
          container
            .resolve(loggingToken)
            .getLogger('demo')
            .warn(details, message),
      });
      return this.demo;
    });
  }

  override async shutdown(): Promise<void> {
    await this.demo?.idle();
  }
}
