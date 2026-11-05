import { randomUUID } from 'node:crypto';

import {
  ApiKeyRequestError,
  type ScopedApiKeys,
} from '@nocobase/app-plugin-api-keys/server';
import type { UserAdministrationService } from '@nocobase/app-plugin-authentication';
import {
  ApiError,
  apiErrorResponse,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  describeRoute,
  emptyResponse,
  executeIdempotentMutation,
} from '@nocobase/app-server/router';
import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';
import { Hono, type MiddlewareHandler } from 'hono';
import { z } from 'zod';

import { API_CLIENTS_SETTINGS } from '../../support/resources.js';
import { toDate } from '../../support/ticket-rows.js';
import {
  requireSettings,
  Search,
  str,
  SUPPORT_DOMAIN,
  userIdOf,
  type SupportEnv,
} from './shared.js';
import { IdempotencyHeader } from './ticket-schemas.js';

// API access in settings: which external systems may call the API for which company. Each has a service account of its
// own that holds its one key, so a key is never a person's and revoking one touches nothing else. The secret is answered
// once and never stored, so it stays out of the idempotent result: a replay says the access exists, without a secret.

type Row = Record<string, unknown>;

const tags = ['API access'];
const iso = (value: unknown): string | null =>
  toDate(value)?.toISOString() ?? null;

const Params = z.object({ clientId: z.string().min(1).max(64) });
const CreateInput = z.strictObject({
  name: z.string().trim().min(1).max(100),
  companyId: z.string().min(1).max(64),
});
const ApiClient = z
  .strictObject({
    id: z.string(),
    name: z.string(),
    company: z.object({ id: z.string(), name: z.string() }),
    keyStart: z.string().nullable().meta({
      description: 'The first characters of the key, to recognize it.',
    }),
    lastUsedAt: z.string().nullable(),
    createdAt: z.string(),
    revokedAt: z.string().nullable(),
  })
  .meta({ ref: 'SupportApiClient' });
const IssuedClient = z
  .strictObject({
    client: ApiClient,
    secret: z.string().nullable().meta({
      description:
        'The key, shown this once. Null when a repeated request found the access already created: rotate it for a new key.',
    }),
  })
  .meta({ ref: 'SupportApiClientIssued' });

const notFound = () =>
  new ApiError({
    status: 'NOT_FOUND',
    reason: 'API_CLIENT_NOT_FOUND',
    domain: SUPPORT_DOMAIN,
    message: 'The API access does not exist.',
  });

export interface ApiClientRouteDeps {
  database: DatabaseManager;
  appName: string;
  authenticate: MiddlewareHandler;
  authorization: MiddlewareHandler;
  accounts: UserAdministrationService;
  /** Resolved on first use: the service of the API keys plugin. */
  keys: () => ScopedApiKeys;
}

