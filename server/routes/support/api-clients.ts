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
  listResponse,
} from '@nocobase/app-server/router';
import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';
import { apiAccessKeysChanged } from '../../support/api-limits.js';
import { companyLogos } from '../../support/files.js';
import { CompanyLogo, CompanySummary } from './schemas.js';
import { Hono, type MiddlewareHandler } from 'hono';
import { z } from 'zod';

import {
  newWebhookSecret,
  nextAttemptOf,
  type SupportWebhookService,
} from '../../providers/support-webhooks/service.js';
import { targetProblem } from '../../providers/support-webhooks/target.js';
import { API_CLIENTS_SETTINGS } from '../../support/resources.js';
import { WEBHOOK_EVENTS } from '../../support/webhook-events.js';
import { parseJson, toDate } from '../../support/ticket-rows.js';
import {
  ListMeta,
  Page,
  PageSize,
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
const WebhookView = z
  .strictObject({
    url: z.string(),
    events: z.array(z.enum(WEBHOOK_EVENTS)),
    enabled: z.boolean(),
    lastDelivery: z
      .object({
        state: z.string(),
        at: z.string(),
        error: z.string().nullable(),
      })
      .nullable()
      .meta({ description: 'The latest finished or scheduled delivery.' }),
  })
  .meta({ ref: 'SupportApiClientWebhook' });
const ApiClient = z
  .strictObject({
    id: z.string(),
    name: z.string(),
    company: z.object({
      id: z.string(),
      name: z.string(),
      logo: CompanyLogo.nullable(),
    }),
    keyStart: z.string().nullable().meta({
      description: 'The first characters of the key, to recognize it.',
    }),
    lastUsedAt: z.string().nullable(),
    createdAt: z.string(),
    revokedAt: z.string().nullable(),
    webhook: WebhookView.nullable(),
    lastRefusal: z
      .object({
        at: z.string(),
        operation: z.string().meta({
          description:
            'What the request tried: `createTicket`, `createMessage`, `uploadFile` or `read`.',
        }),
        status: z.number().int(),
        reason: z.string(),
        field: z.string().nullable(),
      })
      .nullable()
      .meta({
        description:
          'The latest request of this access the API refused: why, and the field it concerned. Never what was sent.',
      }),
  })
  .meta({ ref: 'SupportApiClient' });
const WebhookParams = z.object({
  clientId: z.string().min(1).max(64),
  deliveryId: z.string().min(1).max(64),
});
const WebhookInput = z.strictObject({
  url: z.string().trim().min(1).max(2048),
  events: z.array(z.enum(WEBHOOK_EVENTS)).min(1),
  enabled: z.boolean(),
});
const WebhookSaved = z
  .strictObject({
    client: ApiClient,
    secret: z.string().nullable().meta({
      description:
        'The signing secret, shown this once: when the webhook is first saved, or when it is replaced. Null otherwise.',
    }),
  })
  .meta({ ref: 'SupportApiClientWebhookSaved' });
const AttemptResult = z
  .strictObject({
    delivered: z.boolean(),
    statusCode: z.number().int().nullable(),
    error: z.string().nullable(),
  })
  .meta({ ref: 'SupportWebhookAttemptResult' });
const Delivery = z
  .strictObject({
    id: z.string(),
    event: z.string(),
    state: z.enum([
      'pending',
      'delivering',
      'delivered',
      'failed',
      'cancelled',
    ]),
    ticketId: z.string().nullable(),
    attempts: z.number().int(),
    nextAttemptAt: z.string().nullable(),
    statusCode: z.number().int().nullable(),
    error: z.string().nullable(),
    createdAt: z.string(),
    deliveredAt: z.string().nullable(),
  })
  .meta({ ref: 'SupportWebhookDelivery' });
const DeliveriesQuery = z.object({ page: Page, pageSize: PageSize });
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
  webhooks: () => SupportWebhookService;
}

