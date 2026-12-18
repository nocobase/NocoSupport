import { OPENING } from '../../providers/support-agents/translate.js';
import type { SupportMailService } from '../../providers/support-mail/service.js';
import type { SupportWhatsapp } from '../../providers/support-whatsapp.js';
import { randomUUID } from 'node:crypto';

import type { AuthorizationContext } from '@nocobase/app-plugin-authorization/server';
import {
  apiErrorResponse,
  apiErrorResponses,
  ApiError,
  apiValidator,
  dataResponse,
  describeRoute,
  emptyResponse,
  executeIdempotentMutation,
  listResponse,
} from '@nocobase/app-server/router';
import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';
import type { LifecycleRuntime } from '@nocobase/lifecycle';
import type { RepositorySort } from '@nocobase/repository-input';
import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { z } from 'zod';

import { TICKET_LIFECYCLE } from '../../lifecycles/tickets.js';
import {
  settleDraftOnReply,
  settleTriageTakenBack,
} from '../../support/agent-runs.js';
import { TICKETS_RESOURCE } from '../../support/resources.js';
import { writeTicketEntry } from '../../support/ticket-reply.js';
import { slaSchedule, startOfLocalDay } from '../../support/sla.js';
import { parseJson, slaRecordOf } from '../../support/ticket-rows.js';
import {
  activeUsers,
  appendEntry,
  createTicket,
  entryViews,
  reopenWithinDays,
  serviceOptionsOf,
  slaPolicyFor,
  ticketDetail,
  ticketSummaries,
  updateTicketIf,
  type TicketDetailView,
} from '../../support/tickets.js';
import {
  addDays,
  PRIORITIES,
  TICKET_STATES,
  type Priority,
} from '../../support/values.js';
import { ticketApprovalCount } from './approval-access.js';
import {
  attachFiles,
  deleteFiles,
  FILES_COLLECTION,
  filesOf,
} from '../../support/files.js';
import { deleteTicket } from '../../support/ticket-delete.js';
import {
  availableTransitions,
  denied,
  handleDenied,
  lifecycleApiError,
  reachesTicket,
  reachesTicketWith,
  ticketMerged,
  ticketNotFound,
  ticketPolicy,
} from './ticket-access.js';
import { linkedTaskCount } from './task-access.js';
import {
  CreatedEntries,
  CreateEntryInput,
  Entry as EntrySchema,
  EntryParams,
  CreateTicketInput,
  EntriesMeta,
  EntriesQuery,
  Entry,
  IdempotencyHeader,
  ListTicketsQuery,
  ServiceOption,
  TicketDetail as TicketDetailSchema,
  TicketParams,
  TicketSummary,
  ClaimTicketInput,
  UpdateNoteInput,
  UpdateTicketInput,
} from './ticket-schemas.js';
import {
  SUPPORT_DOMAIN,
  allOf,
  fieldError,
  ListMeta,
  policyOf,
  recordChanged,
  requireAction,
  str,
  precondition,
  userIdOf,
  type Condition,
  type SupportEnv,
} from './shared.js';

type Row = Record<string, unknown>;
type Sort = RepositorySort<Row>;

/** The part of a policy-bound Repository a paged list needs. */
interface PagedReader {
  count(options: { filter?: Condition }): Promise<number>;
  findMany(options: {
    filter?: Condition;
    sort: Sort;
    limit: number;
    offset: number;
  }): Promise<Row[]>;
}

const tags = ['Tickets'];
const view = { resource: TICKETS_RESOURCE, action: 'view' } as const;

interface Bucket {
  where: Condition | undefined;
  sort: Sort;
}

const and = (
  conditions: readonly (Condition | false | undefined | null | '')[],
) => allOf(conditions).filter;

/**
 * Pages through `buckets` as if they were one list in that order: counts each, then reads only the rows the page
 * needs. A fixed number of queries, so an order that SQL cannot express on one column still pages in the database.
 */
async function pageBuckets(
  repository: PagedReader,
  buckets: readonly Bucket[],
  page: number,
  pageSize: number,
): Promise<{ rows: Row[]; total: number }> {
  const counts = await Promise.all(
    buckets.map((bucket) =>
      repository.count(bucket.where ? { filter: bucket.where } : {}),
    ),
  );
  const total = counts.reduce((sum, count) => sum + count, 0);
  let offset = (page - 1) * pageSize;
  let remaining = pageSize;
  const reads: Promise<Row[]>[] = [];
  for (const [index, bucket] of buckets.entries()) {
    const count = counts[index];
    if (remaining <= 0) break;
    if (offset >= count) {
      offset -= count;
      continue;
    }
    const take = Math.min(remaining, count - offset);
    reads.push(
      repository.findMany({
        ...(bucket.where ? { filter: bucket.where } : {}),
        sort: bucket.sort,
        limit: take,
        offset,
      }),
    );
    remaining -= take;
    offset = 0;
  }
  return { rows: (await Promise.all(reads)).flat(), total };
}

export interface TicketRouteDeps {
  database: DatabaseManager;
  runtime: () => LifecycleRuntime;
  mail?: () => SupportMailService;
  whatsapp?: () => SupportWhatsapp;
  appName: string;
  authenticate: MiddlewareHandler;
  authorization: MiddlewareHandler;
}

/** The ticket as its page shows it to this caller. */
export async function detailFor(
  deps: Pick<TicketRouteDeps, 'database' | 'runtime'>,
  authz: AuthorizationContext,
  userId: string,
  row: Row,
): Promise<TicketDetailView> {
  const id = str(row.id);
  // Each policy once; the row was just read, so a policy over every ticket reaches it without another query.
  const [handlePolicy, assignPolicy, deletePolicy] = await Promise.all([
    ticketPolicy(authz, 'handle'),
    ticketPolicy(authz, 'assign'),
    row.source === 'manual' ? ticketPolicy(authz, 'delete') : undefined,
  ]);
  const [handle, assign, deletable] = await Promise.all([
    reachesTicketWith(deps.database, handlePolicy, id),
    reachesTicketWith(deps.database, assignPolicy, id),
    reachesTicketWith(deps.database, deletePolicy, id),
  ]);
  const runtime = deps.runtime();
  const [available, days, taskCount, approvalCount] = await Promise.all([
    availableTransitions(runtime, id, userId, handle),
    // Only a done ticket shows until when it reopens: the others skip reading the lifecycle's parameters again.
    row.status === 'done' ? reopenWithinDays(runtime, row) : undefined,
    linkedTaskCount(deps.database, authz, { ticketId: id }),
    ticketApprovalCount(deps.database, authz, id),
  ]);
  return ticketDetail(deps.database.connection(), row, {
    // Anyone who handles tickets may take one nobody owns, even one out of their reach until they do.
    can: {
      handle,
      assign,
      claim: !row.ownerId && Boolean(handlePolicy),
      delete: deletable,
    },
    taskCount,
    approvalCount,
    available,
    reopenWithinDays: days,
  });
}

/** The ticket under the caller's `view`, or 404. */
async function visibleTicket(
  c: Context<SupportEnv>,
  database: DatabaseManager,
  ticketId: string,
): Promise<Row> {
  const policy = await ticketPolicy(c.get('authz'), 'view');
  if (!policy)
    throw denied('TICKET_VIEW_DENIED', 'Viewing tickets is not allowed.');
  const row = await database
    .repository('tickets')
    .withPolicy(policy)
    .findOne({ filter: { id: ticketId } });
  if (!row) throw ticketNotFound(ticketId);
  return row;
}

const principalOf = (appName: string, userId: string) => `${appName}:${userId}`;