export function apiClientRoutes(deps: ApiClientRouteDeps): Hono<SupportEnv> {
  const { database, authenticate, authorization, accounts, keys } = deps;
  const root = (): DatabaseConnection => database.connection();
  const routes = new Hono<SupportEnv>();

  const view = async (row: Row) => {
    const [company, key] = await Promise.all([
      root()
        .query.selectFrom('companies')
        .select(['id', 'name'])
        .where('id', '=', str(row.companyId))
        .executeTakeFirst(),
      row.keyId && !row.revokedAt
        ? keys()
            .get(str(row.serviceUserId), str(row.keyId))
            .catch((error: unknown) => {
              if (error instanceof ApiKeyRequestError) return null;
              throw error;
            })
        : null,
    ]);
    return {
      id: str(row.id),
      name: str(row.name),
      company: { id: str(row.companyId), name: str(company?.name) },
      keyStart: key?.start ?? null,
      lastUsedAt: key?.lastUsedAt ?? null,
      createdAt: iso(row.createdAt) ?? '',
      revokedAt: iso(row.revokedAt),
    };
  };

  const read = async (clientId: string): Promise<Row> => {
    const row = await root()
      .query.selectFrom('supportApiClients')
      .selectAll()
      .where('id', '=', clientId)
      .executeTakeFirst();
    if (!row) throw notFound();
    return row;
  };

  /** Issues the client's key, or a new value for the one it has: the old value stops at once. */
  const issue = async (row: Row, actorId: string): Promise<string> => {
    const userId = str(row.serviceUserId);
    if (row.keyId) return (await keys().rotate(userId, str(row.keyId))).secret;
    const { key, secret } = await keys().create(
      userId,
      { name: str(row.name), expiresInDays: null, scope: null },
      await keys().identityOf(actorId),
    );
    await root()
      .query.updateTable('supportApiClients')
      .set({ keyId: key.id, updatedAt: new Date() })
      .where('id', '=', str(row.id))
      .execute();
    return secret;
  };

  routes.get(
    '/supportApiClients',
    authenticate,
    authorization,
    requireSettings(API_CLIENTS_SETTINGS, 'read'),
    describeRoute({
      tags,
      summary: 'List API access',
      operationId: 'listSupportApiClients',
      description:
        'A bounded configuration list, newest first, revoked access included. Requires `support.apiClients` `read`.',
      responses: {
        '200': dataResponse(z.array(ApiClient)),
        ...apiErrorResponses,
      },
    }),
    async (c) => {
      const rows = await root()
        .query.selectFrom('supportApiClients')
        .selectAll()
        .orderBy('createdAt', 'desc')
        .orderBy('id', 'asc')
        .execute();
      return c.json({
        data: await Promise.all(rows.map(view)),
        meta: { total: rows.length },
      });
    },
  );

  routes.get(
    '/supportApiClients/companyOptions',
    authenticate,
    authorization,
    requireSettings(API_CLIENTS_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'List companies to give API access for',
      operationId: 'listSupportApiClientCompanyOptions',
      description:
        'One short page of active companies, by name. Requires `support.apiClients` `update`.',
      responses: {
        '200': dataResponse(
          z.array(z.object({ id: z.string(), name: z.string() })),
        ),
        ...apiErrorResponses,
      },
    }),
    apiValidator('query', z.object({ q: Search })),
    async (c) => {
      const { q } = c.req.valid('query');
      let query = root()
        .query.selectFrom('companies')
        .select(['id', 'name'])
        .where('status', '=', 'active');
      if (q) query = query.where('name', 'like', `%${q}%`);
      const rows = await query.orderBy('name', 'asc').limit(20).execute();
      return c.json({
        data: rows.map((row) => ({ id: str(row.id), name: str(row.name) })),
        meta: { total: rows.length },
      });
    },
  );

  routes.post(
    '/supportApiClients',
    authenticate,
    authorization,
    requireSettings(API_CLIENTS_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'Give a system API access',
      operationId: 'createSupportApiClient',
      description:
        'Creates the access for one active company and answers its key, once. Requires `support.apiClients` `update`.',
      responses: {
        '201': dataResponse(IssuedClient),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'The company does not exist or is not active (`API_CLIENT_COMPANY_INVALID`).',
        ),
      },
    }),
    apiValidator('header', IdempotencyHeader),
    apiValidator('json', CreateInput),
    async (c) => {
      const input = c.req.valid('json');
      const actorId = userIdOf(c);
      const result = await executeIdempotentMutation({
        connection: root(),
        key: c.req.valid('header')['idempotency-key'],
        principal: `${deps.appName}:${actorId}`,
        operation: 'supportApiClients:create',
        input,
        authorize: () => undefined,
        authorizeReplay: async () => undefined,
        execute: async (connection) => {
          const company = await connection.query
            .selectFrom('companies')
            .select('status')
            .where('id', '=', input.companyId)
            .executeTakeFirst();
          if (company?.status !== 'active')
            throw new ApiError({
              status: 'INVALID_ARGUMENT',
              reason: 'API_CLIENT_COMPANY_INVALID',
              domain: SUPPORT_DOMAIN,
              message: 'Choose an active company.',
              fieldViolations: [
                {
                  field: 'companyId',
                  reason: 'API_CLIENT_COMPANY_INVALID',
                  description: 'Choose an active company.',
                },
              ],
            });
          const account = await accounts
            .withConnection(connection)
            .createServiceAccount({ name: input.name });
          const id = randomUUID();
          const now = new Date();
          await connection.query
            .insertInto('supportApiClients')
            .values({
              id,
              name: input.name,
              companyId: input.companyId,
              serviceUserId: account.id,
              keyId: null,
              revokedAt: null,
              createdById: actorId,
              createdAt: now,
              updatedAt: now,
            })
            .execute();
          return { id };
        },
      });
      c.header('Idempotency-Replayed', String(result.replayed));
      const row = await read(result.data.id);
      const secret = result.replayed ? null : await issue(row, actorId);
      return c.json(
        { data: { client: await view(await read(result.data.id)), secret } },
        201,
      );
    },
  );

  routes.post(
    '/supportApiClients/:clientId/rotate',
    authenticate,
    authorization,
    requireSettings(API_CLIENTS_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'Replace an access’s key',
      operationId: 'rotateSupportApiClient',
      description:
        'Answers a new key, once; the old value stops at once. Requires `support.apiClients` `update`.',
      responses: {
        '200': dataResponse(IssuedClient),
        ...apiErrorResponses,
        '404': apiErrorResponse(404),
        '400': apiErrorResponse(
          400,
          'The access was revoked (`API_CLIENT_REVOKED`).',
        ),
      },
    }),
    apiValidator('param', Params),
    async (c) => {
      const { clientId } = c.req.valid('param');
      const row = await read(clientId);
      if (row.revokedAt)
        throw new ApiError({
          status: 'FAILED_PRECONDITION',
          reason: 'API_CLIENT_REVOKED',
          domain: SUPPORT_DOMAIN,
          message: 'The API access was revoked.',
        });
      const secret = await issue(row, userIdOf(c));
      return c.json({
        data: { client: await view(await read(clientId)), secret },
      });
    },
  );

  routes.delete(
    '/supportApiClients/:clientId',
    authenticate,
    authorization,
    requireSettings(API_CLIENTS_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'Revoke API access',
      operationId: 'revokeSupportApiClient',
      description:
        'The key stops at once and for good; the row stays as a record, and the tickets it created stay. Repeating it changes nothing. Requires `support.apiClients` `update`.',
      responses: {
        '204': emptyResponse('The access is revoked.'),
        ...apiErrorResponses,
        '404': apiErrorResponse(404),
      },
    }),
    apiValidator('param', Params),
    async (c) => {
      const row = await read(c.req.valid('param').clientId);
      if (row.revokedAt) return c.body(null, 204);
      // First the key: whatever fails after this leaves access that no longer works, never a key that does.
      await keys().revokeAll(str(row.serviceUserId));
      const now = new Date();
      await root()
        .query.updateTable('supportApiClients')
        .set({ revokedAt: now, updatedAt: now })
        .where('id', '=', str(row.id))
        .execute();
      await accounts.disable(str(row.serviceUserId));
      return c.body(null, 204);
    },
  );

  return routes;
}
