import type { UserAdministrationService } from '@nocobase/app-plugin-authentication';
import {
  ApiError,
  apiErrorResponse,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  describeRoute,
} from '@nocobase/app-server/router';
import type {
  ConnectionRecord,
  ConnectionsService,
} from '@nocobase/app-plugin-connections/server';
import {
  DISCORD_UNREACHABLE,
  DiscordApiError,
  inviteUrl,
  type DiscordBotIdentity,
  type DiscordService,
} from '@nocobase/app-plugin-discord/server';
import type { DatabaseManager } from '@nocobase/db';
import { Hono, type MiddlewareHandler } from 'hono';
import { z } from 'zod';

import type { SupportDiscord } from '../../providers/support-discord.js';
import { DISCORD_SETTINGS } from '../../support/resources.js';
import { imGroupRoutes } from './im-groups.js';
import {
  requireSettings,
  str,
  SUPPORT_DOMAIN,
  type SupportEnv,
} from './shared.js';

// Discord in settings: connecting the bot and saying which channel is which company. Its token goes in here and never
// comes back out. The connection is support's row of `connections` (`@nocobase/app-plugin-discord`), so the same
// connection shows on System settings › Connections › All connections too; the service account stays support's.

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
        'Roles your colleagues hold: what they write in a ticket’s thread is a support reply. Empty, everyone counts as the customer.',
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
  discord: () => SupportDiscord;
  plugin: () => DiscordService;
  connections: () => ConnectionsService;
}

export function discordRoutes(deps: DiscordRouteDeps): Hono<SupportEnv> {
  const { authenticate, authorization, accounts, discord } = deps;
  const routes = new Hono<SupportEnv>();

  const appView = (record: ConnectionRecord | undefined) => {
    const identity = record?.identity ?? {};
    const roles = record?.settings.staffRoleIds;
    const applicationId = str(identity.applicationId);
    return {
      configured: Boolean(record),
      enabled: Boolean(record?.enabled),
      botName: record ? str(identity.name) || record.name : null,
      staffRoleIds: Array.isArray(roles) ? roles.map(str) : [],
      inviteUrl: applicationId ? inviteUrl(applicationId) : null,
      connection: discord().channel().connectionStatus,
    };
  };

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
      'x-agent-read-opt-out':
        'Channel and integration settings: administration only, closed to agent credentials.',
      tags,
      summary: 'Read the Discord connection',
      operationId: 'getSupportDiscord',
      description:
        'The token is never answered. Requires `support.discord` `read`.',
      responses: { '200': dataResponse(AppView), ...apiErrorResponses },
    }),
    async (c) => c.json({ data: appView(await discord().record()) }),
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
      const support = discord();
      const connections = deps.connections();
      if (!connections.canSeal)
        throw new ApiError({
          status: 'FAILED_PRECONDITION',
          reason: 'DISCORD_SECRETS_NOT_CONFIGURED',
          domain: SUPPORT_DOMAIN,
          message: 'The application has no master keys to keep the token with.',
        });
      const id = support.connectionId;
      const existing = await support.record();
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
      const botToken =
        input.botToken ?? (await connections.open(id))?.secrets.botToken ?? '';
      let bot: DiscordBotIdentity;
      try {
        bot = await deps.plugin().inspect(botToken, {
          name: existing ? str(existing.identity?.name) || existing.name : null,
        });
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
      // Tickets need someone to have created them: the channel's own account, made once per connection.
      if (!(await support.serviceUserId()))
        await support.setServiceUserId(
          (await accounts.createServiceAccount({ name: 'Discord' })).id,
        );
      const values = {
        name: bot.name,
        enabled: input.enabled,
        settings: { staffRoleIds: input.staffRoleIds },
        ...(input.botToken ? { secrets: { botToken: input.botToken } } : {}),
      };
      // Saving opens the Gateway connection (the connection's `start`).
      if (existing) await connections.update(id, values);
      else
        await connections.create({
          id,
          platform: 'discord',
          ...values,
          secrets: { botToken },
        });
      // The bot as it was just checked: who mentions it, and its invite link.
      await connections.test(id);
      return c.json({ data: appView(await support.record()) });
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
      const support = discord();
      // Removing it closes the Gateway connection (the connection's `stop`); support keeps its id for the next one.
      await deps.connections().remove(support.connectionId);
      support.channel().disconnect();
      await support.setServiceUserId(null);
      return c.json({ data: appView(undefined) });
    },
  );

  routes.route(
    '/',
    imGroupRoutes({
      ...deps,
      base: 'supportDiscord',
      operation: 'SupportDiscord',
      settings: DISCORD_SETTINGS,
      service: () => discord().channel(),
      tag: tags[0],
    }),
  );

  return routes;
}
