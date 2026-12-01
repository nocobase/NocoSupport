import {
  ApiError,
  apiErrorHandler,
  findApiDocumentSchemaProblems,
  findUndeclaredApiRoutes,
  generateApiDocument,
} from '@nocobase/app-server/router';
import { createDatabaseTest } from '@nocobase/app-testing/server';
import { Hono, type MiddlewareHandler } from 'hono';
import { describe, expect } from 'vitest';

import routes from '../../server/routes/index.js';
import { createConnectionsRoutes } from '../../server/routes/connections.js';
import { createService, migrations } from '../helpers/fixtures.js';

const test = createDatabaseTest({ migrations });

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
      resource: { id: string };
      action: string;
    }) => {
      if (resource.id !== 'connections' || !grants.includes(action))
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

function mount(fixture: ReturnType<typeof createService>): Hono {
  const app = new Hono();
  app.onError(apiErrorHandler);
  app.route(
    '/api',
    createConnectionsRoutes({
      authenticate,
      authorization,
      service: fixture.service,
      platforms: fixture.registry,
    }),
  );
  return app;
}

const as = (grants: string, body?: unknown): RequestInit => ({
  headers: {
    'x-test-user': '1',
    'x-test-grants': grants,
    'content-type': 'application/json',
  },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

describe('connections routes', () => {
  test('answer anonymous callers 401 and callers without the grant 403', async ({
    connection,
  }) => {
    const app = mount(createService(connection));
    expect((await app.request('/api/connections')).status).toBe(401);
    expect((await app.request('/api/connections', as(''))).status).toBe(403);
    // Reading does not let anyone change.
    const create = await app.request('/api/connections', {
      method: 'POST',
      ...as('read', { platform: 'fake', name: 'X', settings: { team: 'a' } }),
    });
    expect(create.status).toBe(403);
    expect(
      (await app.request('/api/connections/platforms', as('read'))).status,
    ).toBe(200);
  });

  test('create, read, test, list runs, update and delete without answering secrets', async ({
    connection,
  }) => {
    const app = mount(createService(connection));
    const created = await app.request('/api/connections', {
      method: 'POST',
      ...as('manage', {
        platform: 'fake',
        name: 'Main',
        enabled: true,
        settings: { team: 'a' },
        secrets: { token: 'tok-123' },
      }),
    });
    expect(created.status).toBe(201);
    const text = await created.text();
    expect(text).not.toContain('tok-123');
    const { data } = JSON.parse(text) as {
      data: { id: string; secretsSet: string[] };
    };
    expect(data.secretsSet).toEqual(['token']);

    const list = await app.request(
      '/api/connections?platform=fake',
      as('read'),
    );
    await expect(list.json()).resolves.toMatchObject({
      data: [{ id: data.id, name: 'Main', platformRegistered: true }],
      meta: { total: 1 },
    });

    const tested = await app.request(`/api/connections/${data.id}/test`, {
      method: 'POST',
      ...as('manage'),
    });
    await expect(tested.json()).resolves.toMatchObject({
      data: {
        state: 'succeeded',
        connection: { state: 'ok', identity: { bot: 'bot-of-tok-123' } },
      },
    });
    const runs = await app.request(
      `/api/connections/${data.id}/runs`,
      as('read'),
    );
    await expect(runs.json()).resolves.toMatchObject({
      data: [{ kind: 'test', state: 'succeeded' }],
    });

    const invalid = await app.request(`/api/connections/${data.id}`, {
      method: 'PATCH',
      ...as('manage', { settings: { team: '' } }),
    });
    expect(invalid.status).toBe(400);
    await expect(invalid.json()).resolves.toMatchObject({
      error: { reason: 'INVALID_SETTINGS', domain: 'connections' },
    });
    const unknownField = await app.request(`/api/connections/${data.id}`, {
      method: 'PATCH',
      ...as('manage', { colour: 'red' }),
    });
    expect(unknownField.status).toBe(400);

    const updated = await app.request(`/api/connections/${data.id}`, {
      method: 'PATCH',
      ...as('manage', { name: 'Renamed', secrets: { token: null } }),
    });
    await expect(updated.json()).resolves.toMatchObject({
      data: { name: 'Renamed', secretsSet: [] },
    });

    const removed = await app.request(`/api/connections/${data.id}`, {
      method: 'DELETE',
      ...as('manage'),
    });
    expect(removed.status).toBe(204);
    expect(
      (await app.request(`/api/connections/${data.id}`, as('read'))).status,
    ).toBe(404);
  });

  test('take a verified webhook publicly, store it once and refuse a bad signature', async ({
    connection,
  }) => {
    const fixture = createService(connection);
    const app = mount(fixture);
    const { id } = await fixture.service.create({
      platform: 'fake',
      name: 'Hooks',
      enabled: true,
      settings: { team: 'a' },
      secrets: { signingSecret: 'sig' },
    });
    const deliver = (headers: Record<string, string>) =>
      app.request(`/api/connections/${id}/webhook`, {
        method: 'POST',
        headers: { 'x-signature': 'sig', ...headers },
        body: '{"event":1}',
      });
    expect((await deliver({ 'x-signature': 'bad' })).status).toBe(401);
    const first = await deliver({ 'x-delivery': 'd-1' });
    await expect(first.json()).resolves.toEqual({
      data: { received: true, duplicate: false },
    });
    await expect(
      (await deliver({ 'x-delivery': 'd-1' })).json(),
    ).resolves.toEqual({
      data: { received: true, duplicate: true },
    });
    await expect(
      (await deliver({ 'x-challenge': 'abc' })).json(),
    ).resolves.toEqual({
      challenge: 'abc',
    });
    expect(
      (
        await app.request('/api/connections/unknown/webhook', {
          method: 'POST',
          body: '{}',
        })
      ).status,
    ).toBe(404);
    const stored = await connection.query
      .selectFrom('connectionWebhookEvents')
      .select(['externalId', 'body'])
      .execute();
    expect(stored).toEqual([{ externalId: 'd-1', body: '{"event":1}' }]);
  });

  test('declare every route for the API document', async ({ connection }) => {
    const router = createConnectionsRoutes({
      authenticate,
      authorization,
      service: createService(connection).service,
      platforms: createService(connection).registry,
    });
    expect(findUndeclaredApiRoutes(router)).toEqual([]);
    const document = await generateApiDocument(router, {
      info: { title: 'test', version: '0' },
    });
    expect(findApiDocumentSchemaProblems(document)).toEqual([]);
    expect(JSON.stringify(document)).toContain('connectionsReceiveWebhook');
    expect(routes).toHaveLength(1);
  });
});
