import type { UserAdministrationService } from '@nocobase/app-plugin-authentication';
import type {
  ConnectionRecord,
  ConnectionsService,
} from '@nocobase/app-plugin-connections/server';
import {
  SLACK_UNREACHABLE,
  SlackApiError,
  type SlackBotIdentity,
  type SlackService,
} from '@nocobase/app-plugin-slack/server';
import {
  ApiError,
  apiErrorResponse,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  describeRoute,
} from '@nocobase/app-server/router';
import type { DatabaseManager } from '@nocobase/db';
import { Hono, type MiddlewareHandler } from 'hono';
import { z } from 'zod';

import type { SupportSlack } from '../../providers/support-slack.js';
import { SLACK_SETTINGS } from '../../support/resources.js';
import { imGroupRoutes } from './im-groups.js';
import {
  requireSettings,
  str,
  SUPPORT_DOMAIN,
  type SupportEnv,
} from './shared.js';

// Slack in settings: connecting the app and saying which channel is which company. Its tokens go in here and never come
// back out. The connection is support's row of `connections` (`@nocobase/app-plugin-slack`), so the same connection
// shows on System settings › Connections › All connections too; the service account stays support's.

const tags = ['Slack channel'];

const AppInput = z.strictObject({
  botToken: z.string().trim().min(1).max(1024).optional().meta({
    description:
      'The bot token, `xoxb-`. Required the first time; left out, the saved one stays.',
  }),
  appToken: z.string().trim().min(1).max(1024).optional().meta({
    description:
      'The app-level token with `connections:write`, `xapp-`. Required the first time; left out, the saved one stays.',
  }),
  enabled: z.boolean(),
});
const AppView = z
  .strictObject({
    configured: z.boolean(),
    enabled: z.boolean(),
    botName: z.string().nullable(),
    teamName: z.string().nullable(),
    connection: z.object({
      state: z.enum(['off', 'connecting', 'connected', 'error']),
      error: z.string().nullable(),
    }),
  })
  .meta({ ref: 'SupportSlackApp' });

export interface SlackRouteDeps {
  database: DatabaseManager;
  authenticate: MiddlewareHandler;
  authorization: MiddlewareHandler;
  accounts: UserAdministrationService;
  slack: () => SupportSlack;
  plugin: () => SlackService;
  connections: () => ConnectionsService;
}

