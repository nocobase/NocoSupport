import { randomUUID } from 'node:crypto';
import { OPENING } from '../../providers/support-agents/translate.js';
import type { SupportMailService } from '../../providers/support-mail/service.js';
import type { SupportWhatsapp } from '../../providers/support-whatsapp.js';
import { ticketList, type PagedReader } from '../../providers/ticket-list.js';
import { activeUsers } from '../../support/records.js';

import type { AuthorizationContext } from '@nocobase/app-plugin-authorization/server';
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
import type { LifecycleRuntime } from '@nocobase/lifecycle';
import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { z } from 'zod';

import { TICKET_LIFECYCLE } from '../../lifecycles/tickets.js';
import {
  settleDraftOnReply,
  settleTriageTakenBack,
} from '../../support/agent-runs.js';
import {
  attachFiles,
  deleteFiles,
  FILES_COLLECTION,
  filesOf,
} from '../../support/files.js';
import { TICKETS_RESOURCE } from '../../support/resources.js';
import { slaSchedule } from '../../support/sla.js';
import { deleteTicket } from '../../support/ticket-delete.js';
import { writeTicketEntry } from '../../support/ticket-reply.js';
import { parseJson, slaRecordOf } from '../../support/ticket-rows.js';
import {
  appendEntry,
  createTicket,
  entryViews,
  reopenWithinDays,
  serviceOptionsOf,
  slaPolicyFor,
  ticketDetail,
  updateTicketIf,
  type TicketDetailView,
} from '../../support/tickets.js';
import { type Priority } from '../../support/values.js';
import {
  fieldError,
  ListMeta,
  policyOf,
  precondition,
  recordChanged,
  requireAction,
  str,
  SUPPORT_DOMAIN,
  userIdOf,
  type SupportEnv,
} from './shared.js';
import { ticketRefKey } from '../../support/approval-ref.js';
import { linkedTaskCount } from './task-access.js';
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
import {
  ClaimTicketInput,
  CreatedEntries,
  CreateEntryInput,
  CreateTicketInput,
  EntriesMeta,
  EntriesQuery,
  Entry,
  EntryParams,
  Entry as EntrySchema,
  IdempotencyHeader,
  ListTicketsQuery,
  ServiceOption,
  TicketDetail as TicketDetailSchema,
  TicketParams,
  TicketSummary,
  UpdateNoteInput,
  UpdateTicketInput,
} from './ticket-schemas.js';

type Row = Record<string, unknown>;
const tags = ['Tickets'];
const view = { resource: TICKETS_RESOURCE, action: 'view' } as const;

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
  const [available, days, taskCount] = await Promise.all([
    availableTransitions(runtime, id, userId, handle),
    // Only a done ticket shows until when it reopens: the others skip reading the lifecycle's parameters again.
    row.status === 'done' ? reopenWithinDays(runtime, row) : undefined,
    linkedTaskCount(deps.database, authz, { ticketId: id }),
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

      return c.json(await ticketList(database, repository, query, me, now));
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
        // Any approvals plugin document on the ticket, drafts included (`server/support/approval-flow.ts`).
        const approval = await connection.query
          .selectFrom('approvalFlowDocuments')
          .select('id')
          .where('refKey', '=', ticketRefKey(Number(row.number)))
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