export function apiClientRoutes(deps: ApiClientRouteDeps): Hono<SupportEnv> {
  const { database, authenticate, authorization, accounts, keys, webhooks } =
    deps;
  const root = (): DatabaseConnection => database.connection();
  const routes = new Hono<SupportEnv>();

  const webhookView = async (row: Row) => {
    if (!row.webhookUrl) return null;
    const last = await root()
      .query.selectFrom('supportWebhookDeliveries')
      .select(['state', 'createdAt', 'lastError'])
      .where('clientId', '=', str(row.id))
      .orderBy('createdAt', 'desc')
      .orderBy('id', 'desc')
      .limit(1)
      .executeTakeFirst();
    const events = parseJson<unknown>(row.webhookEvents);
    return {
      url: str(row.webhookUrl),
      events: (Array.isArray(events)
        ? events
        : []) as (typeof WEBHOOK_EVENTS)[number][],
      enabled: Boolean(row.webhookEnabled),
      lastDelivery: last
        ? {
            state: str(last.state),
            at: iso(last.createdAt) ?? '',
            error: last.lastError ? str(last.lastError) : null,
          }
        : null,
    };
  };

  const view = async (row: Row) => {
    const [company, key, webhook, refusal, created] = await Promise.all([
      root()
        .query.selectFrom('companies')
        .select(['id', 'name', 'logoFileId'])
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
      webhookView(row),
      root()
        .query.selectFrom('supportApiRefusals')
        .selectAll()
        .where('clientId', '=', str(row.id))
        .orderBy('at', 'desc')
        .orderBy('id', 'desc')
        .executeTakeFirst(),
      // The last ticket it created: it called then, whatever its key remembers.
      root()
        .query.selectFrom('tickets')
        .select('createdAt')
        .where('createdById', '=', str(row.serviceUserId))
        .where('source', '=', 'api')
        .orderBy('createdAt', 'desc')
        .executeTakeFirst(),
    ]);
    // When it last called: what its key recorded, or the last ticket it created when that is later or the key has no
    // record, as with a key issued anew and an access the demo dataset wrote.
    const lastUsedAt =
      [key?.lastUsedAt ?? null, iso(created?.createdAt)]
        .filter((at): at is string => Boolean(at))
        .sort()
        .at(-1) ?? null;
    // With its logo, as every list that names a company shows one.
    const logos = company ? await companyLogos(root(), [company]) : null;
    return {
      id: str(row.id),
      name: str(row.name),
      company: {
        id: str(row.companyId),
        name: str(company?.name),
        logo: logos?.get(str(row.companyId)) ?? null,
      },
      keyStart: key?.start ?? null,
      lastUsedAt,
      createdAt: iso(row.createdAt) ?? '',
      revokedAt: iso(row.revokedAt),
      webhook,
      lastRefusal: refusal
        ? {
            at: iso(refusal.at) ?? '',
            operation: str(refusal.operation),
            status: Number(refusal.status),
            reason: str(refusal.reason),
            field: refusal.field ? str(refusal.field) : null,
          }
        : null,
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

  /** The access a webhook belongs to, which must not have been revoked. */
  const standing = async (clientId: string): Promise<Row> => {
    const row = await read(clientId);
    if (row.revokedAt)
      throw new ApiError({
        status: 'FAILED_PRECONDITION',
        reason: 'API_CLIENT_REVOKED',
        domain: SUPPORT_DOMAIN,
        message: 'The API access was revoked.',
      });
    return row;
  };

  /** Keeps a new signing secret for an access, which only its seal can read, and answers it. */
  const secretFor = (clientId: string) => {
    if (!webhooks().canSeal)
      throw new ApiError({
        status: 'FAILED_PRECONDITION',
        reason: 'WEBHOOK_SECRETS_NOT_CONFIGURED',
        domain: SUPPORT_DOMAIN,
        message: 'The application has no master keys to keep the secret with.',
      });
    const secret = newWebhookSecret();
    return { secret, sealed: webhooks().seal(clientId, secret) };
  };

  /** Issues the client's key, or a new value for the one it has: the old value stops at once. */
  const issue = async (row: Row, actorId: string): Promise<string> => {
    try {
      return await issueKey(row, actorId);
    } finally {
      // Addresses held over their failed-key quota recognize the new value, and no longer the old one.
      apiAccessKeysChanged();
    }
  };

  const issueKey = async (row: Row, actorId: string): Promise<string> => {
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
      'x-agent-read-opt-out':
        'API channel clients and keys: administration only, closed to agent credentials.',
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
      'x-agent-read-opt-out':
        'API channel clients and keys: administration only, closed to agent credentials.',
      tags,
      summary: 'List companies to give API access for',
      operationId: 'listSupportApiClientCompanyOptions',
      description:
        'One short page of active companies, by name. Requires `support.apiClients` `update`.',
      responses: {
        '200': dataResponse(
          CompanySummary.pick({ id: true, name: true, logo: true }).array(),
        ),
        ...apiErrorResponses,
      },
    }),
    apiValidator('query', z.object({ q: Search })),
    async (c) => {
      const { q } = c.req.valid('query');
      let query = root()
        .query.selectFrom('companies')
        .select(['id', 'name', 'logoFileId'])
        .where('status', '=', 'active');
      // Lower-cased on both sides: LIKE ignores case on SQLite and MySQL but not on PostgreSQL.
      if (q)
        query = query.where((eb) =>
          eb(eb.fn.lower('name'), 'like', `%${q.toLowerCase()}%`),
        );
      const rows = await query.orderBy('name', 'asc').limit(20).execute();
      // With its logo, as every company picker shows one.
      const logos = await companyLogos(root(), rows);
      return c.json({
        data: rows.map((row) => ({
          id: str(row.id),
          name: str(row.name),
          logo: logos.get(str(row.id)) ?? null,
        })),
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
      c.header('Cache-Control', 'private, no-store');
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
      const row = await standing(clientId);
      const secret = await issue(row, userIdOf(c));
      c.header('Cache-Control', 'private, no-store');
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
      apiAccessKeysChanged();
      await accounts.disable(str(row.serviceUserId));
      await webhooks().cancelPending(str(row.id));
      return c.body(null, 204);
    },
  );

  routes.delete(
    '/supportApiClients/:clientId/record',
    authenticate,
    authorization,
    requireSettings(API_CLIENTS_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'Delete a revoked access',
      operationId: 'deleteSupportApiClient',
      description:
        'Deletes the record of access that was revoked, with its delivery log and what the API refused of it. The tickets it created stay, no longer naming it. Access that stands is revoked first. Requires `support.apiClients` `update`.',
      responses: {
        '204': emptyResponse('The record is deleted.'),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'The access still stands (`API_CLIENT_NOT_REVOKED`): revoke it first.',
        ),
        '404': apiErrorResponse(404),
      },
    }),
    apiValidator('param', Params),
    async (c) => {
      const row = await read(c.req.valid('param').clientId);
      if (!row.revokedAt)
        throw new ApiError({
          status: 'FAILED_PRECONDITION',
          reason: 'API_CLIENT_NOT_REVOKED',
          domain: SUPPORT_DOMAIN,
          message: 'Revoke the API access before deleting it.',
        });
      // What refers to it first; its service account stays, disabled, since its tickets name it as who created them.
      await root().transaction(async (connection) => {
        for (const table of [
          'supportWebhookDeliveries',
          'supportApiRefusals',
        ] as const)
          await connection.query
            .deleteFrom(table)
            .where('clientId', '=', str(row.id))
            .execute();
        await connection.query
          .deleteFrom('supportApiClients')
          .where('id', '=', str(row.id))
          .execute();
      });
      return c.body(null, 204);
    },
  );

  routes.put(
    '/supportApiClients/:clientId/webhook',
    authenticate,
    authorization,
    requireSettings(API_CLIENTS_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'Set where an access is told about changes',
      operationId: 'setSupportApiClientWebhook',
      description:
        'The first save answers the signing secret, once. Turning it off or narrowing the events drops what was still owed for them. Requires `support.apiClients` `update`.',
      responses: {
        '200': dataResponse(WebhookSaved),
        ...apiErrorResponses,
        '404': apiErrorResponse(404),
        '400': apiErrorResponse(
          400,
          'The URL is not one to send to (`WEBHOOK_URL_INVALID`), the access was revoked (`API_CLIENT_REVOKED`), or the application has no master keys (`WEBHOOK_SECRETS_NOT_CONFIGURED`).',
        ),
      },
    }),
    apiValidator('param', Params),
    apiValidator('json', WebhookInput),
    async (c) => {
      const { clientId } = c.req.valid('param');
      const input = c.req.valid('json');
      const row = await standing(clientId);
      const problem = targetProblem(input.url, webhooks().allowPrivateTargets);
      if (problem)
        throw new ApiError({
          status: 'INVALID_ARGUMENT',
          reason: 'WEBHOOK_URL_INVALID',
          domain: SUPPORT_DOMAIN,
          message: 'This URL cannot receive webhooks.',
          metadata: { problem },
          fieldViolations: [
            {
              field: 'url',
              reason: problem,
              description: 'This URL cannot receive webhooks.',
            },
          ],
        });
      const issued = row.webhookSecret ? null : secretFor(clientId);
      await root().transaction(async (connection) => {
        await connection.query
          .updateTable('supportApiClients')
          .set({
            webhookUrl: input.url,
            webhookEvents: input.events,
            webhookEnabled: input.enabled,
            ...(issued ? { webhookSecret: issued.sealed } : {}),
            updatedAt: new Date(),
          })
          .where('id', '=', clientId)
          .execute();
        const unsubscribed = input.enabled
          ? WEBHOOK_EVENTS.filter((event) => !input.events.includes(event))
          : undefined;
        await webhooks().cancelPending(clientId, connection, unsubscribed);
      });
      c.header('Cache-Control', 'private, no-store');
      return c.json({
        data: {
          client: await view(await read(clientId)),
          secret: issued?.secret ?? null,
        },
      });
    },
  );

  routes.delete(
    '/supportApiClients/:clientId/webhook',
    authenticate,
    authorization,
    requireSettings(API_CLIENTS_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'Remove an access’s webhook',
      operationId: 'removeSupportApiClientWebhook',
      description:
        'The URL and secret go, and what was still owed is dropped; the delivery log stays. Repeating it changes nothing. Requires `support.apiClients` `update`.',
      responses: {
        '204': emptyResponse('The webhook is removed.'),
        ...apiErrorResponses,
        '404': apiErrorResponse(404),
      },
    }),
    apiValidator('param', Params),
    async (c) => {
      const { clientId } = c.req.valid('param');
      await read(clientId);
      await root()
        .query.updateTable('supportApiClients')
        .set({
          webhookUrl: null,
          webhookSecret: null,
          webhookEvents: null,
          webhookEnabled: false,
          updatedAt: new Date(),
        })
        .where('id', '=', clientId)
        .execute();
      await webhooks().cancelPending(clientId);
      return c.body(null, 204);
    },
  );

  routes.post(
    '/supportApiClients/:clientId/webhook/rotateSecret',
    authenticate,
    authorization,
    requireSettings(API_CLIENTS_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'Replace a webhook’s signing secret',
      operationId: 'rotateSupportApiClientWebhookSecret',
      description:
        'Answers the new secret, once; deliveries are signed with it from now on. Requires `support.apiClients` `update`.',
      responses: {
        '200': dataResponse(WebhookSaved),
        ...apiErrorResponses,
        '404': apiErrorResponse(404),
        '400': apiErrorResponse(
          400,
          'No webhook is set (`WEBHOOK_NOT_SET`), or the access was revoked.',
        ),
      },
    }),
    apiValidator('param', Params),
    async (c) => {
      const { clientId } = c.req.valid('param');
      const row = await standing(clientId);
      if (!row.webhookUrl)
        throw new ApiError({
          status: 'FAILED_PRECONDITION',
          reason: 'WEBHOOK_NOT_SET',
          domain: SUPPORT_DOMAIN,
          message: 'This access has no webhook.',
        });
      const { secret, sealed } = secretFor(clientId);
      await root()
        .query.updateTable('supportApiClients')
        .set({ webhookSecret: sealed, updatedAt: new Date() })
        .where('id', '=', clientId)
        .execute();
      c.header('Cache-Control', 'private, no-store');
      return c.json({
        data: { client: await view(await read(clientId)), secret },
      });
    },
  );

  routes.post(
    '/supportApiClients/:clientId/webhook/test',
    authenticate,
    authorization,
    requireSettings(API_CLIENTS_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'Send a test notice',
      operationId: 'testSupportApiClientWebhook',
      description:
        'Sends a `ping` now and answers how it went; it appears in the log and is not retried. Requires `support.apiClients` `update`.',
      responses: {
        '200': dataResponse(AttemptResult),
        ...apiErrorResponses,
        '404': apiErrorResponse(404),
        '400': apiErrorResponse(
          400,
          'No webhook is set (`WEBHOOK_NOT_SET`), or the access was revoked.',
        ),
      },
    }),
    apiValidator('param', Params),
    async (c) => {
      const { clientId } = c.req.valid('param');
      const row = await standing(clientId);
      if (!row.webhookUrl)
        throw new ApiError({
          status: 'FAILED_PRECONDITION',
          reason: 'WEBHOOK_NOT_SET',
          domain: SUPPORT_DOMAIN,
          message: 'This access has no webhook.',
        });
      return c.json({ data: await webhooks().sendTest(clientId) });
    },
  );

  routes.get(
    '/supportApiClients/:clientId/webhookDeliveries',
    authenticate,
    authorization,
    requireSettings(API_CLIENTS_SETTINGS, 'read'),
    describeRoute({
      'x-agent-read-opt-out':
        'API channel clients and keys: administration only, closed to agent credentials.',
      tags,
      summary: 'List an access’s webhook deliveries',
      operationId: 'listSupportWebhookDeliveries',
      description:
        'Newest first. Requires `support.apiClients` `read`. Finished deliveries are kept for 30 days.',
      responses: {
        '200': listResponse(Delivery, ListMeta),
        ...apiErrorResponses,
        '404': apiErrorResponse(404),
      },
    }),
    apiValidator('param', Params),
    apiValidator('query', DeliveriesQuery),
    async (c) => {
      const { clientId } = c.req.valid('param');
      const { page, pageSize } = c.req.valid('query');
      await read(clientId);
      const base = () =>
        root()
          .query.selectFrom('supportWebhookDeliveries')
          .where('clientId', '=', clientId);
      const [rows, counted] = await Promise.all([
        base()
          .selectAll()
          .orderBy('createdAt', 'desc')
          .orderBy('id', 'desc')
          .limit(pageSize)
          .offset((page - 1) * pageSize)
          .execute(),
        base()
          .select((eb) => [eb.fn.countAll<number>().as('total')])
          .executeTakeFirst(),
      ]);
      return c.json({
        data: rows.map((row) => ({
          id: str(row.id),
          event: str(row.event),
          state: str(row.state) as z.infer<typeof Delivery>['state'],
          ticketId: row.ticketId ? str(row.ticketId) : null,
          attempts: Number(row.attempts),
          nextAttemptAt: nextAttemptOf(row),
          statusCode:
            row.lastStatusCode === null || row.lastStatusCode === undefined
              ? null
              : Number(row.lastStatusCode),
          error: row.lastError ? str(row.lastError) : null,
          createdAt: iso(row.createdAt) ?? '',
          deliveredAt: iso(row.deliveredAt),
        })),
        meta: { page, pageSize, total: Number(counted?.total ?? 0) },
      });
    },
  );

  routes.post(
    '/supportApiClients/:clientId/webhookDeliveries/:deliveryId/retry',
    authenticate,
    authorization,
    requireSettings(API_CLIENTS_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'Send a failed delivery again',
      operationId: 'retrySupportWebhookDelivery',
      description:
        'It goes round again from the first attempt. Requires `support.apiClients` `update`.',
      responses: {
        '204': emptyResponse('It is queued again.'),
        ...apiErrorResponses,
        '404': apiErrorResponse(404),
        '409': apiErrorResponse(
          409,
          'It has not failed (`WEBHOOK_DELIVERY_NOT_FAILED`).',
        ),
      },
    }),
    apiValidator('param', WebhookParams),
    async (c) => {
      const { clientId, deliveryId } = c.req.valid('param');
      await standing(clientId);
      if (!(await webhooks().retry(clientId, deliveryId)))
        throw new ApiError({
          status: 'ABORTED',
          reason: 'WEBHOOK_DELIVERY_NOT_FAILED',
          domain: SUPPORT_DOMAIN,
          message: 'Only a failed delivery can be sent again.',
        });
      return c.body(null, 204);
    },
  );

  return routes;
}
