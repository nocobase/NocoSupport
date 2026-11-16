import type { UserAdministrationService } from '@nocobase/app-plugin-authentication';
import {
  ApiError,
  apiErrorResponse,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  describeRoute,
} from '@nocobase/app-server/router';
import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';
import { Hono, type MiddlewareHandler } from 'hono';
import { z } from 'zod';

import {
  SLACK_UNREACHABLE,
  SlackApiError,
} from '../../providers/support-slack/gateway.js';
import {
  SLACK_APP_ID,
  type SupportSlackService,
} from '../../providers/support-slack/service.js';
import { SLACK_SETTINGS } from '../../support/resources.js';
import { imGroupRoutes } from './im-groups.js';
import {
  requireSettings,
  str,
  SUPPORT_DOMAIN,
  type SupportEnv,
} from './shared.js';

// Slack in settings: connecting the app and saying which channel is which company. Its tokens go in here and never come
// back out.

type Row = Record<string, unknown>;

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
  slack: () => SupportSlackService;
}

export function slackRoutes(deps: SlackRouteDeps): Hono<SupportEnv> {
  const { database, authenticate, authorization, accounts, slack } = deps;
  const root = (): DatabaseConnection => database.connection();
  const routes = new Hono<SupportEnv>();

  const appView = (app: Row | undefined) => ({
    configured: Boolean(app),
    enabled: Boolean(app?.enabled),
    botName: app?.botName ? str(app.botName) : null,
    teamName: app?.teamName ? str(app.teamName) : null,
    connection: slack().connectionStatus,
  });

  const refused = (error: unknown, field: 'botToken' | 'appToken') => {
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
      metadata: { code: error.code, field },
    });
  };

  routes.get(
    '/supportSlack',
    authenticate,
    authorization,
    requireSettings(SLACK_SETTINGS, 'read'),
    describeRoute({
      tags,
      summary: 'Read the Slack connection',
      operationId: 'getSupportSlack',
      description:
        'The tokens are never answered. Requires `support.slack` `read`.',
      responses: { '200': dataResponse(AppView), ...apiErrorResponses },
    }),
    async (c) => c.json({ data: appView(await slack().app()) }),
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
      const service = slack();
      if (!service.canSeal)
        throw new ApiError({
          status: 'FAILED_PRECONDITION',
          reason: 'SLACK_SECRETS_NOT_CONFIGURED',
          domain: SUPPORT_DOMAIN,
          message:
            'The application has no master keys to keep the tokens with.',
        });
      const existing = await service.app();
      for (const field of ['botToken', 'appToken'] as const)
        if (!input[field] && !existing)
          throw new ApiError({
            status: 'INVALID_ARGUMENT',
            reason: 'INVALID_INPUT',
            domain: SUPPORT_DOMAIN,
            message: 'Enter both tokens.',
            fieldViolations: [{ field, description: 'Enter this token.' }],
          });
      const botToken = input.botToken ?? service.open(str(existing?.botToken));
      const appToken = input.appToken ?? service.open(str(existing?.appToken));
      const gateway = service.gatewayFor(
        { botToken, appToken },
        existing?.botName ? str(existing.botName) : undefined,
        existing?.teamName ? str(existing.teamName) : undefined,
      );
      let bot: Awaited<ReturnType<typeof gateway.bot>>;
      try {
        bot = await gateway.bot();
      } catch (error) {
        throw refused(error, 'botToken');
      }
      try {
        await gateway.checkAppToken();
      } catch (error) {
        throw refused(error, 'appToken');
      }
      const now = new Date();
      // Tickets need someone to have created them: the channel's own account, made once.
      const serviceUserId = existing
        ? str(existing.serviceUserId)
        : (await accounts.createServiceAccount({ name: 'Slack' })).id;
      const values = {
        botToken: service.seal(botToken),
        appToken: service.seal(appToken),
        enabled: input.enabled,
        botUserId: bot.userId,
        botName: bot.name,
        teamId: bot.teamId,
        teamName: bot.teamName,
        serviceUserId,
        updatedAt: now,
      };
      if (existing)
        await root()
          .query.updateTable('supportSlackApps')
          .set(values)
          .where('id', '=', SLACK_APP_ID)
          .execute();
      else
        await root()
          .query.insertInto('supportSlackApps')
          .values({ id: SLACK_APP_ID, createdAt: now, ...values })
          .execute();
      await service.connect();
      return c.json({ data: appView(await service.app()) });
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
      await root().transaction(async (connection) => {
        await connection.query
          .deleteFrom('supportSlackApps')
          .where('id', '=', SLACK_APP_ID)
          .execute();
      });
      slack().disconnect();
      return c.json({ data: appView(undefined) });
    },
  );

  routes.route(
    '/',
    imGroupRoutes({
      ...deps,
      base: 'supportSlack',
      groupChats: true,
      operation: 'SupportSlack',
      settings: SLACK_SETTINGS,
      service: slack,
      tag: tags[0],
    }),
  );

  return routes;
}
