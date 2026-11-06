import type { UserAdministrationService } from '@nocobase/app-plugin-authentication';
import {
  ApiError,
  apiErrorResponse,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  describeRoute,
  emptyResponse,
} from '@nocobase/app-server/router';
import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';
import { Hono, type MiddlewareHandler } from 'hono';
import { z } from 'zod';

import {
  FEISHU_UNREACHABLE,
  FeishuApiError,
  type FeishuDomain,
} from '../../providers/support-feishu/gateway.js';
import {
  FEISHU_APP_ID,
  type SupportFeishuService,
} from '../../providers/support-feishu/service.js';
import { FEISHU_SETTINGS } from '../../support/resources.js';
import { toDate } from '../../support/ticket-rows.js';
import {
  requireSettings,
  Search,
  str,
  SUPPORT_DOMAIN,
  type SupportEnv,
} from './shared.js';
import {
  denied,
  reachesTicket,
  ticketNotFound,
  ticketPolicy,
} from './ticket-access.js';

// Feishu in settings and on a ticket: connecting the app, saying which group is which company, and seeing a reply that
// did not get through. The app secret goes in here and never comes back out.

type Row = Record<string, unknown>;

const tags = ['Feishu channel'];
const iso = (value: unknown): string | null =>
  toDate(value)?.toISOString() ?? null;

const Id = z.string().min(1).max(64);
const AppInput = z.strictObject({
  appId: z.string().trim().min(1).max(255),
  appSecret: z.string().min(1).max(1024).optional().meta({
    description: 'Required the first time; left out, the saved one stays.',
  }),
  domain: z.enum(['feishu', 'lark']),
  enabled: z.boolean(),
});
const AppView = z
  .strictObject({
    configured: z.boolean(),
    appId: z.string().nullable(),
    domain: z.enum(['feishu', 'lark']),
    enabled: z.boolean(),
    botName: z.string().nullable(),
    connection: z.object({
      state: z.enum(['off', 'connecting', 'connected', 'error']),
      error: z.string().nullable(),
    }),
  })
  .meta({ ref: 'SupportFeishuApp' });
const GroupView = z
  .strictObject({
    id: z.string(),
    chatId: z.string(),
    name: z.string().nullable(),
    external: z.boolean(),
    company: z.object({ id: z.string(), name: z.string() }).nullable(),
    contact: z.object({ id: z.string(), name: z.string() }).nullable(),
    locale: z.enum(['zh-CN', 'en-US']),
    waiting: z.number().int().meta({
      description: 'Messages kept until the group is bound.',
    }),
    failed: z.number().int().meta({
      description: 'Messages that could not be handled.',
    }),
    createdAt: z.string(),
  })
  .meta({ ref: 'SupportFeishuGroup' });
const GroupParams = z.object({ groupId: Id });
const BindInput = z.strictObject({
  companyId: Id,
  contactId: Id,
  locale: z.enum(['zh-CN', 'en-US']),
});
const ContactOptionsQuery = z.object({ companyId: Id, q: Search });
const TicketParams = z.object({ ticketId: Id });
const RetryParams = z.object({ ticketId: Id, deliveryId: Id });
const DeliveryView = z.object({
  id: z.string(),
  kind: z.string(),
  state: z.enum(['pending', 'processing', 'sent', 'failed']),
  attempts: z.number().int(),
  error: z.string().nullable(),
  createdAt: z.string(),
  sentAt: z.string().nullable(),
});
const TicketFeishu = z
  .strictObject({
    group: z.object({ name: z.string().nullable() }).nullable(),
    deliveries: z.array(DeliveryView),
  })
  .meta({ ref: 'SupportTicketFeishu' });

const groupNotFound = () =>
  new ApiError({
    status: 'NOT_FOUND',
    reason: 'FEISHU_GROUP_NOT_FOUND',
    domain: SUPPORT_DOMAIN,
    message: 'The Feishu group does not exist.',
  });
