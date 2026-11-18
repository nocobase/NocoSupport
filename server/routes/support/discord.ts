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
  DISCORD_UNREACHABLE,
  DiscordApiError,
  inviteUrl,
} from '../../providers/support-discord/gateway.js';
import {
  DISCORD_APP_ID,
  type SupportDiscordService,
} from '../../providers/support-discord/service.js';
import { DISCORD_SETTINGS } from '../../support/resources.js';
import { parseJson } from '../../support/ticket-rows.js';
import { imGroupRoutes } from './im-groups.js';
import {
  requireSettings,
  str,
  SUPPORT_DOMAIN,
  type SupportEnv,
} from './shared.js';

// Discord in settings: connecting the bot and saying which channel is which company. Its token goes in here and never
// comes back out.

type Row = Record<string, unknown>;

const tags = ['Discord channel'];

const AppInput = z.strictObject({
  botToken: z.string().trim().min(1).max(1024).optional().meta({
    description:
      'The bot token. Required the first time; left out, the saved one stays.',
  }),
  staffRoleIds: z
    .array(z.string().regex(/^\d{17,20}$/))
    .max(50)
    .meta({
      description:
        'Roles your colleagues hold: what they write in a ticket’s thread is an internal note. Empty, everyone counts as the customer.',
    }),
  enabled: z.boolean(),
});
const AppView = z
  .strictObject({
    configured: z.boolean(),
    enabled: z.boolean(),
    botName: z.string().nullable(),
    staffRoleIds: z.array(z.string()),
    inviteUrl: z.string().nullable().meta({
      description: 'The link that adds the bot to a server.',
    }),
    connection: z.object({
      state: z.enum(['off', 'connecting', 'connected', 'error']),
      error: z.string().nullable(),
    }),
  })
  .meta({ ref: 'SupportDiscordApp' });

export interface DiscordRouteDeps {
  database: DatabaseManager;
  authenticate: MiddlewareHandler;
  authorization: MiddlewareHandler;
  accounts: UserAdministrationService;
  discord: () => SupportDiscordService;
}

