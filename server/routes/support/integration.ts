import type { AuthEnv } from '@nocobase/app-plugin-authentication';
import {
  ApiError,
  apiErrorResponse,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  describeRoute,
  executeIdempotentMutation,
  listResponse,
} from '@nocobase/app-server/router';
import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';
import type { LifecycleRuntime } from '@nocobase/lifecycle';
import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { z } from 'zod';

import { reopenUntil } from '../../lifecycles/tickets.js';
import { recordCustomerMessage } from '../../support/customer-message.js';
import {
  CUSTOMER_STATUSES,
  customerStatus,
} from '../../support/customer-status.js';
import { filesOf } from '../../support/files.js';
import { readSetting } from '../../support/settings.js';
import { toDate } from '../../support/ticket-rows.js';
import {
  createTicket,
  customerContacts,
  reopenWithinDays,
  userNames,
} from '../../support/tickets.js';
import { TICKET_IMPACTS } from '../../support/values.js';
import { str, SUPPORT_DOMAIN } from './shared.js';
import { lifecycleApiError } from './ticket-access.js';
import { IdempotencyHeader } from './ticket-schemas.js';

// The API channel: a company's own system creating tickets, writing as the customer and reading the support replies, with
// an `x-api-key` from Settings → API access. The key is a service account's, and the company that account was given
// access for is all it reaches, and of that only the tickets that came in through the API and their customer-visible
// conversation. Like the portal, it answers each field by name, so nothing internal can leave by accident.

type Row = Record<string, unknown>;

interface ApiCaller {
  client: Row;
  company: Row;
}

type IntegrationEnv = {
  Variables: AuthEnv['Variables'] & { apiCaller: ApiCaller };
};

const tags = ['Support API'];

const iso = (value: unknown): string => toDate(value)?.toISOString() ?? '';

const Id = z.string().min(1).max(64);
const Instant = z.iso.datetime();
const PageSize = z.coerce.number().int().min(1).max(100).default(20);
const PageToken = z.string().max(500).optional().meta({
  description: 'The `nextPageToken` of the previous page.',
});

const ApiTicket = z
  .strictObject({
    id: z.string(),
    number: z.number().int(),
    externalId: z.string().nullable().meta({
      description: 'Your own reference to the ticket.',
    }),
    title: z.string(),
    description: z.string().nullable(),
    status: z.enum(CUSTOMER_STATUSES).meta({
      description:
        'What the customer is told: `inProgress`, `waitingForYou`, `resolved` or `closed`.',
    }),
    contact: z.object({
      id: z.string(),
      name: z.string(),
      email: z.string().nullable(),
    }),
    canReply: z.boolean().meta({
      description:
        'False once the ticket is finished and past the reopen period, or merged.',
    }),
    reopensOnReply: z.boolean().meta({
      description: 'Whether a message now reopens the finished ticket.',
    }),
    mergedIntoId: z.string().nullable().meta({
      description:
        'The ticket this one was merged into; only tickets that came in through the API can be read.',
    }),
    createdAt: Instant,
    updatedAt: Instant.meta({
      description: 'Moves with every change to the ticket, internal work too.',
    }),
    lastActivityAt: Instant.meta({
      description: 'The latest message by either side, or the submission.',
    }),
  })
  .meta({ ref: 'SupportApiTicket' });

const ApiMessage = z
  .strictObject({
    id: z.string().meta({
      description: 'Ids sort in the order messages were written.',
    }),
    at: Instant,
    kind: z.enum(['customer', 'support']),
    author: z.object({ name: z.string() }),
    byAgent: z.boolean().meta({
      description:
        'A reply an agent sent itself, which its content also says; `author.name` is empty.',
    }),
    content: z.string(),
    attachments: z
      .array(
        z.object({
          filename: z.string(),
          mimeType: z.string(),
          size: z.number().int(),
        }),
      )
      .meta({
        description:
          'The files sent with it, for telling they exist: this API does not transfer files.',
      }),
  })
  .meta({ ref: 'SupportApiMessage' });