const sameIds = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && [...a].sort().join() === [...b].sort().join();

/** The most numbers a search by part of one looks among, newest first. */
const NUMBER_MATCHES = 500;

async function tagIdsOf(connection: DatabaseConnection, ticketId: string) {
  const rows = await connection.query
    .selectFrom('ticketTags')
    .select('tagId')
    .where('ticketId', '=', ticketId)
    .execute();
  return rows.map((row) => str(row.tagId));
}

async function participantIdsOf(
  connection: DatabaseConnection,
  ticketId: string,
) {
  const rows = await connection.query
    .selectFrom('ticketParticipants')
    .select('userId')
    .where('ticketId', '=', ticketId)
    .execute();
  return rows.map((row) => str(row.userId));
}

/** Tags that exist and are enabled, or — for those a ticket already carries — merely exist. */
async function checkTags(
  connection: DatabaseConnection,
  wanted: readonly string[],
  kept: readonly string[] = [],
): Promise<void> {
  if (!wanted.length) return;
  const rows = await connection.query
    .selectFrom('tags')
    .select(['id', 'enabled'])
    .where('id', 'in', [...wanted])
    .execute();
  const found = new Map(rows.map((row) => [str(row.id), Boolean(row.enabled)]));
  for (const id of wanted)
    if (!found.has(id) || (!found.get(id) && !kept.includes(id)))
      throw fieldError(
        'tagIds',
        'TAG_INVALID',
        `Tag ${id} does not exist or is disabled.`,
      );
}