export function discordRoutes(deps: DiscordRouteDeps): Hono<SupportEnv> {
  const { database, authenticate, authorization, accounts, discord } = deps;
  const root = (): DatabaseConnection => database.connection();
  const routes = new Hono<SupportEnv>();

  const appView = (app: Row | undefined) => ({
    configured: Boolean(app),
    enabled: Boolean(app?.enabled),
    botName: app?.botName ? str(app.botName) : null,
    staffRoleIds: parseJson<string[]>(app?.staffRoleIds) ?? [],
    inviteUrl: app ? inviteUrl(str(app.applicationId)) : null,
    connection: discord().connectionStatus,
  });

  const refused = (error: unknown) => {
    if (!(error instanceof DiscordApiError)) return error;
    if (error.code === DISCORD_UNREACHABLE)
      return new ApiError({
        status: 'FAILED_PRECONDITION',
        reason: 'DISCORD_UNREACHABLE',
        domain: SUPPORT_DOMAIN,
        message: 'Discord could not be reached from this server.',
      });
    return new ApiError({
      status: 'INVALID_ARGUMENT',
      reason: 'DISCORD_TOKEN_REFUSED',
      domain: SUPPORT_DOMAIN,
      message: 'Discord refused this token.',
      metadata: { code: error.code },
    });
  };

  routes.get(
    '/supportDiscord',
    authenticate,
    authorization,
    requireSettings(DISCORD_SETTINGS, 'read'),
    describeRoute({
      tags,
      summary: 'Read the Discord connection',
      operationId: 'getSupportDiscord',
      description:
        'The token is never answered. Requires `support.discord` `read`.',
      responses: { '200': dataResponse(AppView), ...apiErrorResponses },
    }),
    async (c) => c.json({ data: appView(await discord().app()) }),
  );

  routes.put(
    '/supportDiscord',
    authenticate,
    authorization,
    requireSettings(DISCORD_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'Connect the Discord bot',
      operationId: 'setSupportDiscord',
      description:
        'Checks the token with Discord before saving it, then opens the connection. Requires `support.discord` `update`.',
      responses: {
        '200': dataResponse(AppView),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'Discord refused the token (`DISCORD_TOKEN_REFUSED`; `metadata.code` is its own code), could not be reached (`DISCORD_UNREACHABLE`), the bot may not read messages (`DISCORD_INTENT_MISSING`), the token is missing, or the application has no master keys (`DISCORD_SECRETS_NOT_CONFIGURED`).',
        ),
      },
    }),
    apiValidator('json', AppInput),
    async (c) => {
      const input = c.req.valid('json');
      const service = discord();
      if (!service.canSeal)
        throw new ApiError({
          status: 'FAILED_PRECONDITION',
          reason: 'DISCORD_SECRETS_NOT_CONFIGURED',
          domain: SUPPORT_DOMAIN,
          message: 'The application has no master keys to keep the token with.',
        });
      const existing = await service.app();
      if (!input.botToken && !existing)
        throw new ApiError({
          status: 'INVALID_ARGUMENT',
          reason: 'INVALID_INPUT',
          domain: SUPPORT_DOMAIN,
          message: 'Enter the token.',
          fieldViolations: [
            { field: 'botToken', description: 'Enter this token.' },
          ],
        });
      const botToken = input.botToken ?? service.open(str(existing?.botToken));
      let bot: Awaited<
        ReturnType<ReturnType<typeof service.gatewayFor>['bot']>
      >;
      try {
        bot = await service
          .gatewayFor(botToken, str(existing?.botName) || undefined)
          .bot();
      } catch (error) {
        throw refused(error);
      }
      // Discord would close the connection over this; here it can be said what to change.
      if (!bot.readsMessages)
        throw new ApiError({
          status: 'FAILED_PRECONDITION',
          reason: 'DISCORD_INTENT_MISSING',
          domain: SUPPORT_DOMAIN,
          message: 'Turn on the Message Content intent for this bot.',
        });
      const now = new Date();
      // Tickets need someone to have created them: the channel's own account, made once.
      const serviceUserId = existing
        ? str(existing.serviceUserId)
        : (await accounts.createServiceAccount({ name: 'Discord' })).id;
      const values = {
        botToken: service.seal(botToken),
        enabled: input.enabled,
        applicationId: bot.applicationId,
        botUserId: bot.userId,
        botName: bot.name,
        staffRoleIds: input.staffRoleIds,
        serviceUserId,
        updatedAt: now,
      };
      if (existing)
        await root()
          .query.updateTable('supportDiscordApps')
          .set(values)
          .where('id', '=', DISCORD_APP_ID)
          .execute();
      else
        await root()
          .query.insertInto('supportDiscordApps')
          .values({ id: DISCORD_APP_ID, createdAt: now, ...values })
          .execute();
      await service.connect();
      return c.json({ data: appView(await service.app()) });
    },
  );

  routes.delete(
    '/supportDiscord',
    authenticate,
    authorization,
    requireSettings(DISCORD_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'Disconnect the Discord bot',
      operationId: 'deleteSupportDiscord',
      description:
        'Deletes the connection: the bot token, the bot and the staff roles. The groups, their bindings and their tickets stay; nothing is received or sent until it is connected again, which asks for everything anew. Requires `support.discord` `update`.',
      responses: { '200': dataResponse(AppView), ...apiErrorResponses },
    }),
    async (c) => {
      await root().transaction(async (connection) => {
        await connection.query
          .deleteFrom('supportDiscordApps')
          .where('id', '=', DISCORD_APP_ID)
          .execute();
      });
      discord().disconnect();
      return c.json({ data: appView(undefined) });
    },
  );

  routes.route(
    '/',
    imGroupRoutes({
      ...deps,
      base: 'supportDiscord',
      groupChats: true,
      operation: 'SupportDiscord',
      settings: DISCORD_SETTINGS,
      service: discord,
      tag: tags[0],
    }),
  );

  return routes;
}
