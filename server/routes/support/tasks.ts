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
import type { DatabaseManager } from '@nocobase/db';
import type { LifecycleRuntime } from '@nocobase/lifecycle';
import type { RepositorySort } from '@nocobase/repository-input';
import { Hono, type Context, type MiddlewareHandler } from 'hono';

import { TASK_LIFECYCLE } from '../../lifecycles/tasks.js';
import { TASKS_RESOURCE, TICKETS_RESOURCE } from '../../support/resources.js';
import {
  appendTaskEntry,
  createTask,
  deleteTask,
  linkTask,
  taskDetail,
  taskEntryViews,
  taskSummaries,
  unlinkTask,
  updateTaskIf,
  type TaskDetailView,
} from '../../support/tasks.js';
import { toDate } from '../../support/ticket-rows.js';
import {
  activeUsers,
  byIds,
  mergedIntoNumbers,
  substatusesById,
} from '../../support/tickets.js';
import { recordLifecycleRoutes } from './lifecycle-routes.js';
import {
  allOf,
  BatchMeta,
  BatchQuery,
  fieldError,
  numberStartsWith,
  SUPPORT_DOMAIN,
  ListMeta,
  notFound,
  policyOf,
  recordChanged,
  requireAction,
  str,
  userIdOf,
  type Condition,
  type SupportEnv,
} from './shared.js';
import {
  reachesTask,
  taskHandleDenied,
  taskNotFound,
  taskPolicy,
} from './task-access.js';
import {
  CreatedTaskEntries,
  CreateTaskEntryInput,
  CreateTaskInput,
  ListTasksQuery,
  TaskDetail as TaskDetailSchema,
  GithubRepository,
  TaskExternalPlatform,
  TaskEntriesMeta,
  TaskEntry,
  TaskOptionsQuery,
  TaskParams,
  LinkedTask,
  TaskSummary,
  TicketTaskParams,
  TicketOption,
  TicketOptionsQuery,
  UpdateTaskInput,
} from './task-schemas.js';
import {
  availableTransitionsOf,
  denied,
  handleDenied,
  reachesTicket,
  ticketMerged,
  ticketNotFound,
  ticketPolicy,
} from './ticket-access.js';
import { EntriesQuery, IdempotencyHeader } from './ticket-schemas.js';
import {
  externalApiError,
  externalError,
  invalidContainer,
  linkTarget,
  platformTarget,
  type Tracker,
  taskExternalRoutes,
} from './task-external.js';
import type {
  PreparedTracker,
  TrackedIssue,
} from '@nocobase/app-plugin-issue-tracking/server';
import { z } from 'zod';

import {
  type SupportTaskTracking,
  TaskExternalError,
} from '../../providers/support-external/service.js';
import { attachableFiles, fileContents } from '../../support/files.js';
import { TicketParams } from './ticket-schemas.js';
import { decodeCursor, encodeCursor } from './tickets.js';

type Row = Record<string, unknown>;
const tags = ['Tasks'];
const ContainersQuery = z.object({ platform: z.string().min(1).max(16) });
const AssigneesQuery = z.object({
  platform: z.string().min(1).max(16),
  repo: z.string().trim().min(1).max(255),
});
const ExternalAssigneeSchema = z
  .object({
    id: z.string().meta({
      description:
        'What the platform takes as the assignee: a GitHub login, a Linear user id, a Jira account id, a NocoBase Studio user id.',
    }),
    name: z.string(),
    detail: z.string().nullable().optional().meta({
      description: 'What tells two of one name apart, such as an email.',
    }),
  })
  .meta({ id: 'TaskExternalAssignee' });
const ExternalCommentSchema = z
  .object({
    id: z.string().meta({ description: 'The comment’s id on its platform.' }),
    author: z.string().nullable().meta({
      description: 'Who wrote it there, as the platform names them.',
    }),
    body: z.string().meta({ description: 'Its words, in Markdown.' }),
    url: z.string().nullable().meta({
      description: 'Where it is read on the platform.',
    }),
    createdAt: z.string(),
    updatedAt: z.string(),
  })
  .meta({ id: 'TaskExternalComment' });
const view = { resource: TASKS_RESOURCE, action: 'view' } as const;
/** How far ahead the list's "due within a week" filter looks. */
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export interface TaskRouteDeps {
  database: DatabaseManager;
  runtime: () => LifecycleRuntime;
  /** Tasks that follow issues, on every platform (GitHub's first). */
  tracking: () => SupportTaskTracking;
  appName: string;
  authenticate: MiddlewareHandler;
  authorization: MiddlewareHandler;
}

const principalOf = (appName: string, userId: string) => `${appName}:${userId}`;

const externalReadOnly = (): ApiError =>
  new ApiError({
    status: 'FAILED_PRECONDITION',
    reason: 'TASK_EXTERNAL_READ_ONLY',
    domain: SUPPORT_DOMAIN,
    message: 'This task’s title, description and status come from its issue.',
  });

/** Where a new issue can go on a platform; nothing when it is not connected. */
async function containersOf(
  tracking: SupportTaskTracking,
  platform: string,
): Promise<unknown[]> {
  try {
    return [...(await tracking.containers(platform))];
  } catch (error) {
    throw externalApiError(error);
  }
}

/** Who a new issue in the container can be given to; nothing when the platform is not connected or the container is no container. */
async function assigneesOf(
  tracking: SupportTaskTracking,
  platform: string,
  container: string,
): Promise<unknown[]> {
  try {
    return [...(await tracking.assignees(platform, container))];
  } catch (error) {
    throw externalApiError(error);
  }
}

/** The task as its page shows it to this caller. */
async function detailFor(
  deps: Pick<TaskRouteDeps, 'database' | 'runtime' | 'tracking'>,
  authz: AuthorizationContext,
  userId: string,
  row: Row,
): Promise<TaskDetailView> {
  const id = str(row.id);
  const [handle, remove] = await Promise.all([
    reachesTask(deps.database, authz, 'handle', id),
    reachesTask(deps.database, authz, 'delete', id),
  ]);
  const available = await availableTransitionsOf(
    deps.runtime(),
    TASK_LIFECYCLE,
    id,
    userId,
    handle,
    'TASK_HANDLE_DENIED',
  );
  const external = row.source === 'external';
  return taskDetail(deps.database.connection(), row, {
    can: { handle, delete: remove },
    // Its issue says when it is done.
    available: external ? [] : available,
  });
}

