import { serverFileRepositoryManagerToken } from '@nocobase/app-plugin-file/server';
import { agentProcessRoutes } from './agent-process.js';
import {
  authenticationToken,
  userAdministrationServiceToken,
} from '@nocobase/app-plugin-authentication';
import { scopedApiKeysToken } from '@nocobase/app-plugin-api-keys/server';
import { loggingToken } from '@nocobase/app-server/logging';
import { authorizationToken } from '@nocobase/app-plugin-authorization/server';
import type { Application } from '@nocobase/app-server/application';
import {
  defineApiRoutes,
  type AppApiRouteContribution,
} from '@nocobase/app-server/router';
import { databaseManagerToken } from '@nocobase/db';
import { Hono } from 'hono';

import {
  defaultSupportApiLimits,
  type SupportApiConfig,
} from '../../config/support-api.js';
import { agentRunRoutes } from './agent-runs.js';
import { evalRunRoutes } from './eval-runs.js';
import { helpCenterRoutes } from './help-center.js';
import { knowledgeSourceRoutes } from './knowledge-sources.js';
import { supportKnowledgeSourcesToken } from '../../providers/support-knowledge-sources.js';
import { ticketAssistantRoutes } from './ticket-assistant.js';
import { approvalSettingsRoutes } from './approval-settings.js';
import { approvalRoutes } from './approvals.js';
import { assigneeRoutes } from './assignees.js';
import { inboxRoutes } from './inbox.js';
import { reportRoutes } from './report.js';
import { navigationCountRoutes } from './navigation-counts.js';
import { presetRoutes } from './presets.js';
import { companyRoutes } from './companies.js';
import { companyServiceRoutes } from './company-services.js';
import { mailRecipientRoutes } from './mail-recipients.js';
import { contactRoutes } from './contacts.js';
import { supportMailToken } from '../../providers/support-mail.js';
import { agentsToken } from '@nocobase/app-plugin-agents/server/tokens';
import { knowledgeToken } from '@nocobase/app-plugin-knowledge/server/tokens';
import {
  supportAgentsToken,
  supportEvalJobsToken,
} from '../../providers/support-agents.js';
import { feishuToken } from '@nocobase/app-plugin-feishu/server';
import { supportFeishuToken } from '../../providers/support-feishu.js';
import { supportGithubToken } from '../../providers/support-github.js';
import { supportJiraToken } from '../../providers/support-jira.js';
import { supportStudioToken } from '../../providers/support-studio.js';
import { supportTaskTrackingToken } from '../../providers/support-external.js';
import { githubToken } from '@nocobase/app-plugin-github/server';
import { linearToken } from '@nocobase/app-plugin-linear/server';
import { jiraToken } from '@nocobase/app-plugin-jira/server';
import { studioToken } from '@nocobase/app-plugin-nocobase-studio/server';
import { supportLinearToken } from '../../providers/support-linear.js';
import { supportSlackToken } from '../../providers/support-slack.js';
import { supportWhatsappToken } from '../../providers/support-whatsapp.js';
import { supportDiscordToken } from '../../providers/support-discord.js';
import { connectionsToken } from '@nocobase/app-plugin-connections/server';
import { discordToken } from '@nocobase/app-plugin-discord/server';
import { whatsappToken } from '@nocobase/app-plugin-whatsapp/server';
import { slackToken } from '@nocobase/app-plugin-slack/server';
import { wechatToken } from '@nocobase/app-plugin-wechat/server';
import { supportTeamsToken } from '../../providers/support-teams.js';
import { teamsToken } from '@nocobase/app-plugin-teams/server';
import { supportWechatToken } from '../../providers/support-wechat.js';
import { supportWebhooksToken } from '../../providers/support-webhooks.js';
import { serviceRoutes } from './services.js';
import { ticketLifecycleRoutes } from './ticket-lifecycle.js';
import { ticketOptionRoutes } from './ticket-options.js';
import { ticketSettingsRoutes } from './ticket-settings.js';
import { channelNotificationRoutes } from './channel-notifications.js';
import { supportChannelNotificationsToken } from '../../providers/support-channel-notifications.js';
import { ticketRoutes } from './tickets.js';
import { workflowRoutes } from './workflows.js';
import { taskRoutes } from './tasks.js';
import { portalRoutes } from './portal.js';
import { apiClientRoutes } from './api-clients.js';
import { feishuRoutes } from './feishu.js';
import { imTicketRoutes } from './im-groups.js';
import { githubRoutes } from './github.js';
import { jiraRoutes } from './jira.js';
import { studioRoutes } from './studio.js';
import { linearRoutes } from './linear.js';
import { slackRoutes } from './slack.js';
import { whatsappRoutes } from './whatsapp.js';
import { discordRoutes } from './discord.js';
import { teamsRoutes } from './teams.js';
import { imGroupChannelRoutes } from './im-group-channels.js';
import { wechatRoutes } from './wechat.js';
import { integrationRoutes } from './integration.js';
import {
  lifecycleParametersToken,
  lifecycleRuntimeToken,
} from '../../providers/lifecycles.js';

