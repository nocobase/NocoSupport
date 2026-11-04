import { randomUUID } from 'node:crypto';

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
import { LifecycleError, type LifecycleRuntime } from '@nocobase/lifecycle';
import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { z } from 'zod';

import { reopenUntil, TICKET_LIFECYCLE } from '../../lifecycles/tickets.js';
import { readSetting } from '../../support/settings.js';
import { TICKET_IMPACTS } from '../../support/values.js';
import { attachFiles, filesOf } from '../../support/files.js';
import { portalContactOf } from '../../support/portal.js';
import { slaOnCustomerMessage } from '../../support/sla.js';
import {
  slaPolicyOfRow,
  slaRecordOf,
  slaValues,
  toDate,
} from '../../support/ticket-rows.js';
import {
  appendEntry,
  reopenWithinDays,
  createTicket,
  customerContacts,
  updateTicketIf,
  userNames,
} from '../../support/tickets.js';
import { ListMeta, Page, PageSize, Search, SUPPORT_DOMAIN } from './shared.js';
import { lifecycleApiError } from './ticket-access.js';
import { IdempotencyHeader } from './ticket-schemas.js';
import { decodeCursor, encodeCursor } from './tickets.js';

// The customer portal: what a contact who signs in sees and does. It answers only to the account of an employed
// contact with portal access in an active company, and authorizes by that link alone — never by business
// permissions, which customers do not have. A contact sees their own tickets, and their company's when it shares
// tickets; only the customer-visible part of a ticket is ever answered: its title, description, a customer-facing
// status, and the conversation of customer messages and support replies. Every 404 means "not there or not yours".

type Row = Record<string, unknown>;

interface PortalCaller {
  contact: Row;
  company: Row;
}

type PortalEnv = {
  Variables: AuthEnv['Variables'] & { portal: PortalCaller };
};

const tags = ['Customer portal'];

const str = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : typeof value === 'number' || typeof value === 'boolean'
      ? String(value)
      : '';
const iso = (value: unknown): string => toDate(value)?.toISOString() ?? '';

export const CUSTOMER_STATUSES = [
  'inProgress',
  'waitingForYou',
  'resolved',
  'closed',
] as const;
type CustomerStatus = (typeof CUSTOMER_STATUSES)[number];
/** The order a list grouped by status follows: what waits for the customer first, what has ended last. */
const CUSTOMER_STATUS_GROUPS: readonly CustomerStatus[] = [
  'waitingForYou',
  'inProgress',
  'resolved',
  'closed',
];

/** What the customer is told about where the ticket stands. */
export function customerStatus(
  status: unknown,
  substatusKey: string | undefined,
): CustomerStatus {
  if (status === 'done')
    return substatusKey === 'closed' ? 'closed' : 'resolved';
  if (status === 'paused' && substatusKey === 'waitingCustomer')
    return 'waitingForYou';
  return 'inProgress';
}

// Schemas

const Id = z.string().min(1).max(64);
const Instant = z.iso.datetime();
const CustomerStatusSchema = z.enum(CUSTOMER_STATUSES).meta({
  description:
    '`inProgress` (pending, or paused other than waiting on the customer), `waitingForYou`, `resolved`, `closed`.',
});

const Session = z
  .object({
    portal: z.boolean().meta({
      description: 'Whether the signed-in person is a customer of the portal.',
    }),
  })
  .meta({ ref: 'PortalSession' });

const Me = z
  .object({
    contact: z.object({
      id: z.string(),
      name: z.string(),
      email: z.string().nullable(),
    }),
    company: z.object({
      id: z.string(),
      name: z.string(),
      shareTickets: z.boolean(),
    }),
  })
  .meta({ ref: 'PortalMe' });

const PortalFile = z
  .strictObject({
    id: z.string(),
    filename: z.string(),
    ext: z.string(),
    mimeType: z.string(),
    size: z.number().int(),
    createdAt: Instant,
    updatedAt: Instant,
    contentUrl: z.string(),
    inline: z.boolean(),
  })
  .meta({ ref: 'PortalFile' });

