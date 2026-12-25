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
import {
  isUniqueConstraintViolation,
  type DatabaseConnection,
  type DatabaseManager,
  type Expression,
  type ExpressionBuilder,
  type SqlBool,
} from '@nocobase/db';
import { LifecycleError, type LifecycleRuntime } from '@nocobase/lifecycle';
import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { z } from 'zod';

import type { SupportApiConfig } from '../../config/support-api.js';
import { reopenUntil, TICKET_LIFECYCLE } from '../../lifecycles/tickets.js';
import { take } from '../../support/api-limits.js';
import { readSetting, serviceExpiringDays } from '../../support/settings.js';
import {
  localDate,
  serviceTermStatus,
  TICKET_IMPACTS,
  TICKET_TITLE_WIDTH,
} from '../../support/values.js';
import { attachFiles, filesOf } from '../../support/files.js';
import {
  portalAccess,
  type PortalCaller,
  portalAdmitted,
  portalContactOf,
} from '../../support/portal.js';
import { recordCustomerMessage } from '../../support/customer-message.js';
import {
  CUSTOMER_STATUSES,
  customerStatus,
  type CustomerStatus,
} from '../../support/customer-status.js';
import { excerpt } from '../../support/inbox.js';
import { aggregateInstant, toDate } from '../../support/ticket-rows.js';
import {
  reopenWithinDays,
  createTicket,
  customerContacts,
  userNames,
} from '../../support/tickets.js';
import { rateLimited } from './api-limits.js';
import {
  ListMeta,
  NameWithin,
  Page,
  PageSize,
  RequestText,
  Search,
  SUPPORT_DOMAIN,
} from './shared.js';
import { lifecycleApiError } from './ticket-access.js';
import { IdempotencyHeader } from './ticket-schemas.js';
import { decodeCursor, encodeCursor } from './tickets.js';

// The customer portal: what a contact who signs in sees and does. It answers only to the account of an employed
// contact with portal access in an active company, and authorizes by that link alone — never by business
// permissions, which customers do not have. A contact sees their own tickets, and their company's when it shares
// tickets; only the customer-visible part of a ticket is ever answered: its title, description, a customer-facing
// status, and the conversation of customer messages and support replies. Every 404 means "not there or not yours".

type Row = Record<string, unknown>;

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