const CursorMeta = z.object({
  nextPageToken: z.string().optional(),
});

const ListQuery = z.object({
  updatedAfter: Instant.optional().meta({
    description:
      'Only tickets changed after this time, the way to poll for changes.',
  }),
  externalId: z.string().min(1).max(255).optional(),
  pageSize: PageSize,
  pageToken: PageToken,
});
const TicketParams = z.object({ ticketId: Id });
const MessagesQuery = z.object({
  afterId: z.string().min(1).max(64).optional().meta({
    description:
      'Only messages after this one, the way to poll for new replies.',
  }),
  pageSize: PageSize,
  pageToken: PageToken,
});
const CreateTicketInput = z
  .strictObject({
    title: z.string().trim().min(1).max(255),
    description: z.string().trim().min(1).max(30000),
    contactId: Id.optional(),
    contactEmail: z.email().max(320).optional().meta({
      description:
        'Who the ticket is for, in place of `contactId`: a contact of the company with this address.',
    }),
    externalId: z.string().trim().min(1).max(255).optional().meta({
      description:
        'Your own reference to the ticket, unique within the company. A second ticket with it is refused with `EXTERNAL_ID_TAKEN`, whose metadata names the existing ticket.',
    }),
    impact: z.enum(TICKET_IMPACTS).optional().meta({
      description:
        'How far the problem reaches; leave it out when unsure. Sets the priority, as in the portal.',
    }),
  })
  .refine((input) => Boolean(input.contactId) !== Boolean(input.contactEmail), {
    path: ['contactId'],
    message: 'Give exactly one of contactId and contactEmail.',
  });
const CreateMessageInput = z.strictObject({
  content: z.string().trim().min(1).max(30000),
});

const denied = () =>
  new ApiError({
    status: 'PERMISSION_DENIED',
    reason: 'API_ACCESS_DENIED',
    domain: SUPPORT_DOMAIN,
    message: 'This key has no API access to a company that is active.',
  });
const ticketNotFound = () =>
  new ApiError({
    status: 'NOT_FOUND',
    reason: 'TICKET_NOT_FOUND',
    domain: SUPPORT_DOMAIN,
    message: 'The ticket does not exist.',
  });
const stateChanged = (message: string) =>
  new ApiError({
    status: 'ABORTED',
    reason: 'STATE_CHANGED',
    domain: SUPPORT_DOMAIN,
    message,
  });
const invalidToken = () =>
  new ApiError({
    status: 'INVALID_ARGUMENT',
    reason: 'INVALID_INPUT',
    domain: SUPPORT_DOMAIN,
    message: 'The page token is not one this list gave.',
    fieldViolations: [{ field: 'pageToken', description: 'Unknown token.' }],
  });
const contactRefused = (reason: string, message: string, field: string) =>
  new ApiError({
    status: 'INVALID_ARGUMENT',
    reason,
    domain: SUPPORT_DOMAIN,
    message,
    fieldViolations: [{ field, reason, description: message }],
  });
const externalIdTaken = (ticketId: string) =>
  new ApiError({
    status: 'ALREADY_EXISTS',
    reason: 'EXTERNAL_ID_TAKEN',
    domain: SUPPORT_DOMAIN,
    message: 'A ticket of this company already has this externalId.',
    metadata: { ticketId },
  });

function encodeToken(value: readonly string[]): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function decodeToken(token: string, length: number): string[] {
  try {
    const parsed: unknown = JSON.parse(
      Buffer.from(token, 'base64url').toString('utf8'),
    );
    if (
      Array.isArray(parsed) &&
      parsed.length === length &&
      parsed.every((part) => typeof part === 'string')
    )
      return parsed;
  } catch {
    // Falls through to the refusal.
  }
  throw invalidToken();
}