const bindRefused = (field: string, message: string) =>
  new ApiError({
    status: 'INVALID_ARGUMENT',
    reason: 'FEISHU_BINDING_INVALID',
    domain: SUPPORT_DOMAIN,
    message,
    fieldViolations: [
      { field, reason: 'FEISHU_BINDING_INVALID', description: message },
    ],
  });

export interface FeishuRouteDeps {
  database: DatabaseManager;
  authenticate: MiddlewareHandler;
  authorization: MiddlewareHandler;
  accounts: UserAdministrationService;
  feishu: () => SupportFeishuService;
}

export function feishuRoutes(deps: FeishuRouteDeps): Hono<SupportEnv> {
  const { database, authenticate, authorization, accounts, feishu } = deps;
  const root = (): DatabaseConnection => database.connection();
  const routes = new Hono<SupportEnv>();

  const appView = (app: Row | undefined) => ({
    configured: Boolean(app),
    appId: app ? str(app.appId) : null,
    domain: (app ? str(app.domain) : 'feishu') as FeishuDomain,
    enabled: Boolean(app?.enabled),
    botName: app?.botName ? str(app.botName) : null,
    connection: feishu().connectionStatus,
  });

  const groupView = async (row: Row) => {
    const [company, contact, counts] = await Promise.all([
      row.companyId
        ? root()
            .query.selectFrom('companies')
            .select(['id', 'name'])
            .where('id', '=', str(row.companyId))
            .executeTakeFirst()
        : undefined,
      row.contactId
        ? root()
            .query.selectFrom('contacts')
            .select(['id', 'name'])
            .where('id', '=', str(row.contactId))
            .executeTakeFirst()
        : undefined,
      root()
        .query.selectFrom('supportFeishuMessages')
        .select('state')
        .where('chatId', '=', str(row.chatId))
        .where('state', 'in', ['waiting', 'failed'])
        .execute(),
    ]);
    const named = (value: Row | undefined) =>
      value ? { id: str(value.id), name: str(value.name) } : null;
    return {
      id: str(row.id),
      chatId: str(row.chatId),
      name: row.name ? str(row.name) : null,
      external: Boolean(row.external),
      company: named(company),
      contact: named(contact),
      locale: (row.locale === 'en-US' ? 'en-US' : 'zh-CN'),
      waiting: counts.filter(({ state }) => state === 'waiting').length,
      failed: counts.filter(({ state }) => state === 'failed').length,
      createdAt: iso(row.createdAt) ?? '',
    };
  };

  const readGroup = async (groupId: string): Promise<Row> => {
    const row = await root()
      .query.selectFrom('supportFeishuGroups')
      .selectAll()
      .where('id', '=', groupId)
      .executeTakeFirst();
    if (!row) throw groupNotFound();
    return row;
  };

  routes.get(
    '/supportFeishu',
    authenticate,
    authorization,
    requireSettings(FEISHU_SETTINGS, 'read'),
    describeRoute({
      tags,
      summary: 'Read the Feishu connection',
      operationId: 'getSupportFeishu',
      description:
        'The secret is never answered. Requires `support.feishu` `read`.',
      responses: { '200': dataResponse(AppView), ...apiErrorResponses },
    }),
    async (c) => c.json({ data: appView(await feishu().app()) }),
  );

  routes.put(
    '/supportFeishu',
    authenticate,
    authorization,
    requireSettings(FEISHU_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'Connect the Feishu app',
      operationId: 'setSupportFeishu',
      description:
        'Checks the credentials with Feishu before saving them, then opens the connection. Requires `support.feishu` `update`.',
      responses: {
        '200': dataResponse(AppView),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'Feishu refused the credentials (`FEISHU_CREDENTIALS_REFUSED`; `metadata.code` is its own code), could not be reached (`FEISHU_UNREACHABLE`), a secret is missing, or the application has no master keys (`FEISHU_SECRETS_NOT_CONFIGURED`).',
        ),
      },
    }),
    apiValidator('json', AppInput),
    async (c) => {
      const input = c.req.valid('json');
      const service = feishu();
      if (!service.canSeal)
        throw new ApiError({
          status: 'FAILED_PRECONDITION',
          reason: 'FEISHU_SECRETS_NOT_CONFIGURED',
          domain: SUPPORT_DOMAIN,
          message:
            'The application has no master keys to keep the secret with.',
        });
      const existing = await service.app();
      if (!input.appSecret && !existing)
        throw new ApiError({
          status: 'INVALID_ARGUMENT',
          reason: 'INVALID_INPUT',
          domain: SUPPORT_DOMAIN,
          message: 'Enter the app secret.',
          fieldViolations: [
            { field: 'appSecret', description: 'Enter the app secret.' },
          ],
        });
      const sealed = input.appSecret
        ? service.seal(input.appSecret)
        : str(existing?.appSecret);
      let bot: { openId: string; name: string };
      try {
        const credentials = input.appSecret
          ? {
              appId: input.appId,
              appSecret: input.appSecret,
              domain: input.domain,
            }
          : null;
        bot = await (
          credentials
            ? service.gatewayFor(credentials)
            : service.savedGateway(sealed, input.appId, input.domain)
        ).bot();
      } catch (error) {
        if (!(error instanceof FeishuApiError)) throw error;
        if (error.code === FEISHU_UNREACHABLE)
          throw new ApiError({
            status: 'FAILED_PRECONDITION',
            reason: 'FEISHU_UNREACHABLE',
            domain: SUPPORT_DOMAIN,
            message: 'Feishu could not be reached from this server.',
          });
        throw new ApiError({
          status: 'INVALID_ARGUMENT',
          reason: 'FEISHU_CREDENTIALS_REFUSED',
          domain: SUPPORT_DOMAIN,
          message: 'Feishu refused these credentials.',
          metadata: { code: error.code },
        });
      }
      const now = new Date();
      // Tickets need someone to have created them: the channel's own account, made once.
      const serviceUserId = existing
        ? str(existing.serviceUserId)
        : (await accounts.createServiceAccount({ name: 'Feishu' })).id;
      const values = {
        appId: input.appId,
        appSecret: sealed,
        domain: input.domain,
        enabled: input.enabled,
        botOpenId: bot.openId,
        botName: bot.name,
        serviceUserId,
        updatedAt: now,
      };
      if (existing)
        await root()
          .query.updateTable('supportFeishuApps')
          .set(values)
          .where('id', '=', FEISHU_APP_ID)
          .execute();
      else
        await root()
          .query.insertInto('supportFeishuApps')
          .values({ id: FEISHU_APP_ID, createdAt: now, ...values })
          .execute();
      await service.connect();
      return c.json({ data: appView(await service.app()) });
    },
  );

  routes.get(
    '/supportFeishu/groups',
    authenticate,
    authorization,
    requireSettings(FEISHU_SETTINGS, 'read'),
    describeRoute({
      tags,
      summary: 'List the groups the bot was mentioned in',
      operationId: 'listSupportFeishuGroups',
      description:
        'A group appears the first time someone mentions the bot in it. A bounded configuration list, newest first. Requires `support.feishu` `read`.',
      responses: {
        '200': dataResponse(z.array(GroupView)),
        ...apiErrorResponses,
      },
    }),
    async (c) => {
      const rows = await root()
        .query.selectFrom('supportFeishuGroups')
        .selectAll()
        .orderBy('createdAt', 'desc')
        .orderBy('id', 'asc')
        .limit(500)
        .execute();
      return c.json({
        data: await Promise.all(rows.map(groupView)),
        meta: { total: rows.length },
      });
    },
  );

  routes.get(
    '/supportFeishu/companyOptions',
    authenticate,
    authorization,
    requireSettings(FEISHU_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'List companies to bind a group to',
      operationId: 'listSupportFeishuCompanyOptions',
      description:
        'One short page of active companies, by name. Requires `support.feishu` `update`.',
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

  routes.get(
    '/supportFeishu/contactOptions',
    authenticate,
    authorization,
    requireSettings(FEISHU_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'List a company’s contacts',
      operationId: 'listSupportFeishuContactOptions',
      description:
        'One short page of the people who work there, by name. Requires `support.feishu` `update`.',
      responses: {
        '200': dataResponse(
          z.array(z.object({ id: z.string(), name: z.string() })),
        ),
        ...apiErrorResponses,
      },
    }),
    apiValidator('query', ContactOptionsQuery),
    async (c) => {
      const { companyId, q } = c.req.valid('query');
      let query = root()
        .query.selectFrom('contacts')
        .select(['id', 'name'])
        .where('companyId', '=', companyId)
        .where('employed', '=', true);
      if (q) query = query.where('name', 'like', `%${q}%`);
      const rows = await query.orderBy('name', 'asc').limit(20).execute();
      return c.json({
        data: rows.map((row) => ({ id: str(row.id), name: str(row.name) })),
        meta: { total: rows.length },
      });
    },
  );

  routes.put(
    '/supportFeishu/groups/:groupId/binding',
    authenticate,
    authorization,
    requireSettings(FEISHU_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'Bind a group to a company',
      operationId: 'bindSupportFeishuGroup',
      description:
        'Tickets from this group belong to this company and this contact, and what waited for the binding is picked up. Requires `support.feishu` `update`.',
      responses: {
        '200': dataResponse(GroupView),
        ...apiErrorResponses,
        '404': apiErrorResponse(404),
        '400': apiErrorResponse(
          400,
          'The company is not active, or the contact does not work there (`FEISHU_BINDING_INVALID`).',
        ),
      },
    }),
    apiValidator('param', GroupParams),
    apiValidator('json', BindInput),
    async (c) => {
      const { groupId } = c.req.valid('param');
      const input = c.req.valid('json');
      const group = await readGroup(groupId);
      const [company, contact] = await Promise.all([
        root()
          .query.selectFrom('companies')
          .select('status')
          .where('id', '=', input.companyId)
          .executeTakeFirst(),
        root()
          .query.selectFrom('contacts')
          .select(['companyId', 'employed'])
          .where('id', '=', input.contactId)
          .executeTakeFirst(),
      ]);
      if (company?.status !== 'active')
        throw bindRefused('companyId', 'Choose an active company.');
      if (contact?.companyId !== input.companyId || !contact.employed)
        throw bindRefused('contactId', 'Choose a contact of this company.');
      await root()
        .query.updateTable('supportFeishuGroups')
        .set({ ...input, updatedAt: new Date() })
        .where('id', '=', groupId)
        .execute();
      await feishu().requeueGroup(str(group.chatId));
      return c.json({ data: await groupView(await readGroup(groupId)) });
    },
  );

  routes.delete(
    '/supportFeishu/groups/:groupId/binding',
    authenticate,
    authorization,
    requireSettings(FEISHU_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'Unbind a group',
      operationId: 'unbindSupportFeishuGroup',
      description:
        'New messages wait again; its tickets stay as they are, and replies on them still reach the group. Requires `support.feishu` `update`.',
      responses: {
        '204': emptyResponse('The group is unbound.'),
        ...apiErrorResponses,
        '404': apiErrorResponse(404),
      },
    }),
    apiValidator('param', GroupParams),
    async (c) => {
      const { groupId } = c.req.valid('param');
      await readGroup(groupId);
      await root()
        .query.updateTable('supportFeishuGroups')
        .set({ companyId: null, contactId: null, updatedAt: new Date() })
        .where('id', '=', groupId)
        .execute();
      return c.body(null, 204);
    },
  );

  routes.post(
    '/supportFeishu/groups/:groupId/retry',
    authenticate,
    authorization,
    requireSettings(FEISHU_SETTINGS, 'update'),
    describeRoute({
      tags,
      summary: 'Try a group’s failed messages again',
      operationId: 'retrySupportFeishuGroup',
      description: 'Requires `support.feishu` `update`.',
      responses: {
        '200': dataResponse(GroupView),
        ...apiErrorResponses,
        '404': apiErrorResponse(404),
      },
    }),
    apiValidator('param', GroupParams),
    async (c) => {
      const { groupId } = c.req.valid('param');
      const group = await readGroup(groupId);
      await feishu().requeueGroup(str(group.chatId));
      return c.json({ data: await groupView(await readGroup(groupId)) });
    },
  );

  const ticketAccess =
    (action: 'view' | 'handle'): MiddlewareHandler<SupportEnv> =>
    async (c, next) => {
      const ticketId = c.req.param('ticketId') ?? '';
      if (!(await ticketPolicy(c.get('authz'), action)))
        throw denied(
          'TICKET_FEISHU_DENIED',
          'Access to this ticket’s Feishu thread is not allowed.',
        );
      if (!(await reachesTicket(database, c.get('authz'), action, ticketId)))
        throw ticketNotFound(ticketId);
      return next();
    };

  routes.get(
    '/tickets/:ticketId/feishu',
    authenticate,
    authorization,
    ticketAccess('view'),
    describeRoute({
      tags,
      summary: 'Read a ticket’s Feishu group and what was sent to it',
      operationId: 'getTicketFeishu',
      responses: {
        '200': dataResponse(TicketFeishu),
        ...apiErrorResponses,
        '404': apiErrorResponse(404),
      },
    }),
    apiValidator('param', TicketParams),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      const thread = await root()
        .query.selectFrom('supportFeishuThreads')
        .select('chatId')
        .where('ticketId', '=', ticketId)
        .executeTakeFirst();
      const [group, deliveries] = await Promise.all([
        thread
          ? root()
              .query.selectFrom('supportFeishuGroups')
              .select('name')
              .where('chatId', '=', str(thread.chatId))
              .executeTakeFirst()
          : undefined,
        root()
          .query.selectFrom('supportFeishuDeliveries')
          .select([
            'id',
            'kind',
            'state',
            'attempts',
            'lastError',
            'createdAt',
            'sentAt',
          ])
          .where('ticketId', '=', ticketId)
          .where('kind', '=', 'reply')
          .orderBy('createdAt', 'desc')
          .limit(20)
          .execute(),
      ]);
      return c.json({
        data: {
          group: thread ? { name: group?.name ? str(group.name) : null } : null,
          deliveries: deliveries.map((row) => ({
            id: str(row.id),
            kind: str(row.kind),
            state: str(row.state) as
              'pending' | 'processing' | 'sent' | 'failed',
            attempts: Number(row.attempts),
            error: row.lastError ? str(row.lastError) : null,
            createdAt: iso(row.createdAt) ?? '',
            sentAt: iso(row.sentAt),
          })),
        },
      });
    },
  );

  routes.post(
    '/tickets/:ticketId/feishu/deliveries/:deliveryId/retry',
    authenticate,
    authorization,
    ticketAccess('handle'),
    describeRoute({
      tags,
      summary: 'Send a failed reply to Feishu again',
      operationId: 'retryTicketFeishuDelivery',
      responses: {
        '204': emptyResponse('It is queued again.'),
        ...apiErrorResponses,
        '404': apiErrorResponse(404),
        '409': apiErrorResponse(
          409,
          'It has not failed (`FEISHU_DELIVERY_NOT_FAILED`).',
        ),
      },
    }),
    apiValidator('param', RetryParams),
    async (c) => {
      const { ticketId, deliveryId } = c.req.valid('param');
      if (!(await feishu().retryDelivery(ticketId, deliveryId)))
        throw new ApiError({
          status: 'ABORTED',
          reason: 'FEISHU_DELIVERY_NOT_FAILED',
          domain: SUPPORT_DOMAIN,
          message: 'Only a failed reply can be sent again.',
        });
      return c.body(null, 204);
    },
  );

  return routes;
}