export function ticketRoutes(deps: TicketRouteDeps): Hono<SupportEnv> {
  const { database, authenticate, authorization } = deps;
  const routes = new Hono<SupportEnv>();
  const viewing = requireAction(view, ['tickets']);

  routes.get(
    '/tickets',
    authenticate,
    authorization,
    viewing,
    describeRoute({
      'x-agent-read-opt-out':
        'Support records are not yet offered to the read-only commands of the built-in Agent.',
      tags,
      summary: 'List tickets',
      operationId: 'listTickets',
      description:
        'Requires `support.tickets` `view`. `view=mine` lists tickets the caller owns or takes part in; `sort=attention` orders unfinished tickets breached, at risk, awaiting a first reply, awaiting a next reply, other open, paused, then done.',
      responses: {
        '200': listResponse(
          TicketSummary,
          ListMeta.extend({
            imGroup: z
              .object({
                id: z.string(),
                name: z.string().nullable(),
                provider: z.string().nullable(),
              })
              .optional()
              .meta({
                description:
                  'With `imGroupId`: the group the list is narrowed to, for the filter to name.',
              }),
          }),
        ),
        ...apiErrorResponses,
      },
    }),
    apiValidator('query', ListTicketsQuery),
    async (c) => {
      const query = c.req.valid('query');
      const me = userIdOf(c);
      const now = new Date();
      const repository = database
        .repository('tickets')
        .withPolicy(policyOf(c, 'tickets')) as unknown as PagedReader;

      const unfinished: Condition = (f) =>
        f.or([f.string('status').eq('open'), f.string('status').eq('paused')]);
      // As `storedSlaStatus` says it: an unfinished ticket by what is still overdue, a reply given late being over; a done one
      // by whether it kept to its targets.
      const breached: Condition = (f) =>
        f.or([
          f.and([
            f.string('status').eq('done'),
            f.boolean('slaBreached').isTrue(),
          ]),
          f.and([
            f.date('slaDueAt').notEmpty(),
            f.date('slaDueAt').notAfter(now),
          ]),
        ]);
      // Only ever asked of unfinished tickets: a done one has no due time, and nothing to warn of.
      const notBreached: Condition = (f) =>
        f.or([f.date('slaDueAt').empty(), f.date('slaDueAt').after(now)]);
      const warning: Condition = (f) =>
        f.and([
          f.date('slaWarnAt').notEmpty(),
          f.date('slaWarnAt').notAfter(now),
        ]);
      const quiet: Condition = (f) =>
        f.and([
          notBreached(f),
          f.or([f.date('slaWarnAt').empty(), f.date('slaWarnAt').after(now)]),
        ]);

      // The customer is waiting for a reply, whether or not an SLA times it.
      const awaitingReply: Condition = (f) =>
        f.or([
          f.date('firstRespondedAt').empty(),
          f.date('nextResponseStartedAt').notEmpty(),
        ]);

      const owner: Condition = (f) => f.string('ownerId').eq(me);
      const participant: Condition = (f) =>
        f
          .relation('participantLinks')
          .some((link) => link.string('userId').eq(me));

      const statusFilter: Condition | undefined =
        query.status === 'unfinished'
          ? unfinished
          : query.status
            ? (f) => f.string('status').eq(query.status!)
            : undefined;
      // Queues of work leave done tickets out unless a status is asked for.
      const defaultStatus: Condition | undefined =
        statusFilter ??
        ((query.view === 'mine' && query.includeDone !== 'true') ||
        query.view === 'warning' ||
        query.view === 'breached' ||
        query.view === 'awaitingReply'
          ? unfinished
          : undefined);

      const number = query.q
        ? /^(?:#|NS-)?(\d{1,9})$/i.exec(query.q.trim())
        : null;
      // Any part of a number finds it, as people recall one by a few digits. Worked out here, as the column is not text and
      // filters have no list of values; past this many a term that short is no search anyone reads to its end.
      const numbered = number
        ? (
            await database
              .connection()
              .query.selectFrom('tickets')
              .select('number')
              .execute()
          )
            .map((row) => Number(row.number))
            .filter((value) => String(value).includes(number[1] ?? ''))
            // The number itself first, so the cap never drops it however many others hold its digits.
            .sort((a, b) =>
              a === Number(number[1])
                ? -1
                : b === Number(number[1])
                  ? 1
                  : b - a,
            )
            .slice(0, NUMBER_MATCHES)
        : [];
      // The tickets a chat group's threads opened, each once: worked out here, as filters have no list of values. Its name
      // goes back with the rows, for the filter's chip.
      let groupName: string | null = null;
      let groupProvider: string | null = null;
      const groupTickets = query.imGroupId
        ? await (async () => {
            const connection = database.connection();
            const group = await connection.query
              .selectFrom('messagingChats')
              .select([
                'platform as provider',
                'connectionId',
                'chatId',
                'name',
              ])
              .where('id', '=', query.imGroupId!)
              .executeTakeFirst();
            if (!group) return [];
            groupName = group.name ? str(group.name) : null;
            groupProvider = str(group.provider);
            const threads = await connection.query
              .selectFrom('messagingThreads')
              .select('subjectId')
              .where('subjectType', '=', 'ticket')
              .where('platform', '=', str(group.provider))
              .where('connectionId', '=', str(group.connectionId))
              .where('chatId', '=', str(group.chatId))
              .execute();
            return [...new Set(threads.map((row) => str(row.subjectId)))];
          })()
        : undefined;
      // The tickets whose mail goes through one support mailbox, each once.
      const mailboxTickets = query.mailboxId
        ? [
            ...new Set(
              (
                await database
                  .connection()
                  .query.selectFrom('supportMailThreads')
                  .select('ticketId')
                  .where('mailboxId', '=', query.mailboxId)
                  .execute()
              ).map((row) => str(row.ticketId)),
            ),
          ]
        : undefined;
      const createdFrom = query.createdFrom
        ? query.createdFrom.length === 10
          ? startOfLocalDay(query.createdFrom, query.timezone)
          : new Date(query.createdFrom)
        : undefined;
      const createdBefore = query.createdTo
        ? query.createdTo.length === 10
          ? startOfLocalDay(addDays(query.createdTo, 1), query.timezone)
          : undefined
        : undefined;
      const createdUntil =
        query.createdTo && query.createdTo.length !== 10
          ? new Date(query.createdTo)
          : undefined;

      const base: (Condition | false | undefined | null | '')[] = [
        defaultStatus,
        (query.view === 'mine' || query.mine === 'true' || query.role) &&
          (query.role === 'owner'
            ? owner
            : query.role === 'participant'
              ? participant
              : (f) => f.or([owner(f), participant(f)])),
        query.view === 'unassigned' && ((f) => f.string('ownerId').empty()),
        query.view === 'warning' &&
          ((f) => f.and([warning(f), notBreached(f)])),
        query.view === 'breached' && breached,
        query.view === 'awaitingReply' && awaitingReply,
        query.substatusId &&
          ((f) => f.string('substatusId').eq(query.substatusId!)),
        query.priority && ((f) => f.string('priority').eq(query.priority!)),
        query.ownerId &&
          query.view !== 'unassigned' &&
          ((f) =>
            query.ownerId === 'none'
              ? f.string('ownerId').empty()
              : f.string('ownerId').eq(query.ownerId!)),
        query.companyId && ((f) => f.string('companyId').eq(query.companyId!)),
        query.contactId && ((f) => f.string('contactId').eq(query.contactId!)),
        query.serviceId && ((f) => f.string('serviceId').eq(query.serviceId!)),
        query.source && ((f) => f.string('source').eq(query.source!)),
        query.tagId &&
          ((f) =>
            f
              .relation('tagLinks')
              .some((link) => link.string('tagId').eq(query.tagId!))),
        groupTickets &&
          ((f) =>
            groupTickets.length
              ? f.or(groupTickets.map((id) => f.string('id').eq(id)))
              : // A group with no ticket, or none known: nothing, as no ticket's id is empty.
                f.string('id').empty()),
        mailboxTickets &&
          ((f) =>
            mailboxTickets.length
              ? f.or(mailboxTickets.map((id) => f.string('id').eq(id)))
              : f.string('id').empty()),
        createdFrom && ((f) => f.date('createdAt').notBefore(createdFrom)),
        createdBefore && ((f) => f.date('createdAt').before(createdBefore)),
        createdUntil && ((f) => f.date('createdAt').notAfter(createdUntil)),
        query.q &&
          ((f) =>
            f.or([
              f.string('title').includes(query.q!, { mode: 'insensitive' }),
              ...numbered.map((value) => f.number('number').eq(value)),
            ])),
      ];

      const within = (extra: readonly (Condition | undefined)[]) =>
        and([...base, ...extra]);
      // Only the total: every order's buckets split the same tickets, so one count of them all is it.
      if (query.countOnly === 'true')
        return c.json({
          data: [],
          meta: {
            page: query.page,
            pageSize: query.pageSize,
            total: await repository.count({ filter: within([]) }),
          },
        });
      const recent: Sort = (s) => [
        s.field('updatedAt').desc(),
        s.field('id').asc(),
      ];

      let buckets: Bucket[];
      if (query.sort === 'attention') {
        const byDue: Sort = (s) => [
          s.field('slaDueAt').asc().nullsLast(),
          s.field('createdAt').asc(),
          s.field('number').asc(),
          s.field('id').asc(),
        ];
        const oldest: Sort = (s) => [
          s.field('createdAt').asc(),
          s.field('number').asc(),
          s.field('id').asc(),
        ];
        const inOpen: Condition = (f) => f.string('status').eq('open');
        const answered: Condition = (f) =>
          f.date('firstRespondedAt').notEmpty();
        const unanswered: Condition = (f) => f.date('firstRespondedAt').empty();
        const replyOwed: Condition = (f) =>
          f.date('nextResponseStartedAt').notEmpty();
        const noReplyOwed: Condition = (f) =>
          f.date('nextResponseStartedAt').empty();
        buckets = [
          { where: within([unfinished, breached]), sort: byDue },
          { where: within([unfinished, notBreached, warning]), sort: byDue },
          {
            where: within([inOpen, quiet, unanswered]),
            sort: oldest,
          },
          {
            where: within([inOpen, quiet, answered, replyOwed]),
            sort: oldest,
          },
          {
            where: within([inOpen, quiet, answered, noReplyOwed]),
            sort: oldest,
          },
          {
            where: within([(f) => f.string('status').eq('paused'), quiet]),
            sort: oldest,
          },
          {
            where: within([(f) => f.string('status').eq('done')]),
            sort: recent,
          },
        ];
      } else if (query.sort === 'priority' || query.sort === 'status') {
        // An enum orders by its rank, not its code: one bucket per value, latest update first within.
        const field = query.sort;
        const ranked: readonly string[] =
          field === 'priority' ? PRIORITIES : TICKET_STATES;
        // Priority's rank runs urgent to low, so `desc` (most urgent first) is the rank order itself.
        const forward = field === 'priority' ? 'desc' : 'asc';
        const order = query.order === forward ? ranked : [...ranked].reverse();
        buckets = order.map((value) => ({
          where: within([(f) => f.string(field).eq(value)]),
          sort: recent,
        }));
      } else if (query.sort === 'slaDueAt') {
        buckets = [
          {
            where: within([]),
            sort: (s) => [
              s.field('slaDueAt')[query.order]().nullsLast(),
              s.field('updatedAt').desc(),
              s.field('id').asc(),
            ],
          },
        ];
      } else {
        const field = query.sort;
        buckets = [
          {
            where: within([]),
            // Tickets created in the same moment, as an import's can be, go by their numbers, which follow the
            // order they were made in: never by id, which follows nothing a person sees.
            sort: (s) => [
              s.field(field)[query.order](),
              ...(field === 'createdAt'
                ? [s.field('number')[query.order]()]
                : []),
              s.field('id').asc(),
            ],
          },
        ];
      }

      // The ticket whose number is the one typed comes first, whatever the order: "#1" is a search for ticket 1, and the
      // tickets whose numbers only hold a 1 come after it. Until 2026-12-09 it took its place among them by the list's
      // order, and an old one fell past the first rows a quick search shows.
      const exact = number ? Number(number[1]) : null;
      if (exact !== null && numbered.includes(exact)) {
        const isExact: Condition = (f) => f.number('number').eq(exact);
        const notExact: Condition = (f) => f.number('number').ne(exact);
        buckets = [
          { where: within([isExact]), sort: recent },
          ...buckets.map((bucket) => ({
            ...bucket,
            where: and([bucket.where, notExact]),
          })),
        ];
      }

      const { rows, total } = await pageBuckets(
        repository,
        buckets,
        query.page,
        query.pageSize,
      );
      return c.json({
        data: await ticketSummaries(database.connection(), rows, now),
        meta: {
          page: query.page,
          pageSize: query.pageSize,
          total,
          ...(query.imGroupId
            ? {
                imGroup: {
                  id: query.imGroupId,
                  name: groupName,
                  provider: groupProvider,
                },
              }
            : {}),
        },
      });
    },
  );

  routes.post(
    '/tickets',
    authenticate,
    authorization,
    requireAction({ resource: TICKETS_RESOURCE, action: 'create' }, [
      'tickets',
    ]),
    describeRoute({
      tags,
      summary: 'Create a ticket',
      operationId: 'createTicket',
      description:
        'Requires `support.tickets` `create`, and `assign` to make someone other than yourself the owner. A manual entry by staff. The service is matched from the company’s active services. Send an `Idempotency-Key`: a repeated request answers the ticket it created.',
      responses: {
        '201': dataResponse(TicketDetailSchema, 'The created ticket.'),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'A field is invalid (`COMPANY_INVALID`, `COMPANY_INACTIVE`, `CONTACT_INVALID`, `OWNER_INVALID`, `TAG_INVALID`), or the operation key is (`INVALID_OPERATION_KEY`, `OPERATION_EXPIRED`).',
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
      const me = userIdOf(c);
      const authz = c.get('authz');
      const connection = database.connection();

      const company = await connection.query
        .selectFrom('companies')
        .select(['id', 'status'])
        .where('id', '=', input.companyId)
        .executeTakeFirst();
      if (!company)
        throw fieldError(
          'companyId',
          'COMPANY_INVALID',
          'The company does not exist.',
        );
      if (company.status !== 'active')
        throw fieldError(
          'companyId',
          'COMPANY_INACTIVE',
          'The company is inactive.',
        );
      const contact = await connection.query
        .selectFrom('contacts')
        .select(['id', 'companyId', 'employed'])
        .where('id', '=', input.contactId)
        .executeTakeFirst();
      if (
        !contact ||
        str(contact.companyId) !== input.companyId ||
        !contact.employed
      )
        throw fieldError(
          'contactId',
          'CONTACT_INVALID',
          'The contact is not an employed contact of this company.',
        );
      const ownerId = input.ownerId ?? null;
      if (ownerId && ownerId !== me && !(await ticketPolicy(authz, 'assign')))
        throw fieldError(
          'ownerId',
          'OWNER_INVALID',
          'Without `assign`, only yourself can be the owner.',
        );
      if (ownerId && !(await activeUsers(connection, [ownerId])).has(ownerId))
        throw fieldError(
          'ownerId',
          'OWNER_INVALID',
          'The owner does not exist or is disabled.',
        );
      const tagIds = [...new Set(input.tagIds ?? [])];
      await checkTags(connection, tagIds);

      const viewPolicy = await ticketPolicy(authz, 'view');
      const result = await executeIdempotentMutation({
        connection,
        key,
        principal: principalOf(deps.appName, me),
        operation: 'tickets/create',
        input,
        authorize: () => undefined,
        authorizeReplay: async () => undefined,
        execute: async (transaction) => {
          const created = await createTicket(
            transaction,
            deps.runtime(),
            {
              title: input.title,
              description: input.description ?? null,
              companyId: input.companyId,
              contactId: input.contactId,
              priority: input.priority,
              tagIds,
              ownerId,
            },
            me,
          );
          // The description's files: set at creation only.
          await attachFiles(transaction, {
            fileIds: input.fileIds,
            ownerType: 'ticket',
            ownerId: created.id,
            actorId: me,
          });
          return created;
        },
      });
      c.header('Idempotency-Replayed', String(result.replayed));
      const row = viewPolicy
        ? await database
            .repository('tickets')
            .withPolicy(viewPolicy)
            .findOne({ filter: { id: result.data.id } })
        : undefined;
      // Created, but outside what the caller may view: answer the number only.
      if (!row)
        throw denied(
          'TICKET_VIEW_DENIED',
          `Ticket ${result.data.number} was created; viewing it is not allowed.`,
        );
      return c.json({ data: await detailFor(deps, authz, me, row) }, 201);
    },
  );

  routes.get(
    '/tickets/:ticketId',
    authenticate,
    authorization,
    viewing,
    describeRoute({
      'x-agent-read-opt-out':
        'Support records are not yet offered to the read-only commands of the built-in Agent.',
      tags,
      summary: 'Get a ticket',
      operationId: 'getTicket',
      description:
        'Requires `support.tickets` `view`. `can.handle` and `can.assign` say whether the caller may work on and reassign this ticket; `available` lists the status changes with their blockers.',
      responses: {
        '200': dataResponse(TicketDetailSchema),
        ...apiErrorResponses,
        '404': apiErrorResponse(
          404,
          'The ticket does not exist (`TICKET_NOT_FOUND`).',
        ),
      },
    }),
    apiValidator('param', TicketParams),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      const row = await visibleTicket(c, database, ticketId);
      return c.json({
        data: await detailFor(deps, c.get('authz'), userIdOf(c), row),
      });
    },
  );

  routes.delete(
    '/tickets/:ticketId',
    authenticate,
    authorization,
    requireAction({ resource: TICKETS_RESOURCE, action: 'delete' }, [
      'tickets',
    ]),
    describeRoute({
      tags,
      summary: 'Delete a ticket entered by hand',
      operationId: 'deleteTicket',
      description:
        'Requires `support.tickets` `delete` on this ticket. Only a ticket entered by hand, with no approvals; its timeline goes with it, and linked tasks stay, unlinked.',
      responses: {
        '204': emptyResponse('The ticket was deleted.'),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'The customer submitted the ticket (`TICKET_NOT_MANUAL`), or it has approvals (`TICKET_HAS_APPROVALS`).',
        ),
        '404': apiErrorResponse(
          404,
          'The ticket does not exist (`TICKET_NOT_FOUND`).',
        ),
      },
    }),
    apiValidator('param', TicketParams),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      const policy = await ticketPolicy(c.get('authz'), 'delete');
      await database.transaction(async (connection) => {
        const row = policy
          ? await connection
              .repository('tickets')
              .withPolicy(policy)
              .findOne({ filter: { id: ticketId } })
          : undefined;
        if (!row) throw ticketNotFound(ticketId);
        if (row.source !== 'manual')
          throw precondition(
            'TICKET_NOT_MANUAL',
            'Only a ticket entered by hand can be deleted; close this one instead.',
          );
        const approval = await connection.query
          .selectFrom('approvals')
          .select('id')
          .where('ticketId', '=', ticketId)
          .executeTakeFirst();
        if (approval)
          throw precondition(
            'TICKET_HAS_APPROVALS',
            'A ticket with approvals cannot be deleted; close it instead.',
          );
        await deleteTicket(connection, row, userIdOf(c));
      });
      return c.body(null, 204);
    },
  );

  routes.patch(
    '/tickets/:ticketId',
    authenticate,
    authorization,
    requireAction(
      [
        { resource: TICKETS_RESOURCE, action: 'handle' },
        { resource: TICKETS_RESOURCE, action: 'assign' },
      ],
      ['tickets'],
    ),
    describeRoute({
      tags,
      summary: 'Update a ticket',
      operationId: 'updateTicket',
      description:
        'Requires `support.tickets` `handle` on this ticket for its title, description, priority, tags, participants and service, and `assign` for its owner. Send the fields that change with the ticket `version` that was read; each changed field is written to the timeline. Changing the priority or the service takes their SLA targets again. Only a ticket created by a colleague (`source` `manual`) may have its description changed; any other ticket’s is what the customer wrote.',
      responses: {
        '200': dataResponse(TicketDetailSchema, 'The updated ticket.'),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'A field is invalid (`OWNER_INVALID`, `TAG_INVALID`, `PARTICIPANT_INVALID`, `SERVICE_INVALID`), or the description of a ticket the customer opened was sent changed (`DESCRIPTION_FROM_CUSTOMER`).',
        ),
        '404': apiErrorResponse(
          404,
          'The ticket does not exist (`TICKET_NOT_FOUND`).',
        ),
        '409': apiErrorResponse(
          409,
          'Someone changed the ticket since it was read (`RECORD_CHANGED`); `metadata.record` is the latest version.',
        ),
      },
    }),
    apiValidator('param', TicketParams),
    apiValidator('json', UpdateTicketInput),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      const input = c.req.valid('json');
      const me = userIdOf(c);
      const authz = c.get('authz');
      // Whether the ticket exists is judged by `view`; what may change, by `handle` and `assign` on it.
      const current = await visibleTicket(c, database, ticketId);
      if (current.mergedIntoId) throw ticketMerged();
      const handles =
        input.title !== undefined ||
        input.description !== undefined ||
        input.priority !== undefined ||
        input.tagIds !== undefined ||
        input.participantIds !== undefined ||
        input.serviceId !== undefined;
      if (
        handles &&
        !(await reachesTicket(database, authz, 'handle', ticketId))
      )
        throw handleDenied();
      if (
        input.ownerId !== undefined &&
        !(await reachesTicket(database, authz, 'assign', ticketId))
      )
        throw denied(
          'TICKET_ASSIGN_DENIED',
          'Changing the owner of this ticket is not allowed.',
        );

      const stale = async () =>
        recordChanged(
          await detailFor(
            deps,
            authz,
            me,
            await visibleTicket(c, database, ticketId),
          ),
        );
      if (Number(current.lifecycleVersion) !== input.version)
        throw await stale();

      const outcome = await database.transaction(async (connection) => {
        const row = await connection
          .repository('tickets')
          .findOne({ filter: { id: ticketId } });
        if (!row || Number(row.lifecycleVersion) !== input.version)
          return 'stale' as const;
        const now = new Date();
        const values: Record<string, unknown> = {};
        const activities: {
          action: string;
          changes: { field: string; from: unknown; to: unknown }[];
        }[] = [];

        // Validate and plan the edit first. Only the winner of the version check may write related rows.
        const relatedWrites: (() => Promise<void>)[] = [];
        if (input.title !== undefined && input.title !== str(row.title)) {
          values.title = input.title;
          relatedWrites.push(async () => {
            // A renamed title is the team's own words: the translation of the customer's no longer belongs under it.
            await connection.query
              .updateTable('supportTranslations')
              .set({ title: null })
              .where('ticketId', '=', ticketId)
              .where('sourceKey', '=', OPENING)
              .execute();
            await connection.query
              .deleteFrom('supportTranslations')
              .where('ticketId', '=', ticketId)
              .where('sourceKey', '=', 'title')
              .execute();
          });
          activities.push({
            action: 'titleChanged',
            changes: [
              { field: 'title', from: str(row.title), to: input.title },
            ],
          });
        }
        const description = input.description === '' ? null : input.description;
        if (
          description !== undefined &&
          description !== (row.description ?? null)
        ) {
          // Only a ticket a colleague wrote down has a description of the team's: any other's is what the customer
          // wrote, kept as they wrote it. What the team adds goes in a note.
          if ((row.source ?? 'manual') !== 'manual')
            throw new ApiError({
              status: 'FAILED_PRECONDITION',
              domain: 'support',
              reason: 'DESCRIPTION_FROM_CUSTOMER',
              message:
                'This ticket’s description is what the customer wrote: it cannot be changed.',
            });
          values.description = description;
          activities.push({
            action: 'descriptionChanged',
            changes: [{ field: 'description', from: null, to: null }],
          });
        }
        if (
          input.ownerId !== undefined &&
          input.ownerId !== (row.ownerId ?? null)
        ) {
          if (
            input.ownerId &&
            !(await activeUsers(connection, [input.ownerId])).has(input.ownerId)
          )
            throw fieldError(
              'ownerId',
              'OWNER_INVALID',
              'The owner does not exist or is disabled.',
            );
          values.ownerId = input.ownerId;
          activities.push({
            action: 'assigned',
            changes: [
              {
                field: 'ownerId',
                from: row.ownerId ?? null,
                to: input.ownerId,
              },
            ],
          });
        }

        let priority = str(row.priority) as Priority;
        let serviceId = str(row.serviceId);
        if (input.priority !== undefined && input.priority !== priority) {
          activities.push({
            action: 'priorityChanged',
            changes: [
              { field: 'priority', from: priority, to: input.priority },
            ],
          });
          priority = input.priority;
          values.priority = priority;
        }
        if (input.serviceId !== undefined) {
          const options = await serviceOptionsOf(
            connection,
            str(row.companyId),
          );
          if (!options.some((option) => option.id === input.serviceId))
            throw fieldError(
              'serviceId',
              'SERVICE_INVALID',
              'Choose one of the company’s active services or the default service.',
            );
          if (input.serviceId !== serviceId) {
            activities.push({
              action: 'serviceChanged',
              changes: [
                { field: 'serviceId', from: serviceId, to: input.serviceId },
              ],
            });
            serviceId = input.serviceId;
            values.serviceId = serviceId;
          }
        }
        if (values.priority !== undefined || values.serviceId !== undefined) {
          const service = await connection
            .repository('services')
            .findOne({ filter: { id: serviceId } });
          if (!service)
            throw fieldError(
              'serviceId',
              'SERVICE_INVALID',
              'The service does not exist.',
            );
          const policy = slaPolicyFor(service, priority);
          Object.assign(values, {
            slaPolicy: policy,
            ...slaSchedule(policy, slaRecordOf(row)),
          });
        }

        let removedTagIds: string[] = [];
        if (input.tagIds !== undefined) {
          const before = await tagIdsOf(connection, ticketId);
          const after = [...new Set(input.tagIds)];
          if (!sameIds(before, after)) {
            await checkTags(connection, after, before);
            const removed = before.filter((id) => !after.includes(id));
            removedTagIds = removed;
            relatedWrites.push(async () => {
              if (removed.length)
                await connection.query
                  .deleteFrom('ticketTags')
                  .where('ticketId', '=', ticketId)
                  .where('tagId', 'in', removed)
                  .execute();
              for (const tagId of after.filter((id) => !before.includes(id)))
                await connection.query
                  .insertInto('ticketTags')
                  .values({ id: randomUUID(), ticketId, tagId, createdAt: now })
                  .execute();
            });
            activities.push({
              action: 'tagsChanged',
              changes: [{ field: 'tagIds', from: before, to: after }],
            });
          }
        }
        if (input.participantIds !== undefined) {
          const before = await participantIdsOf(connection, ticketId);
          const after = [...new Set(input.participantIds)];
          if (!sameIds(before, after)) {
            const added = after.filter((id) => !before.includes(id));
            const active = await activeUsers(connection, added);
            const invalid = added.find((id) => !active.has(id));
            if (invalid)
              throw fieldError(
                'participantIds',
                'PARTICIPANT_INVALID',
                `User ${invalid} does not exist or is disabled.`,
              );
            const removed = before.filter((id) => !after.includes(id));
            relatedWrites.push(async () => {
              if (removed.length)
                await connection.query
                  .deleteFrom('ticketParticipants')
                  .where('ticketId', '=', ticketId)
                  .where('userId', 'in', removed)
                  .execute();
              for (const userId of added)
                await connection.query
                  .insertInto('ticketParticipants')
                  .values({
                    id: randomUUID(),
                    ticketId,
                    userId,
                    createdAt: now,
                  })
                  .execute();
            });
            activities.push({
              action: 'participantsChanged',
              changes: [{ field: 'participantIds', from: before, to: after }],
            });
          }
        }

        if (!activities.length) return 'unchanged' as const;
        if (
          !(await updateTicketIf(connection, ticketId, input.version, {
            ...values,
            updatedAt: now,
          }))
        )
          return 'stale' as const;
        for (const write of relatedWrites) await write();

        // Taking back what triage set turns it down, so it is not set again.
        await settleTriageTakenBack(
          connection,
          ticketId,
          {
            removedTagIds,
            ...(values.priority !== undefined
              ? { priorityBefore: str(row.priority) }
              : {}),
          },
          me,
          now,
        );
        for (const activity of activities)
          await appendEntry(connection, {
            ticketId,
            at: now,
            type: 'activity',
            actorType: 'person',
            actorId: me,
            ...activity,
          });
        return 'saved' as const;
      });
      if (outcome === 'stale') throw await stale();
      const row = await visibleTicket(c, database, ticketId);
      return c.json({ data: await detailFor(deps, authz, me, row) });
    },
  );

  routes.post(
    '/tickets/:ticketId/claim',
    authenticate,
    authorization,
    requireAction({ resource: TICKETS_RESOURCE, action: 'handle' }, [
      'tickets',
    ]),
    describeRoute({
      tags,
      summary: 'Claim a ticket',
      operationId: 'claimTicket',
      description:
        'Requires `support.tickets` `handle`, on any tickets, and `view` on this one. Makes the caller the owner of a ticket that has none, whoever else may reach it.',
      responses: {
        '200': dataResponse(
          TicketDetailSchema,
          'The ticket, now the caller’s.',
        ),
        ...apiErrorResponses,
        '404': apiErrorResponse(
          404,
          'The ticket does not exist (`TICKET_NOT_FOUND`).',
        ),
        '409': apiErrorResponse(
          409,
          'Someone changed the ticket since it was read, or it has an owner by now (`RECORD_CHANGED`); `metadata.record` is the latest version.',
        ),
      },
    }),
    apiValidator('param', TicketParams),
    apiValidator('json', ClaimTicketInput),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      const { version } = c.req.valid('json');
      const me = userIdOf(c);
      const authz = c.get('authz');
      if ((await visibleTicket(c, database, ticketId)).mergedIntoId)
        throw ticketMerged();
      const claimed = await database.transaction(async (connection) => {
        const row = await connection
          .repository('tickets')
          .findOne({ filter: { id: ticketId } });
        if (!row || row.ownerId || Number(row.lifecycleVersion) !== version)
          return false;
        const now = new Date();
        if (
          !(await updateTicketIf(connection, ticketId, version, {
            ownerId: me,
            updatedAt: now,
          }))
        )
          return false;
        await appendEntry(connection, {
          ticketId,
          at: now,
          type: 'activity',
          actorType: 'person',
          actorId: me,
          action: 'assigned',
          changes: [{ field: 'ownerId', from: null, to: me }],
        });
        return true;
      });
      const row = await visibleTicket(c, database, ticketId);
      const detail = await detailFor(deps, authz, me, row);
      if (!claimed) throw recordChanged(detail);
      return c.json({ data: detail });
    },
  );

  routes.get(
    '/tickets/:ticketId/serviceOptions',
    authenticate,
    authorization,
    viewing,
    describeRoute({
      'x-agent-read-opt-out':
        'Support records are not yet offered to the read-only commands of the built-in Agent.',
      tags,
      summary: 'List the services a ticket may use',
      operationId: 'listTicketServiceOptions',
      description:
        'Requires `support.tickets` `view`. The company’s active services, then the catalog default.',
      responses: {
        '200': dataResponse(ServiceOption.array()),
        ...apiErrorResponses,
        '404': apiErrorResponse(
          404,
          'The ticket does not exist (`TICKET_NOT_FOUND`).',
        ),
      },
    }),
    apiValidator('param', TicketParams),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      const row = await visibleTicket(c, database, ticketId);
      return c.json({
        data: await serviceOptionsOf(database.connection(), str(row.companyId)),
      });
    },
  );

  routes.get(
    '/tickets/:ticketId/entries',
    authenticate,
    authorization,
    viewing,
    describeRoute({
      'x-agent-read-opt-out':
        'Support records are not yet offered to the read-only commands of the built-in Agent.',
      tags,
      summary: 'List a ticket’s timeline',
      operationId: 'listTicketEntries',
      description:
        'Requires `support.tickets` `view`. Pages backwards from the newest entry; each page is in ascending order. `meta.refs` names every user, tag, sub-status, service and task the entries mention.',
      responses: {
        '200': listResponse(Entry, EntriesMeta),
        ...apiErrorResponses,
        '404': apiErrorResponse(
          404,
          'The ticket does not exist (`TICKET_NOT_FOUND`).',
        ),
      },
    }),
    apiValidator('param', TicketParams),
    apiValidator('query', EntriesQuery),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      const { before, limit } = c.req.valid('query');
      await visibleTicket(c, database, ticketId);
      const cursor = before ? decodeCursor(before) : null;
      if (before && !cursor)
        throw fieldError(
          'before',
          'INVALID_INPUT',
          'The cursor is not one this list gave.',
        );
      // Entry ids sort in the order the entries were written, so they page the timeline on their own.
      let entries = database
        .connection()
        .query.selectFrom('ticketEntries')
        .leftJoin(
          'supportAgentRuns',
          'supportAgentRuns.id',
          'ticketEntries.agentRunId',
        )
        .selectAll('ticketEntries')
        .select([
          'supportAgentRuns.trigger as runTrigger',
          'supportAgentRuns.authorizedById as runAuthorizedById',
          'supportAgentRuns.capability as runCapability',
        ])
        .where('ticketEntries.ticketId', '=', ticketId);
      if (cursor) entries = entries.where('ticketEntries.id', '<', cursor);
      const rows = await entries
        .orderBy('ticketEntries.id', 'desc')
        .limit(limit + 1)
        .execute();
      const hasMore = rows.length > limit;
      const page = rows.slice(0, limit).reverse();
      const views = await entryViews(database.connection(), page);
      const oldest = page[0];
      return c.json({
        data: views.entries,
        meta: {
          hasMore,
          cursor: hasMore && oldest ? encodeCursor(oldest) : null,
          refs: views.refs,
        },
      });
    },
  );

  routes.post(
    '/tickets/:ticketId/entries',
    authenticate,
    authorization,
    requireAction({ resource: TICKETS_RESOURCE, action: 'handle' }, [
      'tickets',
    ]),
    // Permission on the ticket the URL names, ahead of the declaration and the validators.
    async (c, next) => {
      const ticketId = c.req.param('ticketId') ?? '';
      const authz = c.get('authz');
      const viewPolicy = await ticketPolicy(authz, 'view');
      const visible = viewPolicy
        ? await database
            .repository('tickets')
            .withPolicy(viewPolicy)
            .exists({ filter: { id: ticketId } })
        : false;
      if (!visible) throw ticketNotFound(ticketId);
      if (!(await reachesTicket(database, authz, 'handle', ticketId)))
        throw handleDenied();
      return next();
    },
    describeRoute({
      tags,
      summary: 'Add to a ticket’s timeline',
      operationId: 'createTicketEntry',
      description:
        'Requires `support.tickets` `handle` on this ticket. On a ticket the portal does not show, a note counts as the response. Records a reply (in the original channel for a manual ticket), an internal note or the customer’s message. A reply meets the first response or the pending next response; a customer message starts the next response, and resumes a paused ticket. `then` pauses the ticket in the same transaction; if the pause is refused nothing is written. Send an `Idempotency-Key`.',
      responses: {
        '201': dataResponse(
          CreatedEntries,
          'The entries written, and the ticket.',
        ),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'The pause is refused (`INVALID_INPUT` under `then`, `INVALID_STATE`), `then` came with something other than a reply (`THEN_REPLY_ONLY`), or the operation key is invalid.',
        ),
        '404': apiErrorResponse(
          404,
          'The ticket does not exist (`TICKET_NOT_FOUND`).',
        ),
        '409': apiErrorResponse(
          409,
          'The ticket changed while the entry was written (`RECORD_CHANGED`, `CONFLICT`), or the operation key was used for another request (`OPERATION_CONFLICT`).',
        ),
      },
    }),
    apiValidator('param', TicketParams),
    apiValidator('header', IdempotencyHeader),
    apiValidator('json', CreateEntryInput),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      const input = c.req.valid('json');
      const key = c.req.valid('header')['idempotency-key'];
      const me = userIdOf(c);
      const authz = c.get('authz');
      if (input.then && input.type !== 'reply')
        throw fieldError(
          'then',
          'THEN_REPLY_ONLY',
          'Only a reply can change the ticket.',
        );
      // A reply goes through this ticket's channels or those of a ticket merged into it, nobody else's.
      if (
        input.replyThroughId &&
        (input.type !== 'reply' ||
          (input.replyThroughId !== ticketId &&
            !(await database.repository('tickets').exists({
              filter: { id: input.replyThroughId, mergedIntoId: ticketId },
            }))))
      )
        throw fieldError(
          'replyThroughId',
          'REPLY_THROUGH_INVALID',
          'A reply goes through this ticket or one merged into it.',
        );

      // A template's words are what Meta will send, whatever else was typed, and it may carry nothing more.
      let template: { content: string; payload: unknown } | null = null;
      if (input.whatsappTemplate) {
        const ticket = await database
          .repository('tickets')
          .findOne({ filter: { id: ticketId } });
        if (input.type !== 'reply' || ticket?.source !== 'whatsapp')
          throw fieldError(
            'whatsappTemplate',
            'TEMPLATE_WHATSAPP_ONLY',
            'A template is a reply on a WhatsApp ticket.',
          );
        if (input.fileIds?.length)
          throw fieldError(
            'fileIds',
            'TEMPLATE_NO_FILES',
            'A template carries no files.',
          );
        const reply = await deps
          .whatsapp?.()
          .templateReply(
            input.whatsappTemplate.templateId,
            input.whatsappTemplate.values,
          );
        if (!reply)
          throw fieldError(
            'whatsappTemplate',
            'TEMPLATE_UNAVAILABLE',
            'This template cannot be sent from a ticket.',
          );
        if (reply.missing.length)
          throw fieldError(
            'whatsappTemplate',
            'TEMPLATE_VALUES_MISSING',
            `Fill in: ${reply.missing.join(', ')}.`,
          );
        template = reply;
      }
      const content = template?.content ?? input.content;

      const runtime = deps.runtime();
      let result;
      try {
        result = await executeIdempotentMutation({
          connection: database.connection(),
          key,
          principal: principalOf(deps.appName, me),
          operation: `tickets/${ticketId}/entries`,
          input,
          authorize: () => undefined,
          authorizeReplay: async () => undefined,
          execute: async (transaction) => {
            const tickets = transaction.repository('tickets');
            const row = await tickets.findOne({ filter: { id: ticketId } });
            if (!row) throw ticketNotFound(ticketId);
            const now = new Date();
            if (row.mergedIntoId && input.type !== 'note')
              throw precondition(
                'TICKET_MERGED',
                'Reply on the merged ticket instead.',
              );
            const draftRunId =
              input.type === 'reply' && input.agentDraftRunId
                ? await settleDraftOnReply(
                    transaction,
                    ticketId,
                    input.agentDraftRunId,
                    content || '',
                    me,
                    now,
                  )
                : null;
            const entry = await writeTicketEntry(
              transaction,
              row,
              {
                type: input.type,
                actorType: 'person',
                actorId: me,
                content: content || '',
                agentRunId: draftRunId,
                fileIds: input.fileIds,
                payload: template?.payload,
                mailContent: input.content || '',
                replyThroughId: input.replyThroughId,
              },
              deps.mail?.(),
              now,
            );
            if (!entry) throw recordChanged(null);
            // What the colleague wrote before it was translated, for the team only.
            if (input.type === 'reply' && input.original && !template)
              await transaction.query
                .updateTable('ticketEntries')
                .set({
                  originalContent: input.original.content,
                  originalLanguage: input.original.language,
                })
                .where('id', '=', str(entry.id))
                .execute();
            if (input.then)
              await runtime.fire(
                TICKET_LIFECYCLE,
                ticketId,
                input.then.transition,
                {
                  actor: { id: me },
                  manual: true,
                  requestId: `${input.then.transition}:${key}`,
                  input: {
                    ...(input.then.substatusId
                      ? { substatusId: input.then.substatusId }
                      : {}),
                    ...(input.then.pausedUntil
                      ? { pausedUntil: input.then.pausedUntil }
                      : {}),
                  },
                  transaction,
                },
              );
            const written = await transaction
              .repository('ticketEntries')
              .findMany({
                filter: (f) =>
                  f.and([
                    f.string('ticketId').eq(ticketId),
                    f.date('at').notBefore(now),
                  ]),
                sort: (s) => [s.field('at').asc(), s.field('id').asc()],
              });
            return { entryIds: written.map((entry) => str(entry.id)) };
          },
        });
      } catch (error) {
        throw lifecycleApiError(error, 'then');
      }
      // The mail goes out after the answer: a provider can take many seconds to accept it, while the entry is already
      // written and shown. What is not sent stays queued, and every mailbox poll sends it again.
      void deps
        .mail?.()
        .submitTicket(ticketId)
        .catch(() => undefined);
      c.header('Idempotency-Replayed', String(result.replayed));
      const rows = result.data.entryIds.length
        ? await database.repository('ticketEntries').findMany({
            filter: (f) =>
              f.or(result.data.entryIds.map((id) => f.string('id').eq(id))),
            sort: (s) => [s.field('at').asc(), s.field('id').asc()],
          })
        : [];
      const { entries } = await entryViews(database.connection(), rows);
      const row = await database
        .repository('tickets')
        .findOne({ filter: { id: ticketId } });
      return c.json(
        { data: { entries, ticket: await detailFor(deps, authz, me, row!) } },
        201,
      );
    },
  );

  routes.patch(
    '/tickets/:ticketId/entries/:entryId',
    authenticate,
    authorization,
    requireAction({ resource: TICKETS_RESOURCE, action: 'handle' }, [
      'tickets',
    ]),
    // Permission on the ticket the URL names, ahead of the declaration and the validators.
    async (c, next) => {
      const ticketId = c.req.param('ticketId') ?? '';
      const authz = c.get('authz');
      const viewPolicy = await ticketPolicy(authz, 'view');
      const visible = viewPolicy
        ? await database
            .repository('tickets')
            .withPolicy(viewPolicy)
            .exists({ filter: { id: ticketId } })
        : false;
      if (!visible) throw ticketNotFound(ticketId);
      if (!(await reachesTicket(database, authz, 'handle', ticketId)))
        throw handleDenied();
      return next();
    },
    describeRoute({
      tags,
      summary: 'Correct an internal note',
      operationId: 'updateTicketNote',
      description:
        'Requires `support.tickets` `handle` on this ticket, and being the note’s author. Only an internal note can change: anything else in the timeline was said or has happened. Its text changes and its files stay; `editedAt` says it was edited. It does not move the ticket or its SLA, and tells nobody.',
      responses: {
        '200': dataResponse(EntrySchema, 'The note as it now reads.'),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'The note would be left empty (`CONTENT_REQUIRED` under `content`).',
        ),
        '403': apiErrorResponse(
          403,
          'It is not a note this person wrote (`NOTE_EDIT_DENIED`), or the ticket cannot be handled (`TICKET_HANDLE_DENIED`).',
        ),
        '404': apiErrorResponse(
          404,
          'The ticket or the entry does not exist (`TICKET_NOT_FOUND`, `ENTRY_NOT_FOUND`).',
        ),
        '409': apiErrorResponse(
          409,
          'The operation key was used with something else (`IDEMPOTENCY_CONFLICT`).',
        ),
      },
    }),
    apiValidator('param', EntryParams),
    apiValidator('header', IdempotencyHeader),
    apiValidator('json', UpdateNoteInput),
    async (c) => {
      const { ticketId, entryId } = c.req.valid('param');
      const input = c.req.valid('json');
      const me = userIdOf(c);
      await executeIdempotentMutation({
        connection: database.connection(),
        key: c.req.valid('header')['idempotency-key'],
        principal: principalOf(deps.appName, me),
        operation: `tickets/${ticketId}/entries/${entryId}`,
        input,
        authorize: () => undefined,
        authorizeReplay: async () => undefined,
        execute: async (transaction) => {
          const entries = transaction.repository('ticketEntries');
          const entry = await entries.findOne({
            filter: (f) =>
              f.and([
                f.string('id').eq(entryId),
                f.string('ticketId').eq(ticketId),
              ]),
          });
          if (!entry)
            throw new ApiError({
              status: 'NOT_FOUND',
              reason: 'ENTRY_NOT_FOUND',
              domain: SUPPORT_DOMAIN,
              message: `Entry "${entryId}" does not exist on this ticket.`,
            });
          if (
            entry.type !== 'note' ||
            entry.actorType !== 'person' ||
            str(entry.actorId) !== me ||
            entry.deletedAt
          )
            throw denied(
              'NOTE_EDIT_DENIED',
              'Only the author of an internal note can edit it.',
            );
          if (input.content === '') {
            const files = await filesOf(transaction, 'ticketEntry', [entryId]);
            if (!files.get(entryId)?.length)
              throw fieldError(
                'content',
                'CONTENT_REQUIRED',
                'Write something, or keep what the note says.',
              );
          }
          await entries.updateMany({
            filter: { id: entryId },
            values: { content: input.content || null, editedAt: new Date() },
          });
          return { entryId };
        },
      });
      const row = await database
        .repository('ticketEntries')
        .findOne({ filter: { id: entryId } });
      const { entries } = await entryViews(database.connection(), [row!]);
      return c.json({ data: entries[0] });
    },
  );

  routes.delete(
    '/tickets/:ticketId/entries/:entryId',
    authenticate,
    authorization,
    requireAction({ resource: TICKETS_RESOURCE, action: 'handle' }, [
      'tickets',
    ]),
    // Permission on the ticket the URL names, ahead of the declaration and the validators.
    async (c, next) => {
      const ticketId = c.req.param('ticketId') ?? '';
      const authz = c.get('authz');
      const viewPolicy = await ticketPolicy(authz, 'view');
      const visible = viewPolicy
        ? await database
            .repository('tickets')
            .withPolicy(viewPolicy)
            .exists({ filter: { id: ticketId } })
        : false;
      if (!visible) throw ticketNotFound(ticketId);
      if (!(await reachesTicket(database, authz, 'handle', ticketId)))
        throw handleDenied();
      return next();
    },
    describeRoute({
      tags,
      summary: 'Delete an internal note',
      operationId: 'deleteTicketNote',
      description:
        'Requires `support.tickets` `handle` on this ticket, and the note being one this person wrote or an agent’s. Its words, its files and its translations are gone for good; its place on the timeline stays, saying who deleted it and when (`deletedAt`, `deletedBy`). It cannot be undone, does not move the ticket or its SLA, and tells nobody. Another person’s note, and anything else on the timeline, cannot be deleted.',
      responses: {
        '200': dataResponse(EntrySchema, 'The note as it now stands.'),
        ...apiErrorResponses,
        '403': apiErrorResponse(
          403,
          'It is not a note this person wrote or an agent’s (`NOTE_DELETE_DENIED`), or the ticket cannot be handled (`TICKET_HANDLE_DENIED`).',
        ),
        '404': apiErrorResponse(
          404,
          'The ticket or the entry does not exist (`TICKET_NOT_FOUND`, `ENTRY_NOT_FOUND`).',
        ),
        '409': apiErrorResponse(
          409,
          'The operation key was used with something else (`IDEMPOTENCY_CONFLICT`).',
        ),
      },
    }),
    apiValidator('param', EntryParams),
    apiValidator('header', IdempotencyHeader),
    async (c) => {
      const { ticketId, entryId } = c.req.valid('param');
      const me = userIdOf(c);
      // Its files, read in the deletion: their objects go once it is done, which a transaction cannot take back.
      let gone: Row[] = [];
      await executeIdempotentMutation({
        connection: database.connection(),
        key: c.req.valid('header')['idempotency-key'],
        principal: principalOf(deps.appName, me),
        operation: `tickets/${ticketId}/entries/${entryId}/delete`,
        input: {},
        authorize: () => undefined,
        authorizeReplay: async () => undefined,
        execute: async (transaction) => {
          const entries = transaction.repository('ticketEntries');
          const entry = await entries.findOne({
            filter: (f) =>
              f.and([
                f.string('id').eq(entryId),
                f.string('ticketId').eq(ticketId),
              ]),
          });
          if (!entry)
            throw new ApiError({
              status: 'NOT_FOUND',
              reason: 'ENTRY_NOT_FOUND',
              domain: SUPPORT_DOMAIN,
              message: `Entry "${entryId}" does not exist on this ticket.`,
            });
          // Deleted already: there is nothing more to take.
          if (entry.deletedAt) return { entryId };
          const own = entry.actorType === 'person' && str(entry.actorId) === me;
          if (entry.type !== 'note' || !(own || entry.actorType === 'agent'))
            throw denied(
              'NOTE_DELETE_DENIED',
              'Only an internal note of your own, or an agent’s, can be deleted.',
            );
          gone = await transaction.query
            .selectFrom(FILES_COLLECTION)
            .selectAll()
            .where('ownerType', '=', 'ticketEntry')
            .where('ownerId', '=', entryId)
            .execute();
          if (gone.length)
            await transaction.query
              .deleteFrom(FILES_COLLECTION)
              .where(
                'id',
                'in',
                gone.map((file) => str(file.id)),
              )
              .execute();
          await transaction.query
            .deleteFrom('supportTranslations')
            .where('ticketId', '=', ticketId)
            .where('sourceKey', '=', entryId)
            .execute();
          await entries.updateMany({
            filter: { id: entryId },
            values: { content: null, deletedAt: new Date(), deletedById: me },
          });
          return { entryId };
        },
      });
      // Their rows went with the note; their objects go now (deleting the rows again finds none).
      await deleteFiles(database.connection(), gone);
      const row = await database
        .repository('ticketEntries')
        .findOne({ filter: { id: entryId } });
      const { entries } = await entryViews(database.connection(), [row!]);
      return c.json({ data: entries[0] });
    },
  );

  return routes;
}

export function encodeCursor(row: Row): string {
  return Buffer.from(JSON.stringify({ id: str(row.id) })).toString('base64url');
}

export function decodeCursor(token: string): string | null {
  try {
    const parsed = parseJson<unknown>(
      Buffer.from(token, 'base64url').toString('utf8'),
    );
    return z.object({ id: z.string().min(1).max(36) }).parse(parsed).id;
  } catch {
    return null;
  }
}