/** A message as one line of plain words, for a list: its Markdown and the files written into it left out. */
const messagePreview = (content: unknown): string | null => {
  const words = str(content)
    .replace(/!\[[^\]]*\]\([^)]*\)/gu, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/gu, '$1')
    .replace(/^\s{0,3}(?:#{1,6}|>|[-*+]|\d+\.)\s+/gmu, '')
    .replace(/[*_~`]+/gu, '');
  return excerpt(words, 160) || null;
};

/** Whether the latest support reply came after the customer last opened the ticket. */
const isUnread = (lastReply: unknown, readAt: string | undefined): boolean => {
  const reply = toDate(lastReply);
  if (!reply) return false;
  return !readAt || reply.getTime() > Date.parse(readAt);
};
/** The order of a list kept by what the customer is told: waiting for them, in progress, then what has ended. */
const TOLD_ORDER: readonly (readonly CustomerStatus[])[] = [
  ['waitingForYou'],
  ['inProgress'],
  ['resolved', 'closed'],
];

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
    unread: z.boolean().meta({
      description: 'A support reply came after the caller last opened it.',
    }),
    preview: z.string().nullable().meta({
      description:
        'The words of the latest message either side wrote, or of the submission: never internal work.',
    }),
  })
  .meta({ ref: 'PortalTicketSummary' });

const PortalTicket = z
  .strictObject({
    ...ticketCore,
    description: z.string().nullable(),
    canReply: z.boolean().meta({
      description:
        'True unless the ticket is finished and past the reopen period, or merged into another: within the period, a message reopens the ticket (`reopensOnReply`).',
    }),
    mergedInto: z
      .object({
        id: z.string(),
        number: z.number().int(),
        visible: z.boolean().meta({
          description:
            'Whether the customer can open it here: a ticket that did not come through the portal is followed up by its own channel.',
        }),
      })
      .nullable()
      .meta({
        description:
          'The ticket this one was merged into, where the conversation goes on; null when it was not merged.',
      }),
    reopensOnReply: z.boolean().meta({
      description:
        'Whether a message now reopens the ticket: it is finished, and within the reopen period.',
    }),
    reopenWithinDays: z.number().int().meta({
      description:
        'How many days after finishing a message still reopens the ticket, for telling the customer beforehand.',
    }),
    reopensUntil: z.string().nullable().meta({
      description:
        'When a message stops reopening the ticket, while one still does (`reopensOnReply`); null otherwise.',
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
    byAgent: z.boolean().meta({
      description:
        'A reply an agent sent itself, which its content also says; `author.name` is empty.',
    }),
    fromMe: z.boolean().meta({
      description:
        'Written by the calling contact (in the portal, or recorded by support on their behalf); a colleague of the same name is not.',
    }),
    content: z.string(),
    files: z.array(PortalFile),
  })
  .meta({ ref: 'PortalMessage' });

const PortalOverview = z
  .strictObject({
    services: z
      .array(
        z.object({
          id: z.string(),
          name: z.string(),
          status: z.enum(['notStarted', 'active', 'expiring']),
          startDate: z.string(),
          endDate: z.string(),
        }),
      )
      .meta({ description: 'The company’s services not yet over.' }),
    submitters: z
      .array(
        z.object({
          id: z.string(),
          name: z.string(),
          ticketCount: z.number().int(),
        }),
      )
      .meta({
        description:
          'Who submitted the tickets of the asked scope, and how many, most first.',
      }),
    counts: z
      .object(
        Object.fromEntries(
          CUSTOMER_STATUSES.map((status) => [status, z.number().int()]),
        ) as Record<CustomerStatus, z.ZodNumber>,
      )
      .meta({ description: 'The tickets of the asked scope by status.' }),
  })
  .meta({ ref: 'PortalOverview' });

const ListQuery = z.object({
  scope: z.enum(['mine', 'company']).default('mine').meta({
    description: '`company` needs the company to share tickets.',
  }),
  status: z
    .enum(['open', 'done', 'all', ...CUSTOMER_STATUSES])
    .default('all')
    .meta({
      description:
        '`open` and `done` narrow by whether it is finished; the others by the status the customer is told.',
    }),
  q: Search.meta({
    description:
      'Part of a number, with or without `#`, or words of the title.',
  }),
  contactId: z.string().optional().meta({
    description:
      'Only what this contact submitted. Among the company’s; one’s own are all one’s own.',
  }),
  group: z.enum(['status']).optional().meta({
    description:
      'Keeps what the customer is told in order across pages, `sort` ordering within: waiting for them, then in progress, then what has ended, resolved and closed together.',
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
  title: NameWithin(TICKET_TITLE_WIDTH, 255),
  description: RequestText.pipe(z.string().min(1)),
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

export interface PortalRouteDeps {
  database: DatabaseManager;
  runtime: () => LifecycleRuntime;
  appName: string;
  authenticate: MiddlewareHandler;
  limits: () => SupportApiConfig;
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

  /**
   * The caller must be an admitted portal contact: anyone else, staff included, is refused. While the portal is off they
   * are refused too, as `PORTAL_CLOSED`; `/portal/session` still counts them, so they land on the page that says so.
   */
  const customersOnly: MiddlewareHandler<PortalEnv> = async (c, next) => {
    const caller = await portalAccess(
      root(),
      await portalContactOf(root(), signedInUser(c)),
    );
    if (caller instanceof ApiError) throw caller;
    c.set('portal', caller);
    return next();
  };

  /** What one customer may send in a minute, as one API access may: a script in their session, not a person, meets it. */
  const writes: MiddlewareHandler<PortalEnv> = async (c, next) => {
    const decision = await take(
      root(),
      `portal:${signedInUser(c)}`,
      'write',
      deps.limits().writesPerMinute,
    );
    return decision.allowed
      ? next()
      : rateLimited(c, 'write', decision.retryAfter);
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

  /** A ticket the customer is told is in one of these, as a condition on `tickets`: `customerStatus`, asked in SQL. */
  const toldCondition = async () => {
    const substatuses = await root()
      .query.selectFrom('ticketSubstatuses')
      .select(['id', 'key'])
      .execute();
    const idsOf = (key: string) => {
      const ids = substatuses
        .filter((row) => row.key === key)
        .map((row) => str(row.id));
      // `in` an empty list is not valid SQL: no id is this one, so nothing matches.
      return ids.length ? ids : [''];
    };
    const closed = idsOf('closed');
    const waiting = idsOf('waitingCustomer');
    return (statuses: readonly CustomerStatus[]) =>
      (eb: ExpressionBuilder): Expression<SqlBool> => {
        const outside = (ids: readonly string[]) =>
          eb.or([
            eb('substatusId', 'is', null),
            eb('substatusId', 'not in', [...ids]),
          ]);
        const is: Record<CustomerStatus, () => Expression<SqlBool>> = {
          waitingForYou: () =>
            eb.and([
              eb('status', '=', 'paused'),
              eb('substatusId', 'in', waiting),
            ]),
          inProgress: () =>
            eb.and([
              eb('status', '!=', 'done'),
              eb.or([eb('status', '!=', 'paused'), outside(waiting)]),
            ]),
          resolved: () => eb.and([eb('status', '=', 'done'), outside(closed)]),
          closed: () =>
            eb.and([
              eb('status', '=', 'done'),
              eb('substatusId', 'in', closed),
            ]),
        };
        return eb.or(statuses.map((status) => is[status]()));
      };
  };

  /** List rows for the given tickets, with a fixed number of queries. */
  const summaries = async (caller: PortalCaller, rows: readonly Row[]) => {
    const ids = rows.map((row) => str(row.id));
    if (!ids.length) return [];
    const [substatuses, contacts, replies, reads, latest] = await Promise.all([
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
      root()
        .query.selectFrom('portalTicketReads')
        .select(['ticketId', 'readAt'])
        .where('ticketId', 'in', ids)
        .where('userId', '=', str(caller.contact.userId))
        .execute(),
      root()
        .query.selectFrom('ticketEntries')
        .select((eb) => ['ticketId', eb.fn.max('at').as('at')])
        .where('ticketId', 'in', ids)
        .where('customerVisible', '=', true)
        .where('type', 'in', ['reply', 'customerMessage'])
        .where('content', 'is not', null)
        .groupBy('ticketId')
        .execute(),
    ]);
    // The aggregates' times, read as the instants they are.
    const latestOf = latest.map((row) => ({
      ticketId: str(row.ticketId),
      at: aggregateInstant(root(), row.at),
    }));
    // The latest message of each ticket, read only for those that have one.
    const latestRows = latest.length
      ? await root()
          .query.selectFrom('ticketEntries')
          .select(['ticketId', 'at', 'content'])
          .where(
            'ticketId',
            'in',
            latestOf.map((row) => row.ticketId),
          )
          .where(
            'at',
            'in',
            latestOf.map((row) => row.at),
          )
          .where('customerVisible', '=', true)
          .where('type', 'in', ['reply', 'customerMessage'])
          .where('content', 'is not', null)
          .execute()
      : [];
    const latestAt = new Map(
      latestOf.map((row) => [row.ticketId, iso(row.at)]),
    );
    const latestWords = new Map(
      latestRows
        .filter((row) => iso(row.at) === latestAt.get(str(row.ticketId)))
        .map((row) => [str(row.ticketId), row.content]),
    );
    const keys = new Map(substatuses.map((row) => [str(row.id), str(row.key)]));
    const names = new Map(contacts.map((row) => [str(row.id), str(row.name)]));
    const last = new Map(
      replies.map((row) => [
        str(row.ticketId),
        aggregateInstant(root(), row.lastSupportReplyAt),
      ]),
    );
    const readAt = new Map(
      reads.map((row) => [str(row.ticketId), iso(row.readAt)]),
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
      unread: isUnread(last.get(str(row.id)), readAt.get(str(row.id))),
      preview: messagePreview(latestWords.get(str(row.id)) ?? row.description),
    }));
  };

  const detail = async (caller: PortalCaller, row: Row) => {
    const [summary] = await summaries(caller, [row]);
    const {
      lastSupportReplyAt: _reply,
      unread: _unread,
      preview: _preview,
      ...core
    } = summary;
    const reopenDays = await reopenWithinDays(deps.runtime(), row);
    const until = reopenUntil(row.completedAt, reopenDays);
    // Merged into another: no message goes on here, and the customer is sent to that ticket.
    const mergedInto = row.mergedIntoId
      ? await root()
          .repository('tickets')
          .findOne({
            filter: { id: str(row.mergedIntoId) },
            select: (s) => s.fields('id', 'number'),
          })
      : undefined;
    // Whether the customer sees it here, as they see any ticket: one from mail or a chat is followed up there.
    const mergedVisible = mergedInto
      ? Boolean(
          await visibleTo(
            caller,
            'any',
          )(
            root()
              .query.selectFrom('tickets')
              .selectAll()
              .where('id', '=', str(mergedInto.id)),
          ).executeTakeFirst(),
        )
      : false;
    const reopens =
      !mergedInto &&
      row.status === 'done' &&
      until !== null &&
      new Date() <= until;
    return {
      ...core,
      description:
        row.description === null || row.description === undefined
          ? null
          : str(row.description),
      canReply: !mergedInto && (reopens || row.status !== 'done'),
      mergedInto: mergedInto
        ? {
            id: str(mergedInto.id),
            number: Number(mergedInto.number),
            visible: mergedVisible,
          }
        : null,
      canResolve: row.status !== 'done',
      reopensOnReply: reopens,
      reopenWithinDays: reopenDays,
      reopensUntil: reopens && until ? until.toISOString() : null,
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
        byAgent: kind === 'support' && row.actorType === 'agent',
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
      'x-agent-read-opt-out':
        'The customer portal: for signed-in customers, not agent credentials.',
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
          portal: portalAdmitted(
            await portalContactOf(root(), signedInUser(c)),
          ),
        },
      }),
  );

  routes.get(
    '/portal/me',
    authenticate,
    customersOnly,
    describeRoute({
      'x-agent-read-opt-out':
        'The customer portal: for signed-in customers, not agent credentials.',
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
    '/portal/overview',
    authenticate,
    customersOnly,
    describeRoute({
      'x-agent-read-opt-out':
        'The customer portal: for signed-in customers, not agent credentials.',
      tags,
      summary: 'Get the customer’s overview',
      operationId: 'getPortalOverview',
      description:
        'What stands beside the list of tickets: the company’s services not yet over, with their dates but not their targets, and how the tickets of the scope stand. `company` needs the company to share tickets.',
      responses: {
        '200': dataResponse(PortalOverview),
        ...apiErrorResponses,
      },
    }),
    apiValidator(
      'query',
      z.object({
        scope: z.enum(['mine', 'company']).default('mine'),
        contactId: z.string().optional(),
      }),
    ),
    async (c) => {
      const caller = c.get('portal');
      const { scope, contactId } = c.req.valid('query');
      if (scope === 'company' && !caller.company.shareTickets)
        throw new ApiError({
          status: 'PERMISSION_DENIED',
          reason: 'PORTAL_SHARING_OFF',
          domain: SUPPORT_DOMAIN,
          message: 'Your company does not share tickets among its contacts.',
        });
      const connection = root();
      const today = localDate();
      const [terms, expiringDays, tickets, substatuses] = await Promise.all([
        connection.query
          .selectFrom('companyServices')
          .innerJoin('services', 'services.id', 'companyServices.serviceId')
          .select([
            'companyServices.id as id',
            'services.name as name',
            'companyServices.startDate as startDate',
            'companyServices.endDate as endDate',
          ])
          .where('companyServices.companyId', '=', str(caller.company.id))
          .orderBy('companyServices.endDate', 'desc')
          .execute(),
        serviceExpiringDays(connection),
        visibleTo(
          caller,
          scope,
        )(
          connection.query
            .selectFrom('tickets')
            .select((eb) => [
              'status',
              'substatusId',
              'contactId',
              eb.fn.countAll<number>().as('total'),
            ])
            .groupBy(['status', 'substatusId', 'contactId']),
        ).execute(),
        connection.query
          .selectFrom('ticketSubstatuses')
          .select(['id', 'key'])
          .execute(),
      ]);
      const submitterIds = [
        ...new Set(tickets.map((ticket) => str(ticket.contactId))),
      ];
      const submitters = submitterIds.length
        ? await connection.query
            .selectFrom('contacts')
            .select(['id', 'name'])
            .where('id', 'in', submitterIds)
            .execute()
        : [];
      const services = terms.flatMap((term) => {
        const dates = {
          startDate: str(term.startDate).slice(0, 10),
          endDate: str(term.endDate).slice(0, 10),
        };
        const status = serviceTermStatus(dates, today, expiringDays);
        return status === 'expired'
          ? []
          : [{ id: str(term.id), name: str(term.name), status, ...dates }];
      });
      const keys = new Map(
        substatuses.map((row) => [str(row.id), str(row.key)]),
      );
      const counts = Object.fromEntries(
        CUSTOMER_STATUSES.map((status) => [status, 0]),
      ) as Record<CustomerStatus, number>;
      for (const ticket of tickets) {
        if (contactId && str(ticket.contactId) !== contactId) continue;
        counts[
          customerStatus(ticket.status, keys.get(str(ticket.substatusId)))
        ] += Number(ticket.total);
      }
      return c.json({
        data: {
          services,
          // Whoever submits the most is likeliest to be looked for.
          submitters: submitters
            .map((row) => ({
              id: str(row.id),
              name: str(row.name),
              ticketCount: tickets
                .filter((ticket) => str(ticket.contactId) === str(row.id))
                .reduce((sum, ticket) => sum + Number(ticket.total), 0),
            }))
            .sort(
              (a, b) =>
                b.ticketCount - a.ticketCount || a.name.localeCompare(b.name),
            ),
          counts,
        },
      });
    },
  );

  routes.get(
    '/portal/tickets',
    authenticate,
    customersOnly,
    describeRoute({
      'x-agent-read-opt-out':
        'The customer portal: for signed-in customers, not agent credentials.',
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
      const {
        scope,
        status,
        q,
        contactId,
        group,
        page,
        pageSize,
        sort,
        order,
      } = c.req.valid('query');
      const caller = c.get('portal');
      if (scope === 'company' && !caller.company.shareTickets)
        throw new ApiError({
          status: 'PERMISSION_DENIED',
          reason: 'PORTAL_SHARING_OFF',
          domain: SUPPORT_DOMAIN,
          message: 'Your company does not share tickets among its contacts.',
        });
      const number = q ? /^(?:#|NS-)?(\d{1,9})$/i.exec(q.trim()) : null;
      // Any part of a number finds it, as people recall one by a few digits. Worked out here, as the column is not text.
      const numbered = number
        ? (
            await visibleTo(
              caller,
              scope,
            )(
              root().query.selectFrom('tickets').select(['id', 'number']),
            ).execute()
          )
            .filter((row) => String(row.number).includes(number[1] ?? ''))
            .map((row) => str(row.id))
        : [];
      const told = (CUSTOMER_STATUSES as readonly string[]).includes(status)
        ? (status as CustomerStatus)
        : null;
      const toldIs = told || group === 'status' ? await toldCondition() : null;
      const filtered = () => {
        let query = visibleTo(
          caller,
          scope,
        )(root().query.selectFrom('tickets').selectAll());
        if (status === 'open')
          query = query.where('status', 'in', ['open', 'paused']);
        if (status === 'done') query = query.where('status', '=', 'done');
        if (contactId) query = query.where('contactId', '=', contactId);
        if (told && toldIs) query = query.where(toldIs([told]));
        if (q)
          query = query.where((eb) =>
            eb.or([
              // Lower-cased on both sides: LIKE ignores case on SQLite and MySQL but not on PostgreSQL.
              eb(eb.fn.lower('title'), 'like', `%${q.toLowerCase()}%`),
              ...(numbered.length > 0 ? [eb('id', 'in', numbered)] : []),
            ]),
          );
        return query;
      };
      const ordered = () =>
        filtered()
          .orderBy(
            sort === 'lastActivityAt' ? 'customerActivityAt' : sort,
            order,
          )
          .orderBy('createdAt', order)
          .orderBy('id', 'asc');
      // By what the customer is told, `sort` ordering within each: one after another, so only the page is ever read.
      const byStatus = async () => {
        const counts = await Promise.all(
          TOLD_ORDER.map((statuses) =>
            filtered()
              .where(toldIs!(statuses))
              .clearSelect()
              .select((eb) => [eb.fn.countAll<number>().as('total')])
              .executeTakeFirst(),
          ),
        );
        const listed: Row[] = [];
        let skip = (page - 1) * pageSize;
        for (const [index, statuses] of TOLD_ORDER.entries()) {
          const count = Number(counts[index]?.total ?? 0);
          const wanted = pageSize - listed.length;
          if (wanted > 0 && skip < count)
            listed.push(
              ...(await ordered()
                .where(toldIs!(statuses))
                .limit(wanted)
                .offset(skip)
                .execute()),
            );
          skip = Math.max(0, skip - count);
        }
        return {
          rows: listed,
          total: counts.reduce((sum, row) => sum + Number(row?.total ?? 0), 0),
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
    writes,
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
      'x-agent-read-opt-out':
        'The customer portal: for signed-in customers, not agent credentials.',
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
      'x-agent-read-opt-out':
        'The customer portal: for signed-in customers, not agent credentials.',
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
    writes,
    visibleTicket,
    describeRoute({
      tags,
      summary: 'Reply on a ticket',
      operationId: 'createPortalTicketMessage',
      description:
        'A message from the customer. On a paused ticket it resumes the ticket; on a finished one it reopens the ticket within the reopen period, and past it is refused. Send an `Idempotency-Key`.',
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
      // Read before the transaction: it reads on a connection of its own, and the transaction holds one. The ticket's
      // own period, as its page shows it, not the one set since.
      const reopenDays = await reopenWithinDays(
        runtime,
        await readTicket(c, ticketId),
      );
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
          execute: (transaction) =>
            recordCustomerMessage(transaction, runtime, {
              ticketId,
              reopenDays,
              actorId: userId,
              authorId: userId,
              content: content || null,
              fileIds,
              requestKey: key,
              refusal: stateChanged,
              notFound: ticketNotFound,
            }),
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
    '/portal/tickets/:ticketId/read',
    authenticate,
    customersOnly,
    visibleTicket,
    describeRoute({
      tags,
      summary: 'Mark a ticket as read',
      operationId: 'readPortalTicket',
      description:
        'The caller has seen the ticket as it stands: its `unread` is false until support replies again. Each customer has their own, and doing it twice changes nothing but the time.',
      responses: {
        '200': dataResponse(z.object({ readAt: Instant })),
        ...apiErrorResponses,
        '404': apiErrorResponse(
          404,
          'Not there, or not yours (`TICKET_NOT_FOUND`).',
        ),
      },
    }),
    apiValidator('param', TicketParams),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      const userId = str(c.get('portal').contact.userId);
      const readAt = new Date();
      const { query } = database.connection();
      const known = await query
        .selectFrom('portalTicketReads')
        .select('ticketId')
        .where('ticketId', '=', ticketId)
        .where('userId', '=', userId)
        .executeTakeFirst();
      // Two tabs can both be the first to open the ticket. Never move a newer read marker back.
      const advance = () =>
        query
          .updateTable('portalTicketReads')
          .set({ readAt })
          .where('ticketId', '=', ticketId)
          .where('userId', '=', userId)
          .where('readAt', '<', readAt)
          .execute();
      if (known) await advance();
      else {
        try {
          await query
            .insertInto('portalTicketReads')
            .values({ ticketId, userId, readAt })
            .execute();
        } catch (error) {
          if (!isUniqueConstraintViolation(error)) throw error;
          await advance();
        }
      }
      return c.json({ data: { readAt: readAt.toISOString() } });
    },
  );

  routes.post(
    '/portal/tickets/:ticketId/resolve',
    authenticate,
    customersOnly,
    writes,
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
