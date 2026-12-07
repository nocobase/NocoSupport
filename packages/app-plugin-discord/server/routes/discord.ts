import type { AuthorizationEnv } from '@nocobase/app-plugin-authorization/server';
import {
  ApiError,
  apiErrorResponse,
  apiErrorResponses,
  apiValidator,
  describeRoute,
  listResponse,
} from '@nocobase/app-server/router';
import { Hono, type MiddlewareHandler } from 'hono';
import { createMiddleware } from 'hono/factory';

import { DISCORD_DOMAIN } from '../constants.js';
import { isDiscordError } from '../errors.js';
import { DiscordApiError } from '../gateway.js';
import type { DiscordService } from '../tokens.js';
import { ConnectionParams, DiscordPostableServerSchema } from './schemas.js';

export interface DiscordRoutesOptions {
  /** The session check: `Auth.required()`. */
  readonly authenticate: MiddlewareHandler;
  /** The authorization middleware, which sets `authz` on the context. */
  readonly authorization: MiddlewareHandler;
  readonly service: () => Pick<DiscordService, 'postableChannels'>;
}

/**
 * The Connections settings item. The channels a connection can post in are what the connection reaches, so whoever may
 * see connections may list them.
 */
const CONNECTIONS_SETTINGS = 'connections';
const tags = ['Discord'];

/** Maps the service's refusals to API errors; anything else is a server failure. */
function apiError(error: unknown): unknown {
  if (isDiscordError(error))
    return new ApiError({
      status:
        error.code === 'CONNECTION_NOT_FOUND'
          ? 'NOT_FOUND'
          : 'FAILED_PRECONDITION',
      reason: error.code,
      domain: DISCORD_DOMAIN,
      message: error.message,
    });
  if (error instanceof DiscordApiError)
    return new ApiError({
      status: 'UNAVAILABLE',
      reason: 'DISCORD_UNAVAILABLE',
      domain: DISCORD_DOMAIN,
      message: `Discord refused or could not be reached (${error.code}).`,
    });
  return error;
}

/** What a bot connection reaches, for a business that lets people choose where its notifications go. */
export function createDiscordRoutes(
  options: DiscordRoutesOptions,
): Hono<AuthorizationEnv> {
  const { authenticate, authorization, service } = options;
  const routes = new Hono<AuthorizationEnv>();
  const canRead = createMiddleware<AuthorizationEnv>(async (context, next) => {
    await context.get('authz').require({
      resource: { type: 'settings', id: CONNECTIONS_SETTINGS },
      action: 'read',
    });
    await next();
  });

  routes.get(
    '/discord/connections/:connectionId/channels',
    authenticate,
    authorization,
    canRead,
    describeRoute({
      tags,
      summary: 'List the channels a Discord bot can post in',
      operationId: 'discordListPostableChannels',
      description:
        'The text and announcement channels of each server the bot is in where it may see the channel, send messages and embed links, grouped by server; a server with none is left out. The connection must have `notifications` switched on. Requires the `connections` settings item `read`.',
      responses: {
        '200': listResponse(DiscordPostableServerSchema),
        '400': apiErrorResponse(
          400,
          'When the connection has notifications switched off (`NOTIFICATIONS_OFF`) or no bot token (`BOT_TOKEN_MISSING`).',
        ),
        '404': apiErrorResponse(404),
        '503': apiErrorResponse(
          503,
          'When Discord refuses or cannot be reached.',
        ),
        ...apiErrorResponses,
      },
    }),
    apiValidator('param', ConnectionParams),
    async (context) => {
      const { connectionId } = context.req.valid('param');
      try {
        const data = await service().postableChannels(connectionId);
        return context.json({ data, meta: { total: data.length } });
      } catch (error) {
        throw apiError(error);
      }
    },
  );

  return routes;
}