export function slackRoutes(deps: SlackRouteDeps): Hono<SupportEnv> {
  const { authenticate, authorization, accounts, slack } = deps;
  const routes = new Hono<SupportEnv>();

  const appView = (record: ConnectionRecord | undefined) => {
    const identity = record?.identity ?? {};
    return {
      configured: Boolean(record),
      enabled: Boolean(record?.enabled),
      botName: record ? str(identity.name) || record.name : null,
      teamName: str(identity.teamName) || null,
      connection: slack().channel().connectionStatus,
    };
  };

  const refused = (error: unknown) => {
    if (!(error instanceof SlackApiError)) return error;
    if (error.code === SLACK_UNREACHABLE)
      return new ApiError({
        status: 'FAILED_PRECONDITION',
        reason: 'SLACK_UNREACHABLE',
        domain: SUPPORT_DOMAIN,
        message: 'Slack could not be reached from this server.',
      });
    return new ApiError({
      status: 'INVALID_ARGUMENT',
      reason: 'SLACK_CREDENTIALS_REFUSED',
      domain: SUPPORT_DOMAIN,
      message: 'Slack refused this token.',
      metadata: { code: error.code, field: error.field ?? 'botToken' },
    });
  };

  routes.get(
    '/supportSlack',
    authenticate,
    authorization,
    requireSettings(SLACK_SETTINGS, 'read'),
    describeRoute({
      'x-agent-read-opt-out':
        'Channel and integration settings: administration only, closed to agent credentials.',
      tags,
      summary: 'Read the Slack connection',
      operationId: 'getSupportSlack',
      description:
        'The tokens are never answered. Requires `support.slack` `read`.',
      responses: { '200': dataResponse(AppView), ...apiErrorResponses },
    }),
    async (c) => c.json({ data: appView(await slack().record()) }),
  );

  routes.put(
    '/supportSlack',
    authenticate,
    authorization,
    requireSettings(SLACK_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'Connect the Slack app',
      operationId: 'setSupportSlack',
      description:
        'Checks both tokens with Slack before saving them, then opens the connection. Requires `support.slack` `update`.',
      responses: {
        '200': dataResponse(AppView),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'Slack refused a token (`SLACK_CREDENTIALS_REFUSED`; `metadata.code` is its own code, `metadata.field` the token), could not be reached (`SLACK_UNREACHABLE`), a token is missing, or the application has no master keys (`SLACK_SECRETS_NOT_CONFIGURED`).',
        ),
      },
    }),
    apiValidator('json', AppInput),
    async (c) => {
      const input = c.req.valid('json');
      const support = slack();
      const connections = deps.connections();
      if (!connections.canSeal)
        throw new ApiError({
          status: 'FAILED_PRECONDITION',
          reason: 'SLACK_SECRETS_NOT_CONFIGURED',
          domain: SUPPORT_DOMAIN,
          message:
            'The application has no master keys to keep the tokens with.',
        });
      const id = support.connectionId;
      const existing = await support.record();
      for (const field of ['botToken', 'appToken'] as const)
        if (!input[field] && !existing)
          throw new ApiError({
            status: 'INVALID_ARGUMENT',
            reason: 'INVALID_INPUT',
            domain: SUPPORT_DOMAIN,
            message: 'Enter both tokens.',
            fieldViolations: [{ field, description: 'Enter this token.' }],
          });
      const saved = existing ? (await connections.open(id))?.secrets : {};
      const botToken = input.botToken ?? saved?.botToken ?? '';
      const appToken = input.appToken ?? saved?.appToken ?? '';
      const identity = existing?.identity ?? {};
      let bot: SlackBotIdentity;
      try {
        bot = await deps.plugin().inspect(
          { botToken, appToken },
          {
            name: existing ? str(identity.name) || existing.name : null,
            teamName: str(identity.teamName) || null,
          },
        );
      } catch (error) {
        throw refused(error);
      }
      // Tickets need someone to have created them: the channel's own account, made once per connection.
      if (!(await support.serviceUserId()))
        await support.setServiceUserId(
          (await accounts.createServiceAccount({ name: 'Slack' })).id,
        );
      const secrets = {
        ...(input.botToken ? { botToken: input.botToken } : {}),
        ...(input.appToken ? { appToken: input.appToken } : {}),
      };
      const values = { name: bot.name, enabled: input.enabled, settings: {} };
      // Saving opens the Socket Mode connection (the connection's `start`).
      if (existing)
        await connections.update(id, {
          ...values,
          ...(Object.keys(secrets).length ? { secrets } : {}),
        });
      else
        await connections.create({
          id,
          platform: 'slack',
          ...values,
          secrets: { botToken, appToken },
        });
      // The bot and workspace as they were just checked: whose mentions count, and who is a colleague.
      await connections.test(id);
      return c.json({ data: appView(await support.record()) });
    },
  );

  routes.delete(
    '/supportSlack',
    authenticate,
    authorization,
    requireSettings(SLACK_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'Disconnect the Slack app',
      operationId: 'deleteSupportSlack',
      description:
        'Deletes the connection: the bot and app tokens, the bot and the workspace it was in. The groups, their bindings and their tickets stay; nothing is received or sent until it is connected again, which asks for everything anew. Requires `support.slack` `update`.',
      responses: { '200': dataResponse(AppView), ...apiErrorResponses },
    }),
    async (c) => {
      const support = slack();
      // Removing it closes the Socket Mode connection (the connection's `stop`); support keeps its id for the next one.
      await support.remove();
      support.channel().disconnect();
      await support.setServiceUserId(null);
      return c.json({ data: appView(undefined) });
    },
  );

  routes.route(
    '/',
    imGroupRoutes({
      ...deps,
      base: 'supportSlack',
      operation: 'SupportSlack',
      settings: SLACK_SETTINGS,
      service: () => slack().channel(),
      tag: tags[0],
    }),
  );

  return routes;
}