/**
 * The task under the caller's `view` — or, without it, under their `handle`, so an owner or creator always reaches
 * their own — or 404.
 */
async function visibleTask(
  c: Context<SupportEnv>,
  database: DatabaseManager,
  taskId: string,
): Promise<Row> {
  const authz = c.get('authz');
  const policy =
    (await taskPolicy(authz, 'view')) ?? (await taskPolicy(authz, 'handle'));
  if (!policy)
    throw denied('TASK_VIEW_DENIED', 'Viewing tasks is not allowed.');
  const row = await database
    .repository('tasks')
    .withPolicy(policy)
    .findOne({ filter: { id: taskId } });
  if (!row) throw taskNotFound(taskId);
  return row;
}

/** The ticket under the caller's ticket `view`, or 404. */
async function visibleTicket(
  c: Context<SupportEnv>,
  database: DatabaseManager,
  ticketId: string,
): Promise<Row> {
  const policy = await ticketPolicy(c.get('authz'), 'view');
  const row = policy
    ? await database
        .repository('tickets')
        .withPolicy(policy)
        .findOne({ filter: { id: ticketId } })
    : undefined;
  if (!row) throw ticketNotFound(ticketId);
  return row;
}

/** The owner a task may get: an enabled person. */
async function checkOwner(database: DatabaseManager, ownerId: string) {
  if (!(await activeUsers(database.connection(), [ownerId])).has(ownerId))
    throw fieldError(
      'ownerId',
      'OWNER_INVALID',
      'The owner does not exist or is disabled.',
    );
}

/** A task by words of its title, or by its number, with or without `T-`. */
function matchesTask(q: string): Condition {
  const number = /^(?:T-)?(\d{1,9})$/iu.exec(q.trim());
  return (f) =>
    f.or([
      f.string('title').includes(q, { mode: 'insensitive' }),
      ...(number ? [f.number('number').eq(Number(number[1]))] : []),
    ]);
}