// Every field the portal answers is listed here; nothing else of a ticket ever leaves the server.
const ticketCore = {
  id: z.string(),
  number: z.number().int(),
  title: z.string(),
  customerStatus: CustomerStatusSchema,
  contact: z.object({ name: z.string() }),
  fromMe: z.boolean().meta({
    description:
      'The calling contact submitted it: the description is theirs. A colleague of the same name has not.',
  }),
  createdAt: Instant,
  lastActivityAt: Instant.meta({
    description:
      'The latest message by either side, or the submission: internal work never moves it.',
  }),
};

const PortalTicketSummary = z
  .strictObject({
    ...ticketCore,
    lastSupportReplyAt: Instant.nullable().meta({
      description: 'The latest support reply.',
    }),
  })
  .meta({ ref: 'PortalTicketSummary' });

const PortalTicket = z
  .strictObject({
    ...ticketCore,
    description: z.string().nullable(),
    canReply: z.boolean().meta({
      description:
        'True unless the ticket is closed: a message on a resolved ticket is recorded, and reopens it within the reopen period (`reopensOnReply`).',
    }),
    reopensOnReply: z.boolean().meta({
      description:
        'Whether a message now reopens the ticket: it is resolved, and within the reopen period.',
    }),
    canResolve: z
      .boolean()
      .meta({ description: 'True while the ticket is open.' }),
    descriptionFiles: z.array(PortalFile).meta({
      description: 'The files the ticket was submitted with.',
    }),
    closedReason: z.enum(['noReply']).nullable().meta({
      description:
        '`noReply` when the ticket closed by itself after waiting for the customer too long (the `waitingCustomer` preset); null otherwise.',
    }),
  })
  .meta({ ref: 'PortalTicket' });

const PortalMessage = z
  .strictObject({
    id: z.string(),
    at: Instant,
    kind: z.enum(['customer', 'support']),
    author: z.object({ name: z.string() }),
    fromMe: z.boolean().meta({
      description:
        'Written by the calling contact (in the portal, or recorded by support on their behalf); a colleague of the same name is not.',
    }),
    content: z.string(),
    files: z.array(PortalFile),
  })
  .meta({ ref: 'PortalMessage' });

