import {
  ApiError,
  apiErrorHandler,
  findApiDocumentSchemaProblems,
  findUndeclaredApiRoutes,
  generateApiDocument,
} from '@nocobase/app-server/router';
import { Hono, type MiddlewareHandler } from 'hono';
import { describe, expect, it } from 'vitest';

import { DiscordError } from '../../server/errors.js';
import { DiscordApiError } from '../../server/gateway.js';
import routes from '../../server/routes/index.js';
import { createDiscordRoutes } from '../../server/routes/discord.js';

// The route that lists where a bot connection can post, behind the `connections` settings item `read`.

// Stand-ins for the authentication and authorization plugins: `x-test-user` signs in, and `x-test-grants` lists the
// `connections` settings actions the caller holds.
const authenticate: MiddlewareHandler = async (context, next) => {
  if (!context.req.header('x-test-user'))
    throw new ApiError({
      status: 'UNAUTHENTICATED',
      reason: 'UNAUTHENTICATED',
      domain: 'app',
      message: 'Sign in.',
    });
  await next();
};
const authorization: MiddlewareHandler = async (context, next) => {
  const grants = (context.req.header('x-test-grants') ?? '').split(',');
  context.set('authz', {
    require: ({
      resource,
      action,
    }: {
      resource: { type: string; id: string };
      action: string;
    }) => {
      if (
        resource.type !== 'settings' ||
        resource.id !== 'connections' ||
        !grants.includes(action)
      )
        throw new ApiError({
          status: 'PERMISSION_DENIED',
          reason: 'AUTHORIZATION_DENIED',
          domain: 'authorization',
          message: 'Denied.',
        });
      return Promise.resolve();
    },
  } as never);
  await next();
};

const SERVERS = [
  {
    serverId: '100000000000000006',
    serverName: 'Acme server',
    channels: [{ id: '100000000000000031', name: 'releases' }],
  },
];

function mount(): Hono {
  const app = new Hono();
  app.onError(apiErrorHandler);
  app.route(
    '/api',
    createDiscordRoutes({
      authenticate,
      authorization,
      service: () => ({
        postableChannels: (connectionId: string) => {
          if (connectionId === 'off')
            return Promise.reject(
              new DiscordError('NOTIFICATIONS_OFF', 'Switch it on.'),
            );
          if (connectionId === 'down')
            return Promise.reject(
              new DiscordApiError('UNREACHABLE', 'fetch failed'),
            );
          if (connectionId !== 'bot')
            return Promise.reject(
              new DiscordError('CONNECTION_NOT_FOUND', 'No such connection.'),
            );
          return Promise.resolve(SERVERS);
        },
      }),
    }),
  );
  return app;
}

const as = (grants: string): RequestInit => ({
  headers: { 'x-test-user': '1', 'x-test-grants': grants },
});
const path = (connectionId: string) =>
  `/api/discord/connections/${connectionId}/channels`;

describe('GET /api/discord/connections/{connectionId}/channels', () => {
  it('answers the channels to whoever may read connections', async () => {
    const response = await mount().request(path('bot'), as('read'));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      data: SERVERS,
      meta: { total: 1 },
    });
  });

  it('refuses without a session and without the read grant', async () => {
    const app = mount();
    expect((await app.request(path('bot'))).status).toBe(401);
    expect((await app.request(path('bot'), as(''))).status).toBe(403);
  });

  it('refuses a connection with notifications off, one that is not there, and says when Discord cannot be asked', async () => {
    const app = mount();
    const off = await app.request(path('off'), as('read'));
    expect(off.status).toBe(400);
    expect(await off.json()).toMatchObject({
      error: { reason: 'NOTIFICATIONS_OFF', domain: 'discord' },
    });
    expect((await app.request(path('missing'), as('read'))).status).toBe(404);
    expect((await app.request(path('down'), as('read'))).status).toBe(503);
  });

  it('declares itself for the API document', async () => {
    const router = mount();
    expect(findUndeclaredApiRoutes(router)).toEqual([]);
    const document = await generateApiDocument(router, {
      info: { title: 'test', version: '0' },
    });
    expect(findApiDocumentSchemaProblems(document)).toEqual([]);
    expect(routes).toHaveLength(1);
  });
});