export interface IntegrationRouteDeps {
  database: DatabaseManager;
  runtime: () => LifecycleRuntime;
  appName: string;
  authenticate: MiddlewareHandler;
}

export function integrationRoutes(
  deps: IntegrationRouteDeps,
): Hono<IntegrationEnv> {
  const { database, authenticate } = deps;
  const root = (): DatabaseConnection => database.connection();
  const routes = new Hono<IntegrationEnv>();

  const serviceUserOf = (c: Context<IntegrationEnv>): string => {
    const auth = c.get('auth');
    if (!auth) throw new Error('The route runs without a session.');
    return auth.user.id;
  };

  /** The caller must be the service account of API access that stands, for a company that is active. */
  const clientsOnly: MiddlewareHandler<IntegrationEnv> = async (c, next) => {
    const client = await root()
      .query.selectFrom('supportApiClients')
      .selectAll()
      .where('serviceUserId', '=', serviceUserOf(c))
      .where('revokedAt', 'is', null)
      .executeTakeFirst();
    if (!client) throw denied();
    const company = await root()
      .query.selectFrom('companies')
      .selectAll()
      .where('id', '=', str(client.companyId))
      .executeTakeFirst();
    if (company?.status !== 'active') throw denied();
    c.set('apiCaller', { client, company });
    return next();
  };

  const companyTickets = (caller: ApiCaller) =>
    root()
      .query.selectFrom('tickets')
      .selectAll()
      .where('companyId', '=', str(caller.company.id))
      .where('source', '=', 'api');

  /** The ticket the URL names, when it is the caller's; 404 otherwise, whoever else's it may be. */
  const readTicket = async (c: Context<IntegrationEnv>, ticketId: string) => {
    const row = await companyTickets(c.get('apiCaller'))
      .where('id', '=', ticketId)
      .executeTakeFirst();
    if (!row) throw ticketNotFound();
    return row;
  };

  const views = async (rows: readonly Row[]) => {
    if (!rows.length) return [];
    const [substatuses, contacts] = await Promise.all([
      root()
        .query.selectFrom('ticketSubstatuses')
        .select(['id', 'key'])
        .where('id', 'in', [
          ...new Set(rows.map((row) => str(row.substatusId))),
        ])
        .execute(),
      root()
        .query.selectFrom('contacts')
        .select(['id', 'name', 'email'])
        .where('id', 'in', [...new Set(rows.map((row) => str(row.contactId)))])
        .execute(),
    ]);
    const keys = new Map(substatuses.map((row) => [str(row.id), str(row.key)]));
    const people = new Map(contacts.map((row) => [str(row.id), row]));
    const now = new Date();
    return Promise.all(
      rows.map(async (row) => {
        const contact = people.get(str(row.contactId));
        const until =
          row.status === 'done'
            ? reopenUntil(
                row.completedAt,
                await reopenWithinDays(deps.runtime(), row),
              )
            : null;
        const merged = Boolean(row.mergedIntoId);
        const reopens = !merged && until !== null && now <= until;
        return {
          id: str(row.id),
          number: Number(row.number),
          externalId: row.externalId ? str(row.externalId) : null,
          title: str(row.title),
          description:
            row.description === null || row.description === undefined
              ? null
              : str(row.description),
          status: customerStatus(row.status, keys.get(str(row.substatusId))),
          contact: {
            id: str(row.contactId),
            name: str(contact?.name),
            email: contact?.email ? str(contact.email) : null,
          },
          canReply: reopens || (!merged && row.status !== 'done'),
          reopensOnReply: reopens,
          mergedIntoId: merged ? str(row.mergedIntoId) : null,
          createdAt: iso(row.createdAt),
          updatedAt: iso(row.updatedAt),
          lastActivityAt: iso(row.customerActivityAt ?? row.createdAt),
        };
      }),
    );
  };
  const view = async (row: Row) => (await views([row]))[0];

  const visibleEntries = (ticketId: string) =>
    root()
      .query.selectFrom('ticketEntries')
      .selectAll()
      .where('ticketId', '=', ticketId)
      .where('customerVisible', '=', true)
      .where('type', 'in', ['customerMessage', 'reply']);

  const messageViews = async (ticket: Row, rows: readonly Row[]) => {
    const [staff, customers, contact, files] = await Promise.all([
      userNames(
        root(),
        rows.filter((row) => row.type === 'reply').map((row) => row.actorId),
      ),
      customerContacts(
        root(),
        rows
          .filter((row) => row.actorType === 'customer')
          .map((row) => row.actorId),
      ),
      root()
        .query.selectFrom('contacts')
        .select('name')
        .where('id', '=', str(ticket.contactId))
        .executeTakeFirst(),
      filesOf(
        root(),
        'ticketEntry',
        rows.map((row) => str(row.id)),
      ),
    ]);
    return rows.map((row) => {
      const support = row.type === 'reply';
      return {
        id: str(row.id),
        at: iso(row.at),
        kind: support ? ('support' as const) : ('customer' as const),
        author: {
          name: support
            ? (staff.get(str(row.actorId))?.name ?? '')
            : (customers.get(str(row.actorId))?.name ?? str(contact?.name)),
        },
        byAgent: support && row.actorType === 'agent',
        content: str(row.content),
        attachments: (files.get(str(row.id)) ?? []).map((file) => ({
          filename: file.filename,
          mimeType: file.mimeType,
          size: file.size,
        })),
      };
    });
  };

  /** The contact a new ticket is for, who must work at the caller's company. */
  const contactOf = async (
    connection: DatabaseConnection,
    companyId: string,
    input: { contactId?: string; contactEmail?: string },
  ): Promise<Row> => {
    const field = input.contactId ? 'contactId' : 'contactEmail';
    let query = connection.query
      .selectFrom('contacts')
      .selectAll()
      .where('companyId', '=', companyId)
      .where('employed', '=', true);
    query = input.contactId
      ? query.where('id', '=', input.contactId)
      : query.where((eb) =>
          eb(eb.fn.lower('email'), '=', input.contactEmail!.toLowerCase()),
        );
    const rows = await query.limit(2).execute();
    if (!rows.length)
      throw contactRefused(
        'CONTACT_NOT_FOUND',
        'The company has no such contact.',
        field,
      );
    if (rows.length > 1)
      throw contactRefused(
        'CONTACT_AMBIGUOUS',
        'Several contacts of the company have this address; use contactId.',
        field,
      );
    return rows[0];
  };

  routes.get(
    '/integration/tickets',
    authenticate,
    clientsOnly,
    describeRoute({
      tags,
      summary: 'List the company’s API tickets',
      operationId: 'listApiTickets',
      description:
        'Tickets of the key’s company that came in through the API, least recently changed first, so `updatedAfter` with the last `updatedAt` you saw polls for changes.',
      responses: {
        '200': listResponse(ApiTicket, CursorMeta),
        ...apiErrorResponses,
      },
    }),
    apiValidator('query', ListQuery),
    async (c) => {
      const { updatedAfter, externalId, pageSize, pageToken } =
        c.req.valid('query');
      let query = companyTickets(c.get('apiCaller'));
      if (updatedAfter)
        query = query.where('updatedAt', '>', new Date(updatedAfter));
      if (externalId) query = query.where('externalId', '=', externalId);
      if (pageToken) {
        const [at, id] = decodeToken(pageToken, 2);
        const after = new Date(at);
        if (Number.isNaN(after.getTime())) throw invalidToken();
        query = query.where((eb) =>
          eb.or([
            eb('updatedAt', '>', after),
            eb.and([eb('updatedAt', '=', after), eb('id', '>', id)]),
          ]),
        );
      }
      const rows = await query
        .orderBy('updatedAt', 'asc')
        .orderBy('id', 'asc')
        .limit(pageSize + 1)
        .execute();
      const page = rows.slice(0, pageSize);
      const last = page[page.length - 1];
      return c.json({
        data: await views(page),
        meta:
          rows.length > pageSize
            ? {
                nextPageToken: encodeToken([iso(last.updatedAt), str(last.id)]),
              }
            : {},
      });
    },
  );

  routes.post(
    '/integration/tickets',
    authenticate,
    clientsOnly,
    describeRoute({
      tags,
      summary: 'Create a ticket',
      operationId: 'createApiTicket',
      description:
        'A ticket for a contact of the key’s company. Send an `Idempotency-Key`: repeating a request with the same key answers the first result. Service and SLA are chosen as for any new ticket.',
      responses: {
        '201': dataResponse(ApiTicket, 'The new ticket.'),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'The input is invalid, or the contact is unknown or ambiguous (`CONTACT_NOT_FOUND`, `CONTACT_AMBIGUOUS`).',
        ),
        '409': apiErrorResponse(
          409,
          'The company already has a ticket with this `externalId` (`EXTERNAL_ID_TAKEN`; `metadata.ticketId` names it), or the operation key was used for another request (`OPERATION_CONFLICT`).',
        ),
      },
    }),
    apiValidator('header', IdempotencyHeader),
    apiValidator('json', CreateTicketInput),
    async (c) => {
      const input = c.req.valid('json');
      const caller = c.get('apiCaller');
      const companyId = str(caller.company.id);
      const actorId = serviceUserOf(c);
      const existing = async (connection: DatabaseConnection) =>
        input.externalId
          ? connection.query
              .selectFrom('tickets')
              .select('id')
              .where('companyId', '=', companyId)
              .where('externalId', '=', input.externalId)
              .executeTakeFirst()
          : undefined;
      let result;
      try {
        result = await executeIdempotentMutation({
          connection: root(),
          key: c.req.valid('header')['idempotency-key'],
          principal: `${deps.appName}:${actorId}`,
          operation: 'integration/tickets/create',
          input,
          authorize: () => undefined,
          authorizeReplay: async () => undefined,
          execute: async (transaction) => {
            const taken = await existing(transaction);
            if (taken) throw externalIdTaken(str(taken.id));
            const contact = await contactOf(transaction, companyId, input);
            return createTicket(
              transaction,
              deps.runtime(),
              {
                title: input.title,
                description: input.description,
                companyId,
                contactId: str(contact.id),
                priority: (await readSetting(transaction, 'portalImpact'))
                  .values[input.impact ?? 'unsure'],
                tagIds: [],
                ownerId: null,
                source: 'api',
                externalId: input.externalId ?? null,
                impact: input.impact ?? null,
              },
              actorId,
            );
          },
        });
      } catch (error) {
        // Two requests racing past the check: the unique index stopped the second.
        if (!(error instanceof ApiError)) {
          const taken = await existing(root());
          if (taken) throw externalIdTaken(str(taken.id));
        }
        throw lifecycleApiError(error);
      }
      c.header('Idempotency-Replayed', String(result.replayed));
      return c.json(
        { data: await view(await readTicket(c, result.data.id)) },
        201,
      );
    },
  );

  routes.get(
    '/integration/tickets/:ticketId',
    authenticate,
    clientsOnly,
    describeRoute({
      tags,
      summary: 'Get a ticket',
      operationId: 'getApiTicket',
      responses: {
        '200': dataResponse(ApiTicket),
        ...apiErrorResponses,
        '404': apiErrorResponse(404, 'Not there, or not this company’s.'),
      },
    }),
    apiValidator('param', TicketParams),
    async (c) =>
      c.json({
        data: await view(await readTicket(c, c.req.valid('param').ticketId)),
      }),
  );

  routes.get(
    '/integration/tickets/:ticketId/messages',
    authenticate,
    clientsOnly,
    describeRoute({
      tags,
      summary: 'List a ticket’s conversation',
      operationId: 'listApiTicketMessages',
      description:
        'The customer’s messages and the support replies, oldest first, nothing internal. `afterId` with the last id you saw polls for new ones.',
      responses: {
        '200': listResponse(ApiMessage, CursorMeta),
        ...apiErrorResponses,
        '404': apiErrorResponse(404, 'Not there, or not this company’s.'),
      },
    }),
    apiValidator('param', TicketParams),
    apiValidator('query', MessagesQuery),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      const { afterId, pageSize, pageToken } = c.req.valid('query');
      const ticket = await readTicket(c, ticketId);
      const after = pageToken ? decodeToken(pageToken, 1)[0] : afterId;
      let query = visibleEntries(ticketId);
      if (after) query = query.where('id', '>', after);
      const rows = await query
        .orderBy('id', 'asc')
        .limit(pageSize + 1)
        .execute();
      const page = rows.slice(0, pageSize);
      return c.json({
        data: await messageViews(ticket, page),
        meta:
          rows.length > pageSize
            ? { nextPageToken: encodeToken([str(page[page.length - 1].id)]) }
            : {},
      });
    },
  );

  routes.post(
    '/integration/tickets/:ticketId/messages',
    authenticate,
    clientsOnly,
    describeRoute({
      tags,
      summary: 'Write as the customer',
      operationId: 'createApiTicketMessage',
      description:
        'A message from the ticket’s contact, as if they had written in the portal: on a paused ticket it resumes the ticket; on a finished one it reopens it within the reopen period.',
      responses: {
        '201': dataResponse(
          z.object({ message: ApiMessage, ticket: ApiTicket }),
          'The message, and the ticket as it now stands.',
        ),
        ...apiErrorResponses,
        '404': apiErrorResponse(404, 'Not there, or not this company’s.'),
        '409': apiErrorResponse(
          409,
          'The ticket can no longer be replied to (`STATE_CHANGED`), or it changed meanwhile (`RECORD_CHANGED`): try again.',
        ),
      },
    }),
    apiValidator('param', TicketParams),
    apiValidator('header', IdempotencyHeader),
    apiValidator('json', CreateMessageInput),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      const { content } = c.req.valid('json');
      const key = c.req.valid('header')['idempotency-key'];
      const actorId = serviceUserOf(c);
      const ticket = await readTicket(c, ticketId);
      if (ticket.mergedIntoId)
        throw stateChanged('The ticket was merged into another.');
      const contact = await root()
        .query.selectFrom('contacts')
        .select('userId')
        .where('id', '=', str(ticket.contactId))
        .executeTakeFirst();
      const runtime = deps.runtime();
      const reopenDays = await reopenWithinDays(runtime, null);
      let result;
      try {
        result = await executeIdempotentMutation({
          connection: root(),
          key,
          principal: `${deps.appName}:${actorId}`,
          operation: `integration/tickets/${ticketId}/messages`,
          input: { content },
          authorize: () => undefined,
          authorizeReplay: async () => undefined,
          execute: (transaction) =>
            recordCustomerMessage(transaction, runtime, {
              ticketId,
              reopenDays,
              actorId,
              authorId: contact?.userId ? str(contact.userId) : null,
              content,
              requestKey: key,
              refusal: stateChanged,
              notFound: ticketNotFound,
            }),
        });
      } catch (error) {
        throw lifecycleApiError(error);
      }
      c.header('Idempotency-Replayed', String(result.replayed));
      const current = await readTicket(c, ticketId);
      const entry = await visibleEntries(ticketId)
        .where('id', '=', result.data.entryId)
        .executeTakeFirst();
      const [message] = await messageViews(current, entry ? [entry] : []);
      return c.json({ data: { message, ticket: await view(current) } }, 201);
    },
  );

  return routes;
}