export function taskRoutes(deps: TaskRouteDeps): Hono<SupportEnv> {
  const { database, authenticate, authorization } = deps;
  const routes = new Hono<SupportEnv>();
  /**
   * Permission on the task the URL names, ahead of the declaration and the validators: 404 for a task the caller
   * cannot see, 403 for one they may not change, whatever the request holds.
   */
  const onTask =
    (action: 'handle' | 'delete'): MiddlewareHandler<SupportEnv> =>
    async (c, next) => {
      const taskId = c.req.param('taskId') ?? '';
      await visibleTask(c, database, taskId);
      if (!(await reachesTask(database, c.get('authz'), action, taskId)))
        throw action === 'handle'
          ? taskHandleDenied()
          : denied('TASK_DELETE_DENIED', 'Deleting this task is not allowed.');
      return next();
    };
  // What a task's owner or creator reaches with `handle` alone: their own tasks and those tasks' pages.
  const viewingOrHandling = requireAction(
    [view, { resource: TASKS_RESOURCE, action: 'handle' }],
    ['tasks'],
  );
  const handling = requireAction(
    { resource: TASKS_RESOURCE, action: 'handle' },
    ['tasks'],
  );

  routes.get(
    '/tasks',
    authenticate,
    authorization,
    viewingOrHandling,
    describeRoute({
      'x-agent-read-opt-out':
        'Support records are not yet offered to the read-only commands of the built-in Agent.',
      tags,
      summary: 'List tasks',
      operationId: 'listTasks',
      description:
        'Requires `support.tasks` `view`; `view=mine` without `ownerId`, `companyId` or `contactId` also answers to `handle` alone. To-do tasks by due time by default, overdue ones first; tasks without a due time come last in both orders.',
      responses: {
        '200': listResponse(TaskSummary, ListMeta),
        ...apiErrorResponses,
      },
    }),
    apiValidator('query', ListTasksQuery),
    async (c) => {
      const query = c.req.valid('query');
      const me = userIdOf(c);
      const now = new Date();
      // The tasks that follow an issue on the platform asked for, as their links say.
      const onPlatform =
        query.platform && query.platform !== 'internal'
          ? await deps.tracking().taskIdsOn(query.platform)
          : [];
      const where = allOf([
        query.status !== 'all' && ((f) => f.string('status').eq(query.status)),
        query.view === 'mine' && ((f) => f.string('ownerId').eq(me)),
        query.view !== 'mine' &&
          query.ownerId &&
          ((f) => f.string('ownerId').eq(query.ownerId!)),
        query.ticketId &&
          ((f) =>
            f
              .relation('ticketLinks')
              .some((link) => link.string('ticketId').eq(query.ticketId!))),
        query.companyId &&
          ((f) =>
            f
              .relation('ticketLinks')
              .some((link) =>
                link
                  .relation('ticket')
                  .some((ticket) =>
                    ticket.string('companyId').eq(query.companyId!),
                  ),
              )),
        query.contactId &&
          ((f) =>
            f
              .relation('ticketLinks')
              .some((link) =>
                link
                  .relation('ticket')
                  .some((ticket) =>
                    ticket.string('contactId').eq(query.contactId!),
                  ),
              )),
        (query.overdue === 'true' || query.due === 'overdue') &&
          ((f) =>
            f.and([
              f.string('status').eq('todo'),
              f.date('dueAt').notEmpty(),
              f.date('dueAt').before(now),
            ])),
        query.due === 'week' &&
          ((f) =>
            f.and([
              f.string('status').eq('todo'),
              f.date('dueAt').notBefore(now),
              f.date('dueAt').before(new Date(now.getTime() + WEEK_MS)),
            ])),
        query.due === 'none' && ((f) => f.date('dueAt').empty()),
        query.platform === 'internal' &&
          ((f) => f.string('source').eq('internal')),
        query.platform &&
          query.platform !== 'internal' &&
          ((f) =>
            f.and([
              f.string('source').eq('external'),
              onPlatform.length
                ? f.or(onPlatform.map((id) => f.string('id').eq(id)))
                : f.string('id').eq(''),
            ])),
        query.q && matchesTask(query.q),
      ]);
      const sort: RepositorySort<Row> =
        query.sort === 'dueAt'
          ? (s) => [
              s.field('dueAt')[query.order]().nullsLast(),
              s.field('createdAt').asc(),
              s.field('id').asc(),
            ]
          : query.sort === 'status'
            ? // By the stored state code, then the most pressing due time within a state.
              (s) => [
                s.field('status')[query.order](),
                s.field('dueAt').asc().nullsLast(),
                s.field('id').asc(),
              ]
            : (s) => [s.field(query.sort)[query.order](), s.field('id').asc()];
      const authz = c.get('authz');
      let policy = await taskPolicy(authz, 'view');
      if (
        !policy &&
        query.view === 'mine' &&
        !query.ownerId &&
        !query.companyId &&
        !query.contactId
      )
        policy = await taskPolicy(authz, 'handle');
      if (!policy)
        throw denied('TASK_VIEW_DENIED', 'Viewing tasks is not allowed.');
      const tasks = database.repository('tasks').withPolicy(policy);
      if (query.countOnly === 'true')
        return c.json({
          data: [],
          meta: {
            page: query.page,
            pageSize: query.pageSize,
            total: await tasks.count(where),
          },
        });
      const [rows, total] = await Promise.all([
        tasks.findMany({
          ...where,
          sort,
          limit: query.pageSize,
          offset: (query.page - 1) * query.pageSize,
        }),
        tasks.count(where),
      ]);
      return c.json({
        data: await taskSummaries(database.connection(), rows, now),
        meta: { page: query.page, pageSize: query.pageSize, total },
      });
    },
  );

  routes.post(
    '/tasks',
    authenticate,
    authorization,
    requireAction({ resource: TASKS_RESOURCE, action: 'create' }, ['tasks']),
    describeRoute({
      tags,
      summary: 'Create a task',
      operationId: 'createTask',
      description:
        'Requires `support.tasks` `create`, and `support.tickets` `handle` on each ticket in `ticketIds`, which it is linked to at once. Any enabled person may own it. With `externalUrl` it follows that GitHub issue from the start, read from GitHub before it is created. Send an `Idempotency-Key`: a repeated request answers the task it created.',
      responses: {
        '201': dataResponse(TaskDetailSchema, 'The created task.'),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'A ticket was merged into another (`TICKET_MERGED`), a field is invalid (`OWNER_INVALID`, `TICKET_INVALID`, or `INVALID_INPUT` for a link that names no issue), the operation key is (`INVALID_OPERATION_KEY`, `OPERATION_EXPIRED`), or the issue cannot be followed: GitHub is not connected (`GITHUB_NOT_CONNECTED`), has no such issue (`GITHUB_NOT_FOUND`), refused (`GITHUB_REFUSED`) or could not be reached (`GITHUB_UNREACHABLE`), or another task follows it (`EXTERNAL_ALREADY_LINKED`).',
        ),
        '409': apiErrorResponse(
          409,
          'The operation key was used for another request (`OPERATION_CONFLICT`).',
        ),
      },
    }),
    apiValidator('header', IdempotencyHeader),
    apiValidator('json', CreateTaskInput),
    async (c) => {
      const input = c.req.valid('json');
      const key = c.req.valid('header')['idempotency-key'];
      const me = userIdOf(c);
      const authz = c.get('authz');
      await checkOwner(database, input.ownerId);
      const ticketIds = [...new Set(input.ticketIds ?? [])];
      if (ticketIds.length) {
        const viewable = await ticketPolicy(authz, 'view');
        for (const ticketId of ticketIds) {
          const exists = viewable
            ? await database
                .repository('tickets')
                .withPolicy(viewable)
                .exists({ filter: { id: ticketId } })
            : false;
          // Several can be asked for at once, so the refusal names which one.
          if (!exists) {
            const message = `Ticket ${ticketId} does not exist.`;
            throw new ApiError({
              status: 'INVALID_ARGUMENT',
              reason: 'TICKET_INVALID',
              domain: SUPPORT_DOMAIN,
              message,
              fieldViolations: [
                {
                  field: 'ticketIds',
                  reason: 'TICKET_INVALID',
                  description: message,
                },
              ],
              metadata: { ticketIds: [ticketId] },
            });
          }
          if (!(await reachesTicket(database, authz, 'handle', ticketId)))
            throw new ApiError({
              status: 'PERMISSION_DENIED',
              reason: 'TICKET_HANDLE_DENIED',
              domain: SUPPORT_DOMAIN,
              message: `Handling ticket ${ticketId} is not allowed.`,
              metadata: { ticketIds: [ticketId] },
            });
        }
        // The view policy hides mergedIntoId. Check only authorized tickets before opening an issue we cannot undo.
        const merged = await database
          .connection()
          .query.selectFrom('tickets')
          .select('id')
          .where('id', 'in', ticketIds)
          .where('mergedIntoId', 'is not', null)
          .executeTakeFirst();
        if (merged) throw ticketMerged();
      }
      // An issue to follow is read before anything is written: GitHub is not called inside the transaction.
      let issue: TrackedIssue | null = null;
      // The platform the task follows an issue on, found from the link or named with the container.
      let platform: Tracker | null = null;
      // An issue to open is opened once the operation is claimed, so a repeated request answers the first task
      // instead of opening a second issue. If the task then cannot be written, the issue stays on the platform.
      const openIn = input.externalRepo ?? null;
      const tracking = deps.tracking();
      // Support's connection, opened before the transaction: the connections service reads outside it.
      let opener: PreparedTracker | null = null;
      if (openIn) {
        const target = await platformTarget(
          tracking.list(),
          input.externalPlatform,
        );
        if (!target.service.tracker.validContainer(openIn))
          throw invalidContainer('externalRepo');
        if (input.fileIds?.length && !target.service.tracker.supportsFiles)
          throw new ApiError({
            status: 'INVALID_ARGUMENT',
            reason: 'INVALID_INPUT',
            domain: SUPPORT_DOMAIN,
            message: 'Files cannot go to a new issue on this platform.',
            fieldViolations: [
              {
                field: 'fileIds',
                description: 'Files cannot go to a new issue on this platform.',
              },
            ],
          });
        platform = target.service;
        try {
          opener = await tracking.prepare(target.service);
        } catch (error) {
          throw externalApiError(error);
        }
      }
      if (input.externalUrl) {
        const target = await linkTarget(
          tracking.list(),
          input.externalUrl,
          'externalUrl',
          input.externalPlatform,
        );
        platform = target.service;
        try {
          issue = await tracking.read(target.service, input.externalUrl);
        } catch (error) {
          throw externalError(error);
        }
      }
      let result;
      try {
        result = await executeIdempotentMutation({
          connection: database.connection(),
          key,
          principal: principalOf(deps.appName, me),
          operation: 'tasks/create',
          input,
          authorize: () => undefined,
          authorizeReplay: async () => undefined,
          execute: async (transaction) => {
            // The files go first, as the task will keep them: each the caller's own upload, still unattached.
            const files =
              openIn && platform?.tracker.supportsFiles && input.fileIds?.length
                ? await fileContents(
                    await attachableFiles(transaction, input.fileIds, me),
                  )
                : [];
            if (openIn && platform && opener) {
              // Whose task it is, for a platform that names a new issue's owner by email (NocoBase Studio).
              const owner = await transaction.query
                .selectFrom('user')
                .select('email')
                .where('id', '=', input.ownerId)
                .executeTakeFirst();
              issue = await opener.create(
                {
                  container: openIn,
                  title: input.title ?? '',
                  body: input.description || null,
                  ownerEmail:
                    typeof owner?.email === 'string' ? owner.email : null,
                  assignee: input.externalAssignee ?? null,
                  files: files.map((file) => ({
                    id: file.id,
                    filename: file.filename,
                    contentType: file.mimeType,
                    bytes: file.bytes,
                  })),
                },
                transaction,
              );
            }
            const created = await createTask(
              transaction,
              deps.runtime(),
              {
                title: issue ? issue.title : (input.title ?? ''),
                description: issue ? issue.body : input.description || null,
                ownerId: input.ownerId,
                dueAt: input.dueAt ? new Date(input.dueAt) : null,
                ticketIds,
                // A new issue's files stay the task's too; one followed brings none of ours.
                fileIds: issue && !openIn ? undefined : input.fileIds,
              },
              me,
            );
            if (issue && platform)
              await tracking.follow(
                transaction,
                created.id,
                platform,
                issue,
                me,
              );
            return created;
          },
        });
      } catch (error) {
        // Another task following the issue undoes the whole create; the platform's refusal to open one is said as such.
        throw error instanceof TaskExternalError
          ? externalError(error)
          : externalApiError(error);
      }
      c.header('Idempotency-Replayed', String(result.replayed));
      const row = await visibleTask(c, database, result.data.id);
      return c.json({ data: await detailFor(deps, authz, me, row) }, 201);
    },
  );

  routes.get(
    '/taskExternalPlatforms',
    authenticate,
    authorization,
    requireAction({ resource: TASKS_RESOURCE, action: 'create' }, ['tasks']),
    describeRoute({
      'x-agent-read-opt-out':
        'Support records are not yet offered to the read-only commands of the built-in Agent.',
      tags,
      summary: 'Where a new task can follow an issue',
      operationId: 'listTaskExternalPlatforms',
      description:
        'The connected platforms a task can follow from its creation. Empty when none is connected. Requires `support.tasks` `create`.',
      responses: {
        '200': dataResponse(
          TaskExternalPlatform.array(),
          'The connected platforms.',
        ),
        ...apiErrorResponses,
      },
    }),
    async (c) => c.json({ data: await deps.tracking().connected() }),
  );

  routes.get(
    '/taskGithubRepositories',
    authenticate,
    authorization,
    requireAction({ resource: TASKS_RESOURCE, action: 'create' }, ['tasks']),
    describeRoute({
      'x-agent-read-opt-out':
        'Support records are not yet offered to the read-only commands of the built-in Agent.',
      tags,
      summary: 'The GitHub repositories a new issue can go to',
      operationId: 'listTaskGithubRepositories',
      description:
        'The repositories the connection’s token reaches that take issues, to offer where a new issue goes; one can still be typed. Empty when GitHub is not connected. Requires `support.tasks` `create`.',
      responses: {
        '200': dataResponse(
          GithubRepository.array(),
          'The repositories, most recently changed first.',
        ),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'GitHub refused the token (`GITHUB_REFUSED`) or could not be reached (`GITHUB_UNREACHABLE`).',
        ),
      },
    }),
    async (c) =>
      c.json({ data: await containersOf(deps.tracking(), 'github') }),
  );

  routes.get(
    '/taskExternalContainers',
    authenticate,
    authorization,
    requireAction({ resource: TASKS_RESOURCE, action: 'create' }, ['tasks']),
    describeRoute({
      'x-agent-read-opt-out':
        'Support records are not yet offered to the read-only commands of the built-in Agent.',
      tags,
      summary: 'Where a new issue can go on a platform',
      operationId: 'listTaskExternalContainers',
      description:
        'The containers the platform’s token reaches that take issues (GitHub repositories, Linear teams), to offer where a new issue goes; one can still be typed. Empty when the platform is not connected. Requires `support.tasks` `create`.',
      responses: {
        '200': dataResponse(GithubRepository.array(), 'The containers.'),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'The platform refused the token (`GITHUB_REFUSED`, `LINEAR_REFUSED`…) or could not be reached (`GITHUB_UNREACHABLE`…).',
        ),
      },
    }),
    apiValidator('query', ContainersQuery),
    async (c) =>
      c.json({
        data: await containersOf(
          deps.tracking(),
          c.req.valid('query').platform,
        ),
      }),
  );

  routes.get(
    '/taskExternalAssignees',
    authenticate,
    authorization,
    requireAction({ resource: TASKS_RESOURCE, action: 'create' }, ['tasks']),
    describeRoute({
      'x-agent-read-opt-out':
        'Support records are not yet offered to the read-only commands of the built-in Agent.',
      tags,
      summary: 'Who a new issue can be given to on a platform',
      operationId: 'listTaskExternalAssignees',
      description:
        'The people a new issue in the container can be assigned to on its platform, to pick as `externalAssignee` when a task opens one; they need not be anyone in this application. Empty when the platform is not connected. Requires `support.tasks` `create`.',
      responses: {
        '200': dataResponse(ExternalAssigneeSchema.array(), 'The people.'),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'The platform refused the token (`GITHUB_REFUSED`, `LINEAR_REFUSED`…), could not be reached (`GITHUB_UNREACHABLE`…), or has no such container (`GITHUB_NOT_FOUND`…).',
        ),
      },
    }),
    apiValidator('query', AssigneesQuery),
    async (c) => {
      const query = c.req.valid('query');
      return c.json({
        data: await assigneesOf(deps.tracking(), query.platform, query.repo),
      });
    },
  );

  routes.get(
    '/tasks/:taskId',
    authenticate,
    authorization,
    viewingOrHandling,
    describeRoute({
      'x-agent-read-opt-out':
        'Support records are not yet offered to the read-only commands of the built-in Agent.',
      tags,
      summary: 'Get a task',
      operationId: 'getTask',
      description:
        'Requires `support.tasks` `view`, or `handle` on this task. `can.handle` and `can.delete` say what the caller may do to it; `available` lists the status changes with their blockers.',
      responses: {
        '200': dataResponse(TaskDetailSchema),
        ...apiErrorResponses,
        '404': apiErrorResponse(
          404,
          'The task does not exist (`TASK_NOT_FOUND`).',
        ),
      },
    }),
    apiValidator('param', TaskParams),
    async (c) => {
      const { taskId } = c.req.valid('param');
      const row = await visibleTask(c, database, taskId);
      return c.json({
        data: await detailFor(deps, c.get('authz'), userIdOf(c), row),
      });
    },
  );

  routes.get(
    '/tasks/:taskId/externalComments',
    authenticate,
    authorization,
    viewingOrHandling,
    describeRoute({
      'x-agent-read-opt-out':
        'Support records are not yet offered to the read-only commands of the built-in Agent.',
      tags,
      summary: 'List the comments on the issue a task follows',
      operationId: 'listTaskExternalComments',
      description:
        'The comments on the task’s issue as the last read of it found them, oldest first; bots’ are not read. Empty for a task that follows no issue. Nothing is asked of the platform: `externalRefresh` reads it again. Requires what reading the task requires.',
      responses: {
        '200': dataResponse(
          ExternalCommentSchema.array(),
          'The comments, oldest first.',
        ),
        ...apiErrorResponses,
        '404': apiErrorResponse(
          404,
          'The task does not exist (`TASK_NOT_FOUND`).',
        ),
      },
    }),
    apiValidator('param', TaskParams),
    async (c) => {
      const { taskId } = c.req.valid('param');
      const row = await visibleTask(c, database, taskId);
      const comments =
        row.source === 'external' ? await deps.tracking().comments(taskId) : [];
      return c.json({
        data: comments.map((comment) => ({
          id: comment.id,
          author: comment.author,
          body: comment.body,
          url: comment.url,
          createdAt: comment.createdAt.toISOString(),
          updatedAt: comment.updatedAt.toISOString(),
        })),
      });
    },
  );

  routes.post(
    '/tasks/:taskId/externalRefresh',
    authenticate,
    authorization,
    viewingOrHandling,
    describeRoute({
      tags,
      summary: 'Read the issue a task follows again now',
      operationId: 'refreshTaskExternal',
      description:
        'Reads the issue on its platform as the task is opened, rather than waiting for the schedule, unless it was read in the last few seconds; a task that follows no issue, or the demo’s, is answered as it is. Platform failures are left to the schedule. Requires what reading the task requires.',
      responses: {
        '200': dataResponse(TaskDetailSchema, 'The task as it now reads.'),
        ...apiErrorResponses,
        '404': apiErrorResponse(
          404,
          'The task does not exist (`TASK_NOT_FOUND`).',
        ),
      },
    }),
    apiValidator('param', TaskParams),
    async (c) => {
      const { taskId } = c.req.valid('param');
      const row = await visibleTask(c, database, taskId);
      const read =
        row.source === 'external'
          ? await deps.tracking().refresh(taskId)
          : false;
      return c.json({
        data: await detailFor(
          deps,
          c.get('authz'),
          userIdOf(c),
          read ? await visibleTask(c, database, taskId) : row,
        ),
      });
    },
  );

  routes.patch(
    '/tasks/:taskId',
    authenticate,
    authorization,
    handling,
    onTask('handle'),
    describeRoute({
      tags,
      summary: 'Update a task',
      operationId: 'updateTask',
      description:
        'Requires `support.tasks` `handle` on this task, the owner included. Send the fields that change with the task `version` that was read; each changed field is written to its timeline.',
      responses: {
        '200': dataResponse(TaskDetailSchema, 'The updated task.'),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'The owner does not exist or is disabled (`OWNER_INVALID`).',
        ),
        '404': apiErrorResponse(
          404,
          'The task does not exist (`TASK_NOT_FOUND`).',
        ),
        '409': apiErrorResponse(
          409,
          'Someone changed the task since it was read (`RECORD_CHANGED`); `metadata.record` is the latest version.',
        ),
      },
    }),
    apiValidator('param', TaskParams),
    apiValidator('json', UpdateTaskInput),
    async (c) => {
      const { taskId } = c.req.valid('param');
      const input = c.req.valid('json');
      const me = userIdOf(c);
      const authz = c.get('authz');
      if (input.ownerId) await checkOwner(database, input.ownerId);
      const stale = async () => {
        const row = await database
          .repository('tasks')
          .findOne({ filter: { id: taskId } });
        return recordChanged(
          row ? await detailFor(deps, authz, me, row) : null,
        );
      };
      const outcome = await database.transaction(async (connection) => {
        const row = await connection
          .repository('tasks')
          .findOne({ filter: { id: taskId } });
        if (!row || Number(row.lifecycleVersion) !== input.version)
          return 'stale' as const;
        if (
          row.source === 'external' &&
          (input.title !== undefined || input.description !== undefined)
        )
          throw externalReadOnly();
        const now = new Date();
        const values: Record<string, unknown> = {};
        const activities: {
          action: string;
          changes: { field: string; from: unknown; to: unknown }[];
        }[] = [];
        if (input.title !== undefined && input.title !== str(row.title)) {
          values.title = input.title;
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
          values.description = description;
          activities.push({
            action: 'descriptionChanged',
            changes: [{ field: 'description', from: null, to: null }],
          });
        }
        if (input.ownerId !== undefined && input.ownerId !== str(row.ownerId)) {
          values.ownerId = input.ownerId;
          activities.push({
            action: 'ownerChanged',
            changes: [
              { field: 'ownerId', from: str(row.ownerId), to: input.ownerId },
            ],
          });
        }
        if (input.dueAt !== undefined) {
          const before = toDate(row.dueAt)?.toISOString() ?? null;
          const after = input.dueAt
            ? new Date(input.dueAt).toISOString()
            : null;
          if (before !== after) {
            values.dueAt = after ? new Date(after) : null;
            activities.push({
              action: 'dueChanged',
              changes: [{ field: 'dueAt', from: before, to: after }],
            });
          }
        }
        if (!activities.length) return 'unchanged' as const;
        if (
          !(await updateTaskIf(connection, taskId, input.version, {
            ...values,
            updatedAt: now,
          }))
        )
          return 'stale' as const;
        for (const activity of activities)
          await appendTaskEntry(connection, {
            taskId,
            at: now,
            type: 'activity',
            actorType: 'person',
            actorId: me,
            ...activity,
          });
        return 'saved' as const;
      });
      if (outcome === 'stale') throw await stale();
      const row = await visibleTask(c, database, taskId);
      return c.json({ data: await detailFor(deps, authz, me, row) });
    },
  );

  routes.delete(
    '/tasks/:taskId',
    authenticate,
    authorization,
    requireAction({ resource: TASKS_RESOURCE, action: 'delete' }, ['tasks']),
    onTask('delete'),
    describeRoute({
      tags,
      summary: 'Delete a task',
      operationId: 'deleteTask',
      description:
        'Requires `support.tasks` `delete` on this task. Its links and timeline go with it; each linked ticket’s timeline records the deletion with the task’s title.',
      responses: {
        '204': emptyResponse('The task was deleted.'),
        ...apiErrorResponses,
        '404': apiErrorResponse(
          404,
          'The task does not exist (`TASK_NOT_FOUND`).',
        ),
      },
    }),
    apiValidator('param', TaskParams),
    async (c) => {
      const { taskId } = c.req.valid('param');
      await database.transaction(async (connection) => {
        const row = await connection
          .repository('tasks')
          .findOne({ filter: { id: taskId } });
        if (!row) throw taskNotFound(taskId);
        await deleteTask(connection, row, userIdOf(c));
      });
      return c.body(null, 204);
    },
  );

  routes.get(
    '/tasks/:taskId/entries',
    authenticate,
    authorization,
    viewingOrHandling,
    describeRoute({
      'x-agent-read-opt-out':
        'Support records are not yet offered to the read-only commands of the built-in Agent.',
      tags,
      summary: 'List a task’s timeline',
      operationId: 'listTaskEntries',
      description:
        'Requires `support.tasks` `view`, or `handle` on this task. Pages backwards from the newest entry; each page is in ascending order. `meta.refs.users` names the people the entries mention.',
      responses: {
        '200': listResponse(TaskEntry, TaskEntriesMeta),
        ...apiErrorResponses,
        '404': apiErrorResponse(
          404,
          'The task does not exist (`TASK_NOT_FOUND`).',
        ),
      },
    }),
    apiValidator('param', TaskParams),
    apiValidator('query', EntriesQuery),
    async (c) => {
      const { taskId } = c.req.valid('param');
      const { before, limit } = c.req.valid('query');
      await visibleTask(c, database, taskId);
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
        .query.selectFrom('taskEntries')
        .selectAll()
        .where('taskId', '=', taskId);
      if (cursor) entries = entries.where('id', '<', cursor);
      const rows = await entries
        .orderBy('id', 'desc')
        .limit(limit + 1)
        .execute();
      const hasMore = rows.length > limit;
      const page = rows.slice(0, limit).reverse();
      const views = await taskEntryViews(database.connection(), page);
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
    '/tasks/:taskId/entries',
    authenticate,
    authorization,
    handling,
    onTask('handle'),
    describeRoute({
      tags,
      summary: 'Add a note to a task',
      operationId: 'createTaskEntry',
      description:
        'Requires `support.tasks` `handle` on this task. Send an `Idempotency-Key`.',
      responses: {
        '201': dataResponse(CreatedTaskEntries, 'The note, and the task.'),
        ...apiErrorResponses,
        '404': apiErrorResponse(
          404,
          'The task does not exist (`TASK_NOT_FOUND`).',
        ),
        '409': apiErrorResponse(
          409,
          'The operation key was used for another request (`OPERATION_CONFLICT`).',
        ),
      },
    }),
    apiValidator('param', TaskParams),
    apiValidator('header', IdempotencyHeader),
    apiValidator('json', CreateTaskEntryInput),
    async (c) => {
      const { taskId } = c.req.valid('param');
      const input = c.req.valid('json');
      const key = c.req.valid('header')['idempotency-key'];
      const me = userIdOf(c);
      const authz = c.get('authz');
      const result = await executeIdempotentMutation({
        connection: database.connection(),
        key,
        principal: principalOf(deps.appName, me),
        operation: `tasks/${taskId}/entries`,
        input,
        authorize: () => undefined,
        authorizeReplay: async () => undefined,
        execute: async (transaction) => {
          const now = new Date();
          const entry = await appendTaskEntry(transaction, {
            taskId,
            at: now,
            type: 'note',
            actorType: 'person',
            actorId: me,
            content: input.content || null,
            fileIds: input.fileIds,
          });
          // A note changes nothing a transition reads, so the version stays.
          await transaction.query
            .updateTable('tasks')
            .set({ updatedAt: now })
            .where('id', '=', taskId)
            .execute();
          return { entryIds: [str(entry.id)] };
        },
      });
      c.header('Idempotency-Replayed', String(result.replayed));
      const rows = await database
        .connection()
        .query.selectFrom('taskEntries')
        .selectAll()
        .where('id', 'in', result.data.entryIds)
        .orderBy('id', 'asc')
        .execute();
      const { entries } = await taskEntryViews(database.connection(), rows);
      const row = await visibleTask(c, database, taskId);
      return c.json(
        { data: { entries, task: await detailFor(deps, authz, me, row) } },
        201,
      );
    },
  );

  routes.get(
    '/taskOptions',
    authenticate,
    authorization,
    handling,
    describeRoute({
      'x-agent-read-opt-out':
        'Support records are not yet offered to the read-only commands of the built-in Agent.',
      tags,
      summary: 'List tasks to link to a ticket',
      operationId: 'listTaskOptions',
      description:
        'Requires `support.tasks` `handle`: the tasks the caller may link, to-do first, then by title.',
      responses: {
        '200': dataResponse(TaskSummary.array()),
        ...apiErrorResponses,
      },
    }),
    apiValidator('query', TaskOptionsQuery),
    async (c) => {
      const { q, excludeTicketId, limit } = c.req.valid('query');
      const policy = (await taskPolicy(c.get('authz'), 'handle'))!;
      const where = allOf([
        q && matchesTask(q),
        excludeTicketId &&
          ((f) =>
            f
              .relation('ticketLinks')
              .none((link) => link.string('ticketId').eq(excludeTicketId))),
      ]);
      const tasks = database.repository('tasks').withPolicy(policy);
      // Open tasks are what one links; closed ones follow so a search still finds them.
      const open: Condition = (f) => f.string('status').eq('todo');
      const closed: Condition = (f) => f.string('status').ne('todo');
      const read = (status: Condition, take: number) =>
        take > 0
          ? tasks.findMany({
              filter: (f) =>
                f.and([status(f), ...(where.filter ? [where.filter(f)] : [])]),
              sort: (s) => [s.field('title').asc(), s.field('id').asc()],
              limit: take,
            })
          : Promise.resolve([]);
      const first = await read(open, limit);
      const rest = await read(closed, limit - first.length);
      return c.json({
        data: await taskSummaries(database.connection(), [...first, ...rest]),
      });
    },
  );

  routes.get(
    '/tickets/:ticketId/tasks',
    authenticate,
    authorization,
    requireAction({ resource: TICKETS_RESOURCE, action: 'view' }, ['tickets']),
    describeRoute({
      'x-agent-read-opt-out':
        'Support records are not yet offered to the read-only commands of the built-in Agent.',
      tags,
      summary: 'List a ticket’s tasks',
      operationId: 'listTicketTasks',
      description:
        'Requires `support.tickets` `view`: a ticket’s tasks are seen through the ticket. Its first `limit` linked tasks, the last linked first whatever their status, and `meta.total`; `canUnlink` says whether the caller handles both the ticket and the task.',
      responses: {
        '200': listResponse(LinkedTask, BatchMeta),
        ...apiErrorResponses,
        '404': apiErrorResponse(
          404,
          'The ticket does not exist (`TICKET_NOT_FOUND`).',
        ),
      },
    }),
    apiValidator('param', TicketParams),
    apiValidator('query', BatchQuery),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      const { limit } = c.req.valid('query');
      await visibleTicket(c, database, ticketId);
      const authz = c.get('authz');
      // The last linked first, whatever they are now: ticking one off leaves it where it is, and one just added shows
      // in the first batch.
      const links = await database
        .connection()
        .query.selectFrom('ticketTaskLinks')
        .select('taskId')
        .where('ticketId', '=', ticketId)
        .orderBy('createdAt', 'desc')
        .orderBy('id', 'asc')
        .execute();
      const ids = links.slice(0, limit).map((link) => str(link.taskId));
      const found = ids.length
        ? await database.repository('tasks').findMany({
            filter: (f) => f.or(ids.map((id) => f.string('id').eq(id))),
          })
        : [];
      const rows = ids.flatMap((id) =>
        found.filter((row) => str(row.id) === id),
      );
      const [summaries, ticketHandled, handlePolicy] = await Promise.all([
        taskSummaries(database.connection(), rows),
        reachesTicket(database, authz, 'handle', ticketId),
        taskPolicy(authz, 'handle'),
      ]);
      const handled =
        ticketHandled && handlePolicy && rows.length
          ? new Set(
              (
                await database
                  .repository('tasks')
                  .withPolicy(handlePolicy)
                  .findMany({
                    filter: (f) =>
                      f.or(rows.map((row) => f.string('id').eq(str(row.id)))),
                  })
              ).map((row) => str(row.id)),
            )
          : new Set<string>();
      return c.json({
        data: summaries.map((summary, index) => {
          const description = rows[index]?.description;
          return {
            ...summary,
            description: description ? str(description) : null,
            canUnlink: handled.has(summary.id),
          };
        }),
        meta: { total: links.length },
      });
    },
  );

  routes.get(
    '/taskTicketOptions',
    authenticate,
    authorization,
    requireAction({ resource: TICKETS_RESOURCE, action: 'handle' }, [
      'tickets',
    ]),
    describeRoute({
      'x-agent-read-opt-out':
        'Support records are not yet offered to the read-only commands of the built-in Agent.',
      tags,
      summary: 'List tickets to link a task to',
      operationId: 'listTaskTicketOptions',
      description:
        'Requires `support.tickets` `handle`: the tickets the caller may link, matching `q` by number (with or without `#`) or title, leaving out those already linked to `taskId`; most recently changed first.',
      responses: {
        '200': dataResponse(TicketOption.array()),
        ...apiErrorResponses,
        '404': apiErrorResponse(
          404,
          'The task does not exist (`TASK_NOT_FOUND`).',
        ),
      },
    }),
    apiValidator('query', TicketOptionsQuery),
    async (c) => {
      const { q, taskId, limit } = c.req.valid('query');
      let linked: string[] = [];
      if (taskId) {
        await visibleTask(c, database, taskId);
        linked = (
          await database
            .connection()
            .query.selectFrom('ticketTaskLinks')
            .select('ticketId')
            .where('taskId', '=', taskId)
            .execute()
        ).map((row) => str(row.ticketId));
      }
      const number = q ? /^(?:#|NS-)?(\d{1,9})$/i.exec(q.trim()) : null;
      const where = allOf([
        q &&
          ((f) =>
            f.or([
              f.string('title').includes(q, { mode: 'insensitive' }),
              // Someone picking a ticket types its number as far as they need to.
              ...(number ? numberStartsWith(f, number[1]) : []),
            ])),
        linked.length > 0 &&
          ((f) => f.and(linked.map((id) => f.string('id').ne(id)))),
      ]);
      const rows = await database
        .repository('tickets')
        .withPolicy(policyOf(c, 'tickets'))
        .findMany({
          ...where,
          sort: (s) => [s.field('updatedAt').desc(), s.field('id').asc()],
          limit,
        });
      const [companies, substatuses, merged] = await Promise.all([
        byIds(
          database.connection(),
          'companies',
          ['id', 'name'],
          rows.map((row) => row.companyId),
        ),
        substatusesById(
          database.connection(),
          rows.map((row) => row.substatusId),
        ),
        mergedIntoNumbers(database.connection(), rows),
      ]);
      return c.json({
        data: rows.map((row) => {
          const company = companies.get(str(row.companyId));
          return {
            id: str(row.id),
            number: Number(row.number),
            title: str(row.title),
            status: str(row.status) as 'open' | 'paused' | 'done',
            substatus: substatuses.get(str(row.substatusId)) ?? null,
            company: company
              ? { id: str(company.id), name: str(company.name) }
              : null,
            mergedIntoNumber: merged.get(str(row.id)) ?? null,
          };
        }),
      });
    },
  );

  const linkDescription = (verb: string) =>
    `Requires \`${TICKETS_RESOURCE}\` \`handle\` on the ticket and \`${TASKS_RESOURCE}\` \`handle\` on the task. ${verb} Both timelines record it.`;

  /** The ticket and task of a link request, after authorization: 404 for what the caller cannot see, 403 to change. */
  const linkParties = async (
    c: Context<SupportEnv>,
    ticketId: string,
    taskId: string,
  ) => {
    const authz = c.get('authz');
    const ticket = await visibleTicket(c, database, ticketId);
    const task = await visibleTask(c, database, taskId);
    if (!(await reachesTicket(database, authz, 'handle', ticketId)))
      throw handleDenied();
    if (!(await reachesTask(database, authz, 'handle', taskId)))
      throw taskHandleDenied();
    return { ticket, task };
  };

  routes.put(
    '/tickets/:ticketId/tasks/:taskId',
    authenticate,
    authorization,
    handling,
    describeRoute({
      tags,
      summary: 'Link a task to a ticket',
      operationId: 'linkTicketTask',
      description: linkDescription(
        'Linking a task that is linked already changes nothing.',
      ),
      responses: {
        '200': dataResponse(TaskSummary, 'The linked task.'),
        ...apiErrorResponses,
        '404': apiErrorResponse(
          404,
          'The ticket or the task does not exist (`TICKET_NOT_FOUND`, `TASK_NOT_FOUND`).',
        ),
      },
    }),
    apiValidator('param', TicketTaskParams),
    async (c) => {
      const { ticketId, taskId } = c.req.valid('param');
      await linkParties(c, ticketId, taskId);
      await database.transaction(async (connection) => {
        const [ticket, task] = await Promise.all([
          connection
            .repository('tickets')
            .findOne({ filter: { id: ticketId } }),
          connection.repository('tasks').findOne({ filter: { id: taskId } }),
        ]);
        if (!ticket) throw ticketNotFound(ticketId);
        if (!task) throw taskNotFound(taskId);
        await linkTask(connection, ticket, task, userIdOf(c));
      });
      const row = await visibleTask(c, database, taskId);
      const [summary] = await taskSummaries(database.connection(), [row]);
      return c.json({ data: summary });
    },
  );

  routes.delete(
    '/tickets/:ticketId/tasks/:taskId',
    authenticate,
    authorization,
    handling,
    describeRoute({
      tags,
      summary: 'Unlink a task from a ticket',
      operationId: 'unlinkTicketTask',
      description: linkDescription('The task itself stays.'),
      responses: {
        '204': emptyResponse('The task was unlinked.'),
        ...apiErrorResponses,
        '404': apiErrorResponse(
          404,
          'The ticket, the task or the link does not exist (`TICKET_NOT_FOUND`, `TASK_NOT_FOUND`, `LINK_NOT_FOUND`).',
        ),
      },
    }),
    apiValidator('param', TicketTaskParams),
    async (c) => {
      const { ticketId, taskId } = c.req.valid('param');
      const { ticket, task } = await linkParties(c, ticketId, taskId);
      await database.transaction(async (connection) => {
        if (!(await unlinkTask(connection, ticket, task, userIdOf(c))))
          throw notFound(
            'LINK_NOT_FOUND',
            `Task ${taskId} is not linked to ticket ${ticketId}.`,
          );
      });
      return c.body(null, 204);
    },
  );

  routes.route(
    '/',
    taskExternalRoutes({
      authenticate,
      authorization,
      handling,
      onTask: onTask('handle'),
      tracking: deps.tracking,
      view: async (c, taskId) =>
        detailFor(
          deps,
          c.get('authz'),
          userIdOf(c),
          await visibleTask(c, database, taskId),
        ),
    }),
  );

  routes.route(
    '/',
    recordLifecycleRoutes(
      {
        lifecycle: TASK_LIFECYCLE,
        collection: 'tasks',
        resource: TASKS_RESOURCE,
        noun: 'Task',
        policy: taskPolicy,
        notFound: taskNotFound,
        handleDenied: taskHandleDenied,
        deniedCode: 'TASK_HANDLE_DENIED',
        // Its issue says when it is done.
        mayFire: async (_c, id) => {
          const row = await database
            .connection()
            .query.selectFrom('tasks')
            .select(['source'])
            .where('id', '=', id)
            .executeTakeFirst();
          if (row?.source === 'external') throw externalReadOnly();
          return true;
        },
      },
      database,
      deps.runtime,
      authenticate,
      authorization,
    ),
  );

  return routes;
}