/** The support feature's endpoints. Every route carries its own authentication and permission middleware. */
export const supportRoutes: AppApiRouteContribution<Application> =
  defineApiRoutes((app) => {
    const database = app.container.resolve(databaseManagerToken);
    const authenticate = app.container.resolve(authenticationToken).required();
    const authorization = app.container
      .resolve(authorizationToken)
      .middleware();
    const router = new Hono();
    const accounts = app.container.resolve(userAdministrationServiceToken);
    const logger = app.container.resolve(loggingToken).getLogger('support');
    router.route(
      '/',
      companyRoutes(database, authenticate, authorization, accounts),
    );
    router.route(
      '/',
      contactRoutes(database, authenticate, authorization, {
        accounts,
        channels: () => [
          // In the order the Connections page shows the channels.
          app.container.resolve(supportDiscordToken).channel(),
          app.container.resolve(supportSlackToken).channel(),
          app.container.resolve(supportTeamsToken).channel(),
          app.container.resolve(supportFeishuToken).channel(),
        ],
        audit: (message, details) => logger.info(details, message),
        withoutRoles: async (connection, userId) => {
          await app.container
            .resolve(authorizationToken)
            .permissionSets.withTransaction(connection)
            .replaceSubjectAssignments({
              subject: { type: 'user', id: userId },
              managedPermissionSets: ['member'],
              permissionSets: [],
            });
        },
      }),
    );
    for (const routes of [companyServiceRoutes, serviceRoutes, assigneeRoutes])
      router.route('/', routes(database, authenticate, authorization));
    router.route(
      '/',
      mailRecipientRoutes(database, authenticate, authorization, app.appName),
    );
    // Resolved on first use: the runtime is a service of the lifecycle provider.
    const runtime = () => app.container.resolve(lifecycleRuntimeToken);
    const parameters = () => app.container.resolve(lifecycleParametersToken);
    router.route(
      '/',
      ticketSettingsRoutes(database, authenticate, authorization),
    );
    router.route(
      '/',
      ticketOptionRoutes(database, authenticate, authorization),
    );
    router.route(
      '/',
      channelNotificationRoutes({
        database,
        authenticate,
        authorization,
        connections: () => app.container.resolve(connectionsToken),
        discord: () => app.container.resolve(discordToken),
        feishu: () => app.container.resolve(feishuToken),
        slack: () => app.container.resolve(slackToken),
        notifications: () =>
          app.container.resolve(supportChannelNotificationsToken),
      }),
    );
    router.route(
      '/',
      ticketRoutes({
        mail: () => app.container.resolve(supportMailToken),
        whatsapp: () => app.container.resolve(supportWhatsappToken),
        database,
        runtime,
        appName: app.appName,
        authenticate,
        authorization,
      }),
    );
    // The customer portal authorizes by the contact link, not by business permissions.
    router.route(
      '/',
      portalRoutes({ database, runtime, appName: app.appName, authenticate }),
    );
    router.route(
      '/',
      imGroupChannelRoutes({ database, authenticate, authorization }),
    );
    router.route(
      '/',
      feishuRoutes({
        database,
        authenticate,
        authorization,
        accounts,
        feishu: () => app.container.resolve(supportFeishuToken),
        plugin: () => app.container.resolve(feishuToken),
        connections: () => app.container.resolve(connectionsToken),
      }),
    );
    router.route(
      '/',
      githubRoutes({
        authenticate,
        authorization,
        publicBasePath: () => app.publicBasePath,
        github: () => app.container.resolve(supportGithubToken),
        plugin: () => app.container.resolve(githubToken),
      }),
    );
    router.route(
      '/',
      linearRoutes({
        authenticate,
        authorization,
        publicBasePath: () => app.publicBasePath,
        linear: () => app.container.resolve(supportLinearToken),
        plugin: () => app.container.resolve(linearToken),
      }),
    );
    router.route(
      '/',
      jiraRoutes({
        authenticate,
        authorization,
        publicBasePath: () => app.publicBasePath,
        jira: () => app.container.resolve(supportJiraToken),
        plugin: () => app.container.resolve(jiraToken),
      }),
    );
    router.route(
      '/',
      studioRoutes({
        authenticate,
        authorization,
        studio: () => app.container.resolve(supportStudioToken),
        plugin: () => app.container.resolve(studioToken),
      }),
    );
    router.route(
      '/',
      slackRoutes({
        database,
        authenticate,
        authorization,
        accounts,
        slack: () => app.container.resolve(supportSlackToken),
        plugin: () => app.container.resolve(slackToken),
        connections: () => app.container.resolve(connectionsToken),
      }),
    );
    router.route(
      '/',
      wechatRoutes({
        database,
        authenticate,
        authorization,
        accounts,
        publicBasePath: () => app.publicBasePath,
        wechat: () => app.container.resolve(supportWechatToken),
        plugin: () => app.container.resolve(wechatToken),
        connections: () => app.container.resolve(connectionsToken),
      }),
    );
    router.route(
      '/',
      teamsRoutes({
        database,
        authenticate,
        authorization,
        accounts,
        publicBasePath: () => app.publicBasePath,
        publicOrigin: () => app.config.get<string>('app.publicOrigin'),
        teams: () => app.container.resolve(supportTeamsToken),
        plugin: () => app.container.resolve(teamsToken),
        connections: () => app.container.resolve(connectionsToken),
      }),
    );
    router.route(
      '/',
      discordRoutes({
        database,
        authenticate,
        authorization,
        accounts,
        discord: () => app.container.resolve(supportDiscordToken),
        plugin: () => app.container.resolve(discordToken),
        connections: () => app.container.resolve(connectionsToken),
      }),
    );
    router.route(
      '/',
      whatsappRoutes({
        database,
        authenticate,
        authorization,
        accounts,
        publicBasePath: () => app.publicBasePath,
        whatsapp: () => app.container.resolve(supportWhatsappToken),
        plugin: () => app.container.resolve(whatsappToken),
        connections: () => app.container.resolve(connectionsToken),
      }),
    );
    router.route(
      '/',
      imTicketRoutes({
        database,
        authenticate,
        authorization,
        services: () => ({
          feishu: app.container.resolve(supportFeishuToken).channel(),
          slack: app.container.resolve(supportSlackToken).channel(),
          whatsapp: app.container.resolve(supportWhatsappToken).channel(),
          discord: app.container.resolve(supportDiscordToken).channel(),
          teams: app.container.resolve(supportTeamsToken).channel(),
          wechat: app.container.resolve(supportWechatToken).channel(),
        }),
        whatsapp: () => app.container.resolve(supportWhatsappToken),
        wechat: () => app.container.resolve(supportWechatToken).channel(),
      }),
    );
    // The API channel authorizes by the key's company, not by business permissions.
    router.route(
      '/',
      integrationRoutes({
        database,
        runtime,
        appName: app.appName,
        limits: () =>
          app.config.get<SupportApiConfig>('supportApi') ??
          defaultSupportApiLimits,
        // A service account's key is refused everywhere else: these routes alone admit it, and hold it to its company.
        authenticate: app.container
          .resolve(authenticationToken)
          .required({ scopedKeys: true }),
        files: () => app.container.resolve(serverFileRepositoryManagerToken),
      }),
    );
    router.route(
      '/',
      apiClientRoutes({
        database,
        appName: app.appName,
        authenticate,
        authorization,
        accounts,
        keys: () => app.container.resolve(scopedApiKeysToken),
        webhooks: () => app.container.resolve(supportWebhooksToken),
      }),
    );
    router.route(
      '/',
      taskRoutes({
        database,
        runtime,
        appName: app.appName,
        tracking: () => app.container.resolve(supportTaskTrackingToken),
        authenticate,
        authorization,
      }),
    );
    router.route(
      '/',
      approvalRoutes({
        database,
        runtime,
        appName: app.appName,
        authenticate,
        authorization,
      }),
    );
    router.route(
      '/',
      approvalSettingsRoutes(database, authenticate, authorization),
    );
    router.route('/', inboxRoutes(database, authenticate));
    router.route('/', reportRoutes(database, authenticate, authorization));
    router.route(
      '/',
      agentProcessRoutes({
        database,
        authenticate,
        authorization,
        online: () => app.container.resolve(agentsToken).onlineAgent,
        knowledge: () => app.container.resolve(knowledgeToken),
        authz: () => app.container.resolve(authorizationToken),
      }),
    );
    router.route(
      '/',
      ticketAssistantRoutes(
        database,
        authenticate,
        authorization,
        () => app.container.resolve(agentsToken).onlineAgent,
      ),
    );
    router.route(
      '/',
      helpCenterRoutes(database, () => app.container.resolve(knowledgeToken)),
    );
    router.route(
      '/',
      knowledgeSourceRoutes({
        database,
        authenticate,
        authorization,
        knowledge: () => app.container.resolve(knowledgeToken),
        sources: () => app.container.resolve(supportKnowledgeSourcesToken),
      }),
    );
    router.route(
      '/',
      agentRunRoutes(database, authenticate, authorization, () =>
        app.container.resolve(supportAgentsToken),
      ),
    );
    router.route(
      '/',
      evalRunRoutes(
        database,
        authenticate,
        authorization,
        () => app.container.resolve(agentsToken),
        () => app.container.resolve(supportEvalJobsToken),
      ),
    );
    router.route(
      '/',
      ticketLifecycleRoutes(database, runtime, authenticate, authorization),
    );
    // Before the workflow routes: `/workflows/presets` is not a workflow's name.
    router.route(
      '/',
      presetRoutes(
        database,
        parameters,
        app.appName,
        authenticate,
        authorization,
      ),
    );
    router.route(
      '/',
      workflowRoutes(
        database,
        runtime,
        parameters,
        authenticate,
        authorization,
      ),
    );
    // The sidebar's counts, each read through its own list's route above, in-process.
    router.route(
      '/',
      navigationCountRoutes(authenticate, (request, env) =>
        app.fetch(request, env),
      ),
    );
    return router;
  });