const ListQuery = z.object({
  scope: z.enum(['mine', 'company']).default('mine').meta({
    description: '`company` needs the company to share tickets.',
  }),
  status: z.enum(['open', 'done', 'all']).default('all'),
  q: Search.meta({
    description: 'A number, with or without `#`, or words of the title.',
  }),
  group: z.enum(['status', 'contact']).optional().meta({
    description:
      'Keeps the groups together across pages, `sort` ordering within each: `status` by what the customer is told, waiting for them first; `contact` by who submitted the ticket.',
  }),
  page: Page,
  pageSize: PageSize,
  sort: z
    .enum(['lastActivityAt', 'createdAt', 'number'])
    .default('lastActivityAt')
    .meta({
      description:
        'The title does not sort: Chinese text does not order by pinyin in the database.',
    }),
  order: z.enum(['asc', 'desc']).default('desc'),
});
const TicketParams = z.object({ ticketId: Id });
const MessagesQuery = z.object({
  before: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
const MessagesMeta = z.object({
  hasMore: z.boolean(),
  cursor: z.string().nullable(),
});
const PortalFileIds = z
  .array(z.string().min(1).max(64))
  .max(50)
  .optional()
  .meta({
    description:
      'Ids of the caller’s own unattached uploads (`POST /api/supportFiles/uploadOne`) to send with it.',
  });
const CreateTicketInput = z.strictObject({
  title: z.string().trim().min(1).max(255),
  description: z.string().trim().min(1).max(30000),
  fileIds: PortalFileIds,
  impact: z.enum(TICKET_IMPACTS).optional().meta({
    description:
      'How far the problem reaches; leave it out when unsure. Sets the priority the ticket starts with, as configured.',
  }),
});
const CreateMessageInput = z.strictObject({
  content: z.string().trim().max(30000).default('').meta({
    description: 'May be empty when files are sent.',
  }),
  fileIds: PortalFileIds,
});
const ResolveHeader = z.object({
  'idempotency-key': z.string().min(1).max(200).optional(),
});

const accessDenied = () =>
  new ApiError({
    status: 'PERMISSION_DENIED',
    reason: 'PORTAL_ACCESS_DENIED',
    domain: SUPPORT_DOMAIN,
    message: 'The customer portal is for customers who may sign in to it.',
  });
/** The ticket moved on meanwhile: done already, or closed. */
const stateChanged = (message: string) =>
  new ApiError({
    status: 'ABORTED',
    reason: 'STATE_CHANGED',
    domain: SUPPORT_DOMAIN,
    message,
  });
const ticketNotFound = () =>
  new ApiError({
    status: 'NOT_FOUND',
    reason: 'TICKET_NOT_FOUND',
    domain: SUPPORT_DOMAIN,
    message: 'The ticket does not exist.',
  });

/** Whether this contact may use the portal now. */
function admitted(caller: PortalCaller | undefined): caller is PortalCaller {
  return Boolean(
    caller &&
    caller.contact.portalAccess &&
    caller.contact.employed &&
    caller.company.status === 'active',
  );
}

export interface PortalRouteDeps {
  database: DatabaseManager;
  runtime: () => LifecycleRuntime;
  appName: string;
  authenticate: MiddlewareHandler;
}

export function portalRoutes(deps: PortalRouteDeps): Hono<PortalEnv> {
  const { database, authenticate } = deps;
  const root = (): DatabaseConnection => database.connection();
  const routes = new Hono<PortalEnv>();

  const signedInUser = (c: Context<PortalEnv>) => {
    const auth = c.get('auth');
    if (!auth) throw new Error('The route runs without a session.');
    return auth.user.id;
  };

  /** The caller must be an admitted portal contact: anyone else, staff included, is refused. */
  const customersOnly: MiddlewareHandler<PortalEnv> = async (c, next) => {
    const caller = await portalContactOf(root(), signedInUser(c));
    if (!admitted(caller)) throw accessDenied();
    c.set('portal', caller);
    return next();
  };

  /** The tickets this caller may see, as a condition on `tickets`. */
  const visibleTo = (
    caller: PortalCaller,
    scope: 'mine' | 'any' | 'company',
  ) => {
    const contactId = str(caller.contact.id);
    const companyId = str(caller.company.id);
    const shares = Boolean(caller.company.shareTickets);
    return (
      query: ReturnType<
        ReturnType<DatabaseConnection['query']['selectFrom']>['selectAll']
      >,
    ) =>
      // Only what the customers submitted here: tickets staff entered by hand stay internal.
      (scope === 'mine' || !shares
        ? query.where('contactId', '=', contactId)
        : scope === 'company'
          ? query.where('companyId', '=', companyId)
          : query.where((eb) =>
              eb.or([
                eb('contactId', '=', contactId),
                eb('companyId', '=', companyId),
              ]),
            )
      ).where('source', '=', 'portal');
  };

  /** The ticket the URL names, when the caller may see it; 404 otherwise. Runs ahead of the validators. */
  const visibleTicket: MiddlewareHandler<PortalEnv> = async (c, next) => {
    const ticketId = c.req.param('ticketId') ?? '';
    const row = await visibleTo(
      c.get('portal'),
      'any',
    )(
      root().query.selectFrom('tickets').selectAll().where('id', '=', ticketId),
    ).executeTakeFirst();
    if (!row) throw ticketNotFound();
    return next();
  };

  const readTicket = async (c: Context<PortalEnv>, ticketId: string) => {
    const row = await visibleTo(
      c.get('portal'),
      'any',
    )(
      root().query.selectFrom('tickets').selectAll().where('id', '=', ticketId),
    ).executeTakeFirst();
    if (!row) throw ticketNotFound();
    return row;
  };

  /** List rows for the given tickets, with a fixed number of queries. */
  const summaries = async (caller: PortalCaller, rows: readonly Row[]) => {
    const ids = rows.map((row) => str(row.id));
    if (!ids.length) return [];
    const [substatuses, contacts, replies] = await Promise.all([
      root()
        .query.selectFrom('ticketSubstatuses')
        .select(['id', 'key'])
        .where('id', 'in', [
          ...new Set(rows.map((row) => str(row.substatusId))),
        ])
        .execute(),
      root()
        .query.selectFrom('contacts')
        .select(['id', 'name'])
        .where('id', 'in', [...new Set(rows.map((row) => str(row.contactId)))])
        .execute(),
      root()
        .query.selectFrom('ticketEntries')
        .select((eb) => ['ticketId', eb.fn.max('at').as('lastSupportReplyAt')])
        .where('ticketId', 'in', ids)
        .where('type', '=', 'reply')
        .groupBy('ticketId')
        .execute(),
    ]);
    const keys = new Map(substatuses.map((row) => [str(row.id), str(row.key)]));
    const names = new Map(contacts.map((row) => [str(row.id), str(row.name)]));
    const last = new Map(
      replies.map((row) => [str(row.ticketId), row.lastSupportReplyAt]),
    );
    return rows.map((row) => ({
      id: str(row.id),
      number: Number(row.number),
      title: str(row.title),
      customerStatus: customerStatus(
        row.status,
        keys.get(str(row.substatusId)),
      ),
      contact: { name: names.get(str(row.contactId)) ?? '' },
      fromMe: str(row.contactId) === str(caller.contact.id),
      createdAt: iso(row.createdAt),
      lastActivityAt: iso(row.customerActivityAt ?? row.createdAt),
      lastSupportReplyAt: last.get(str(row.id))
        ? iso(last.get(str(row.id)))
        : null,
    }));
  };

  /** Whether a finished ticket can still be reopened, as the lifecycle's `reopen` guard decides it. */
  const withinReopenPeriod = async (row: Row, now: Date): Promise<boolean> => {
    const until = reopenUntil(
      row.completedAt,
      await reopenWithinDays(deps.runtime(), row),
    );
    return until !== null && now <= until;
  };

  const detail = async (caller: PortalCaller, row: Row) => {
    const [summary] = await summaries(caller, [row]);
    const { lastSupportReplyAt: _reply, ...core } = summary;
    return {
      ...core,
      description:
        row.description === null || row.description === undefined
          ? null
          : str(row.description),
      canReply: core.customerStatus !== 'closed',
      canResolve: row.status !== 'done',
      reopensOnReply:
        core.customerStatus === 'resolved' &&
        (await withinReopenPeriod(row, new Date())),
      descriptionFiles:
        (await filesOf(root(), 'ticket', [str(row.id)])).get(str(row.id)) ?? [],
      closedReason:
        core.customerStatus === 'closed' && (await closedForNoReply(row))
          ? ('noReply' as const)
          : null,
    };
  };

  /** Whether the ticket's latest closing was the automatic one: an `autoClosed` activity since its completion. */
  const closedForNoReply = async (row: Row): Promise<boolean> => {
    const completedAt = row.completedAt ? new Date(iso(row.completedAt)) : null;
    if (!completedAt) return false;
    const entry = await root()
      .query.selectFrom('ticketEntries')
      .select('id')
      .where('ticketId', '=', str(row.id))
      .where('action', '=', 'autoClosed')
      .where('at', '>=', completedAt)
      .executeTakeFirst();
    return Boolean(entry);
  };

  /** Customer-visible entries as the conversation shows them; staff are named by display name only. */
  const messages = async (
    caller: PortalCaller,
    ticket: Row,
    rows: readonly Row[],
  ) => {
    const myUserId = str(caller.contact.userId);
    const myContactId = str(caller.contact.id);
    const [staff, customers] = await Promise.all([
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
    ]);
    const ticketContact = await root()
      .query.selectFrom('contacts')
      .select('name')
      .where('id', '=', str(ticket.contactId))
      .executeTakeFirst();
    // Only customer-visible entries reach here, so only their files: an internal note's never do.
    const files = await filesOf(
      root(),
      'ticketEntry',
      rows.filter((row) => row.customerVisible).map((row) => str(row.id)),
    );
    return rows.map((row) => {
      const kind =
        row.type === 'reply' ? ('support' as const) : ('customer' as const);
      const name =
        kind === 'support'
          ? (staff.get(str(row.actorId))?.name ?? '')
          : row.actorType === 'customer'
            ? (customers.get(str(row.actorId))?.name ??
              str(ticketContact?.name))
            : str(ticketContact?.name);
      // The same rule as the name: a portal message is its account's; one support recorded is the ticket contact's.
      const fromMe =
        kind === 'customer' &&
        (row.actorType === 'customer'
          ? str(row.actorId) === myUserId
          : str(ticket.contactId) === myContactId);
      return {
        id: str(row.id),
        at: iso(row.at),
        kind,
        author: { name },
        fromMe,
        content: str(row.content),
        files: files.get(str(row.id)) ?? [],
      };
    });
  };

  const visibleEntries = (ticketId: string) =>
    root()
      .query.selectFrom('ticketEntries')
      .selectAll()
      .where('ticketId', '=', ticketId)
      .where('customerVisible', '=', true)
      .where('type', 'in', ['customerMessage', 'reply']);

  routes.get(
    '/portal/session',
    authenticate,
    describeRoute({
      tags,
      summary: 'Tell a customer from a colleague',
      operationId: 'getPortalSession',
      description:
        'Any signed-in person: whether they are a customer of the portal, so the application can send them to it. Never refused for staff.',
      responses: {
        '200': dataResponse(Session),
        '401': apiErrorResponse(401),
        '500': apiErrorResponse(500),
      },
    }),
    async (c) =>
      c.json({
        data: {
          portal: admitted(await portalContactOf(root(), signedInUser(c))),
        },
      }),
  );

  routes.get(
    '/portal/me',
    authenticate,
    customersOnly,
    describeRoute({
      tags,
      summary: 'Get the signed-in customer',
      operationId: 'getPortalMe',
      description:
        'A customer of the portal: their contact and company. Anyone else, staff included, is refused with `PORTAL_ACCESS_DENIED`.',
      responses: { '200': dataResponse(Me), ...apiErrorResponses },
    }),
    (c) => {
      const { contact, company } = c.get('portal');
      return c.json({
        data: {
          contact: {
            id: str(contact.id),
            name: str(contact.name),
            email: contact.email ? str(contact.email) : null,
          },
          company: {
            id: str(company.id),
            name: str(company.name),
            shareTickets: Boolean(company.shareTickets),
          },
        },
      });
    },
  );

  routes.get(
    '/portal/tickets',
    authenticate,
    customersOnly,
    describeRoute({
      tags,
      summary: 'List the customer’s tickets',
      operationId: 'listPortalTickets',
      description:
        'The caller’s own tickets submitted in the portal, or with `scope=company` every portal ticket of their company when it shares tickets, whatever their status unless `status` says; latest activity first.',
      responses: {
        '200': listResponse(PortalTicketSummary, ListMeta),
        ...apiErrorResponses,
      },
    }),
    apiValidator('query', ListQuery),
    async (c) => {
      const { scope, status, q, group, page, pageSize, sort, order } =
        c.req.valid('query');
      const caller = c.get('portal');
      if (scope === 'company' && !caller.company.shareTickets)
        throw new ApiError({
          status: 'PERMISSION_DENIED',
          reason: 'PORTAL_SHARING_OFF',
          domain: SUPPORT_DOMAIN,
          message: 'Your company does not share tickets among its contacts.',
        });
      const number = q ? /^(?:#|NS-)?(\d{1,9})$/i.exec(q.trim()) : null;
      const filtered = () => {
        let query = visibleTo(
          caller,
          scope,
        )(root().query.selectFrom('tickets').selectAll());
        if (status === 'open')
          query = query.where('status', 'in', ['pending', 'paused']);
        if (status === 'done') query = query.where('status', '=', 'done');
        if (q)
          query = query.where((eb) =>
            eb.or([
              eb('title', 'like', `%${q}%`),
              ...(number ? [eb('number', '=', Number(number[1]))] : []),
            ]),
          );
        return query;
      };
      const ordered = () =>
        (group === 'contact'
          ? filtered().orderBy('contactId', 'asc')
          : filtered()
        )
          .orderBy(
            sort === 'lastActivityAt' ? 'customerActivityAt' : sort,
            order,
          )
          .orderBy('createdAt', order)
          .orderBy('id', 'asc');
      // What the customer is told comes from a ticket's status and sub-status, which the database cannot order by here:
      // the customer's tickets are ranked in memory, keeping `sort` within each status, and only the page is read in full.
      const byStatus = async () => {
        const [candidates, substatuses] = await Promise.all([
          ordered()
            .clearSelect()
            .select(['id', 'status', 'substatusId'])
            .execute(),
          root()
            .query.selectFrom('ticketSubstatuses')
            .select(['id', 'key'])
            .execute(),
        ]);
        const keys = new Map(
          substatuses.map((row) => [str(row.id), str(row.key)]),
        );
        const rank = (row: Row) =>
          CUSTOMER_STATUS_GROUPS.indexOf(
            customerStatus(row.status, keys.get(str(row.substatusId))),
          );
        const ids = [...candidates]
          .sort((a, b) => rank(a) - rank(b))
          .slice((page - 1) * pageSize, page * pageSize)
          .map((row) => str(row.id));
        const found = ids.length
          ? await filtered().where('id', 'in', ids).execute()
          : [];
        const byId = new Map<string, Row>(
          found.map((row) => [str(row.id), row]),
        );
        return {
          rows: ids.flatMap<Row>((id) => byId.get(id) ?? []),
          total: candidates.length,
        };
      };
      const { rows, total } =
        group === 'status'
          ? await byStatus()
          : await Promise.all([
              ordered()
                .limit(pageSize)
                .offset((page - 1) * pageSize)
                .execute(),
              filtered()
                .clearSelect()
                .select((eb) => [eb.fn.countAll<number>().as('total')])
                .executeTakeFirst(),
            ]).then(([listed, counted]) => ({
              rows: listed,
              total: Number(counted?.total ?? 0),
            }));
      return c.json({
        data: await summaries(caller, rows),
        meta: { page, pageSize, total },
      });
    },
  );

  routes.post(
    '/portal/tickets',
    authenticate,
    customersOnly,
    describeRoute({
      tags,
      summary: 'Submit a ticket',
      operationId: 'createPortalTicket',
      description:
        'A ticket for the caller and their company, from the portal. Send an `Idempotency-Key`: a repeated request answers the ticket it created.',
      responses: {
        '201': dataResponse(PortalTicket, 'The submitted ticket.'),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'The operation key is invalid or expired.',
        ),
        '409': apiErrorResponse(
          409,
          'The operation key was used for another request (`OPERATION_CONFLICT`).',
        ),
      },
    }),
    apiValidator('header', IdempotencyHeader),
    apiValidator('json', CreateTicketInput),
    async (c) => {
      const input = c.req.valid('json');
      const key = c.req.valid('header')['idempotency-key'];
      const userId = signedInUser(c);
      const { contact, company } = c.get('portal');
      const result = await executeIdempotentMutation({
        connection: root(),
        key,
        principal: `${deps.appName}:${userId}`,
        operation: 'portal/tickets/create',
        input,
        authorize: () => undefined,
        authorizeReplay: async () => undefined,
        execute: async (transaction) =>
          createTicket(
            transaction,
            deps.runtime(),
            {
              title: input.title,
              description: input.description,
              companyId: str(company.id),
              contactId: str(contact.id),
              // The customer says how far it reaches, or that they are not sure; what that means for the queue is the
              // administrators' call.
              priority: (await readSetting(transaction, 'portalImpact')).values[
                input.impact ?? 'unsure'
              ],
              tagIds: [],
              ownerId: null,
              source: 'portal',
              impact: input.impact ?? null,
            },
            userId,
          ).then(async (created) => {
            await attachFiles(transaction, {
              fileIds: input.fileIds,
              ownerType: 'ticket',
              ownerId: created.id,
              actorId: userId,
            });
            return created;
          }),
      });
      c.header('Idempotency-Replayed', String(result.replayed));
      return c.json(
        {
          data: await detail(
            c.get('portal'),
            await readTicket(c, result.data.id),
          ),
        },
        201,
      );
    },
  );

  routes.get(
    '/portal/tickets/:ticketId',
    authenticate,
    customersOnly,
    visibleTicket,
    describeRoute({
      tags,
      summary: 'Get a ticket',
      operationId: 'getPortalTicket',
      description:
        'One of the caller’s portal tickets. The description is the customer’s first message; the conversation does not repeat it.',
      responses: {
        '200': dataResponse(PortalTicket),
        ...apiErrorResponses,
        '404': apiErrorResponse(
          404,
          'Not there, or not yours (`TICKET_NOT_FOUND`).',
        ),
      },
    }),
    apiValidator('param', TicketParams),
    async (c) =>
      c.json({
        data: await detail(
          c.get('portal'),
          await readTicket(c, c.req.valid('param').ticketId),
        ),
      }),
  );

  routes.get(
    '/portal/tickets/:ticketId/messages',
    authenticate,
    customersOnly,
    visibleTicket,
    describeRoute({
      tags,
      summary: 'List a ticket’s conversation',
      operationId: 'listPortalTicketMessages',
      description:
        'The customer’s messages and the support replies, nothing else. Pages backwards from the newest; each page is in ascending order.',
      responses: {
        '200': listResponse(PortalMessage, MessagesMeta),
        ...apiErrorResponses,
        '404': apiErrorResponse(
          404,
          'Not there, or not yours (`TICKET_NOT_FOUND`).',
        ),
      },
    }),
    apiValidator('param', TicketParams),
    apiValidator('query', MessagesQuery),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      const { before, limit } = c.req.valid('query');
      const ticket = await readTicket(c, ticketId);
      const cursor = before ? decodeCursor(before) : null;
      if (before && !cursor)
        throw new ApiError({
          status: 'INVALID_ARGUMENT',
          reason: 'INVALID_INPUT',
          domain: SUPPORT_DOMAIN,
          message: 'The cursor is not one this list gave.',
          fieldViolations: [
            { field: 'before', description: 'Unknown cursor.' },
          ],
        });
      let query = visibleEntries(ticketId);
      if (cursor) query = query.where('id', '<', cursor);
      const rows = await query
        .orderBy('id', 'desc')
        .limit(limit + 1)
        .execute();
      const hasMore = rows.length > limit;
      const page = rows.slice(0, limit).reverse();
      const oldest = page[0];
      return c.json({
        data: await messages(c.get('portal'), ticket, page),
        meta: {
          hasMore,
          cursor: hasMore && oldest ? encodeCursor(oldest) : null,
        },
      });
    },
  );

  routes.post(
    '/portal/tickets/:ticketId/messages',
    authenticate,
    customersOnly,
    visibleTicket,
    describeRoute({
      tags,
      summary: 'Reply on a ticket',
      operationId: 'createPortalTicketMessage',
      description:
        'A message from the customer. On a ticket waiting for them it resumes the ticket; on a resolved one it reopens the ticket within the reopen period, and is only recorded after it; a closed one takes none. Send an `Idempotency-Key`.',
      responses: {
        '201': dataResponse(
          z.object({ message: PortalMessage, ticket: PortalTicket }),
          'The message, and the ticket as it now stands.',
        ),
        ...apiErrorResponses,
        '404': apiErrorResponse(
          404,
          'Not there, or not yours (`TICKET_NOT_FOUND`).',
        ),
        '409': apiErrorResponse(
          409,
          'The ticket is closed (`STATE_CHANGED`), it changed while the message was written (`RECORD_CHANGED`, `CONFLICT`), or the operation key was used for another request (`OPERATION_CONFLICT`).',
        ),
      },
    }),
    apiValidator('param', TicketParams),
    apiValidator('header', IdempotencyHeader),
    apiValidator('json', CreateMessageInput),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      const { content, fileIds } = c.req.valid('json');
      if (!content && !fileIds?.length)
        throw new ApiError({
          status: 'INVALID_ARGUMENT',
          reason: 'INVALID_INPUT',
          domain: SUPPORT_DOMAIN,
          message: 'Write something or attach a file.',
          fieldViolations: [
            {
              field: 'content',
              reason: 'INVALID_INPUT',
              description: 'Write something or attach a file.',
            },
          ],
        });
      const key = c.req.valid('header')['idempotency-key'];
      const userId = signedInUser(c);
      const runtime = deps.runtime();
      // Read before the transaction: it reads on a connection of its own, and the transaction holds one.
      const reopenDays = await reopenWithinDays(runtime, null);
      let result;
      try {
        result = await executeIdempotentMutation({
          connection: root(),
          key,
          principal: `${deps.appName}:${userId}`,
          operation: `portal/tickets/${ticketId}/messages`,
          input: { content, fileIds },
          authorize: () => undefined,
          authorizeReplay: async () => undefined,
          execute: async (transaction) => {
            const tickets = transaction.repository('tickets');
            let row = await tickets.findOne({ filter: { id: ticketId } });
            if (!row) throw ticketNotFound();
            if (row.status === 'done') {
              const substatus = await transaction.query
                .selectFrom('ticketSubstatuses')
                .select('key')
                .where('id', '=', str(row.substatusId))
                .executeTakeFirst();
              if (substatus?.key === 'closed')
                throw stateChanged('The ticket is closed.');
            }
            const now = new Date();
            // Writing again is how a customer says the problem is not solved.
            const until = reopenUntil(row.completedAt, reopenDays);
            const reopens =
              row.status === 'done' && until !== null && now <= until;
            const entry = await appendEntry(transaction, {
              ticketId,
              at: now,
              type: 'customerMessage',
              actorType: 'customer',
              actorId: userId,
              content: content || null,
              customerVisible: true,
              fileIds,
            });
            if (row.status === 'paused') {
              await runtime.fire(
                TICKET_LIFECYCLE,
                ticketId,
                'customerReplied',
                {
                  actor: { id: userId },
                  requestId: `customerReplied:${key}`,
                  transaction,
                },
              );
              row = (await tickets.findOne({ filter: { id: ticketId } }))!;
            }
            if (reopens) {
              await runtime.fire(TICKET_LIFECYCLE, ticketId, 'reopen', {
                actor: { id: userId },
                requestId: `customerReopened:${key}`,
                transaction,
              });
              row = (await tickets.findOne({ filter: { id: ticketId } }))!;
            }
            const changes = slaOnCustomerMessage(
              slaPolicyOfRow(row),
              slaRecordOf(row),
              now,
            );
            if (
              !(await updateTicketIf(
                transaction,
                ticketId,
                Number(row.lifecycleVersion),
                {
                  ...(changes ? slaValues(changes) : {}),
                  updatedAt: now,
                },
              ))
            )
              throw new ApiError({
                status: 'ABORTED',
                reason: 'RECORD_CHANGED',
                domain: SUPPORT_DOMAIN,
                message: 'The ticket changed while the message was written.',
              });
            return { entryId: str(entry.id) };
          },
        });
      } catch (error) {
        throw lifecycleApiError(error);
      }
      c.header('Idempotency-Replayed', String(result.replayed));
      const ticket = await readTicket(c, ticketId);
      const entry = await visibleEntries(ticketId)
        .where('id', '=', result.data.entryId)
        .executeTakeFirst();
      const [message] = await messages(
        c.get('portal'),
        ticket,
        entry ? [entry] : [],
      );
      return c.json(
        {
          data: {
            message: message,
            ticket: await detail(c.get('portal'), ticket),
          },
        },
        201,
      );
    },
  );

  routes.post(
    '/portal/tickets/:ticketId/resolve',
    authenticate,
    customersOnly,
    visibleTicket,
    describeRoute({
      tags,
      summary: 'Confirm a ticket is resolved',
      operationId: 'resolvePortalTicket',
      description:
        'The customer confirms the problem is solved: the ticket is done, recorded as theirs. An `Idempotency-Key` makes a repeated request a replay.',
      responses: {
        '200': dataResponse(PortalTicket),
        ...apiErrorResponses,
        '404': apiErrorResponse(
          404,
          'Not there, or not yours (`TICKET_NOT_FOUND`).',
        ),
        '409': apiErrorResponse(
          409,
          'The ticket is done already, or changed meanwhile (`STATE_CHANGED`).',
        ),
      },
    }),
    apiValidator('param', TicketParams),
    apiValidator('header', ResolveHeader),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      const key = c.req.valid('header')['idempotency-key'];
      const userId = signedInUser(c);
      const row = await readTicket(c, ticketId);
      try {
        await deps
          .runtime()
          .fire(TICKET_LIFECYCLE, ticketId, 'customerResolved', {
            actor: { id: userId },
            requestId: `customerResolved:${key ?? randomUUID()}`,
          });
      } catch (error) {
        if (
          row.status === 'done' ||
          (error instanceof LifecycleError &&
            (error.code === 'INVALID_STATE' || error.code === 'CONFLICT'))
        )
          throw stateChanged('The ticket is done already.');
        throw lifecycleApiError(error);
      }
      return c.json({
        data: await detail(c.get('portal'), await readTicket(c, ticketId)),
      });
    },
  );

  return routes;
}
