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
import type { RepositorySort } from '@nocobase/repository-input';
import { Hono, type Context, type MiddlewareHandler } from 'hono';

import {
  amountOf,
  APPLICANT_STATES,
  APPROVAL_LIFECYCLE,
  isApplicantState,
  SubmitRefused,
} from '../../lifecycles/approvals.js';
import {
  WORKFLOWS_SETTINGS,
  APPROVALS_RESOURCE,
  TICKETS_RESOURCE,
} from '../../support/resources.js';
import {
  approvalDetail,
  approvalSummaries,
  approverOptions,
  createApproval,
  approvalDecidingSets,
  decidesApprovals,
  submitApproval,
  updateApprovalIf,
  type ApprovalDetailView,
  addApprovalComment,
  recordApprovalActivity,
} from '../../support/approvals.js';
import {
  activeUsers,
  byIds,
  mergedIntoNumbers,
  substatusesById,
  userNames,
} from '../../support/tickets.js';
import {
  attachFiles,
  deleteFiles,
  detachFiles,
  FILES_COLLECTION,
} from '../../support/files.js';
import {
  ANY_APPROVAL_ACTION,
  approvalDenied,
  approvalNotFound,
  approvalPolicy,
  openableApproval,
  reachesApproval,
  reachesApprovalWith,
  takesPartInApprovals,
} from './approval-access.js';
import {
  ApprovalDetail as ApprovalDetailSchema,
  ApprovalParams,
  ApprovalSummary,
  ApprovalTicketOption,
  ApproverPreview,
  ApproverPreviewQuery,
  ApproversQuery,
  CreateApprovalInput,
  ListApprovalsQuery,
  TicketApprovalRow,
  TicketOptionsQuery,
  UpdateApprovalInput,
  CreateApprovalCommentInput,
} from './approval-schemas.js';
import { recordLifecycleRoutes } from './lifecycle-routes.js';
import { Assignee } from './schemas.js';
import {
  allOf,
  fieldError,
  BatchMeta,
  BatchQuery,
  ListMeta,
  notCustomer,
  recordChanged,
  requireAction,
  requireActionOrSettings,
  str,
  SUPPORT_DOMAIN,
  text,
  userIdOf,
  type SupportEnv,
} from './shared.js';
import {
  availableTransitionsOf,
  denied,
  handleDenied,
  lifecycleApiError,
  reachesTicket,
  reachesTicketWith,
  ticketMerged,
  ticketNotFound,
  ticketPolicy,
} from './ticket-access.js';
import { IdempotencyHeader, TicketParams } from './ticket-schemas.js';
import { approvalCommentNotices } from '../../support/inbox-senders.js';

type Row = Record<string, unknown>;
const tags = ['Approvals'];
const create = { resource: APPROVALS_RESOURCE, action: 'create' } as const;

export interface ApprovalRouteDeps {
  database: DatabaseManager;
  runtime: () => LifecycleRuntime;
  appName: string;
  authenticate: MiddlewareHandler;
  authorization: MiddlewareHandler;
}

const DECISIONS = new Set(['approve', 'reject']);

/** Deleting what is no longer a draft: it was submitted since the page read it. */
const notDraft = () =>
  new ApiError({
    status: 'ABORTED',
    reason: 'APPROVAL_NOT_DRAFT',
    domain: SUPPORT_DOMAIN,
    message:
      'Only a draft can be deleted; a submitted approval stays on record.',
  });

/** A refused submission as field violations with their reasons; any other lifecycle refusal as usual. */
function submitError(error: unknown, inputField?: string): unknown {
  if (error instanceof SubmitRefused) {
    const [first] = error.submitProblems;
    return new ApiError({
      status: 'INVALID_ARGUMENT',
      reason: first.reason,
      domain: SUPPORT_DOMAIN,
      message: first.message,
      fieldViolations: error.submitProblems.map((problem) => ({
        field: problem.field,
        reason: problem.reason,
        description: problem.message,
      })),
    });
  }
  return lifecycleApiError(error, inputField);
}

/** Whether the caller may take part in this approval's progress: as an applicant (`create`) or a decider. */
async function takesPart(
  database: DatabaseManager,
  authz: AuthorizationContext,
  approvalId: string,
): Promise<boolean> {
  return (
    Boolean(await approvalPolicy(authz, 'create')) ||
    (await reachesApproval(database, authz, 'decide', approvalId))
  );
}

/** The approval as its page shows it to this caller. */
async function detailFor(
  deps: Pick<ApprovalRouteDeps, 'database' | 'runtime'>,
  authz: AuthorizationContext,
  userId: string,
  row: Row,
): Promise<ApprovalDetailView> {
  const id = str(row.id);
  // Each policy once; the approval was just read, so a policy over every approval reaches it without another query.
  // A ticket that no longer exists shows no link, so the same holds for its `view`.
  const [createPolicy, decidePolicy, deletePolicy, ticketViewPolicy] =
    await Promise.all([
      approvalPolicy(authz, 'create'),
      approvalPolicy(authz, 'decide'),
      approvalPolicy(authz, 'delete'),
      ticketPolicy(authz, 'view'),
    ]);
  const creates = Boolean(createPolicy);
  const [decides, deletes, ticketCanOpen, history] = await Promise.all([
    reachesApprovalWith(deps.database, decidePolicy, id),
    reachesApprovalWith(deps.database, deletePolicy, id),
    reachesTicketWith(deps.database, ticketViewPolicy, str(row.ticketId)),
    deps.runtime().history(APPROVAL_LIFECYCLE, id),
  ]);
  const available = await availableTransitionsOf(
    deps.runtime(),
    APPROVAL_LIFECYCLE,
    id,
    userId,
    creates || decides,
    'APPROVAL_ACTION_DENIED',
  );
  const allowed = (name: string) =>
    available.some(
      (transition) => transition.name === name && transition.allowed,
    );
  const status = str(row.status);
  // A draft, or one withdrawn: still the applicant's to change, as in NocoCRM.
  const applicantState = isApplicantState(status);
  const applicant = str(row.applicantId) === userId;
  return approvalDetail(deps.database.connection(), row, {
    can: {
      edit: applicantState && applicant && creates,
      delete: applicantState && deletes,
      submit: creates && allowed('submit'),
      withdraw: creates && allowed('withdraw'),
      decide: decides && (allowed('approve') || allowed('reject')),
    },
    available,
    ticketCanOpen,
    userId,
    transitions: [...history.transitions].sort((a, b) => a.version - b.version),
  });
}

/** The approval the caller may open, or 404. */
async function visibleApproval(
  c: Context<SupportEnv>,
  database: DatabaseManager,
  approvalId: string,
): Promise<Row> {
  const row = await openableApproval(
    database,
    c.get('authz'),
    userIdOf(c),
    approvalId,
  );
  if (!row) throw approvalNotFound(approvalId);
  return row;
}

async function checkItem(
  connection: DatabaseConnection,
  itemId: string,
  keep?: string,
): Promise<void> {
  const item = await connection.query
    .selectFrom('approvalItems')
    .select(['id', 'enabled'])
    .where('id', '=', itemId)
    .executeTakeFirst();
  if (!item)
    throw fieldError(
      'itemId',
      'ITEM_INVALID',
      'The approval item does not exist.',
    );
  if (!item.enabled && itemId !== keep)
    throw fieldError(
      'itemId',
      'ITEM_DISABLED',
      'This approval item is no longer in use: choose another.',
    );
}

/** An approver the applicant chooses: an enabled colleague other than themselves, who may decide approvals. */
async function checkApprover(
  connection: DatabaseConnection,
  approverId: string,
  applicantId: string,
): Promise<void> {
  if (approverId === applicantId)
    throw fieldError(
      'approverId',
      'APPROVER_IS_APPLICANT',
      'Nobody approves their own request.',
    );
  if (
    !(await activeUsers(connection, [approverId])).has(approverId) ||
    !(await decidesApprovals(connection, approverId))
  )
    throw fieldError(
      'approverId',
      'APPROVER_INVALID',
      'The approver does not exist, is disabled, is not a colleague or may not decide approvals.',
    );
}

export function approvalRoutes(deps: ApprovalRouteDeps): Hono<SupportEnv> {
  const { database, authenticate, authorization } = deps;
  const root = () => database.connection();
  const routes = new Hono<SupportEnv>();
  const participating = requireAction(ANY_APPROVAL_ACTION, ['approvals']);
  const creating = requireAction(create, ['approvals']);

  /** The draft the URL names, editable by the caller: their own, still a draft. Ahead of the validators. */
  const ownDraft: MiddlewareHandler<SupportEnv> = async (c, next) => {
    const approvalId = c.req.param('approvalId') ?? '';
    const row = await visibleApproval(c, database, approvalId);
    if (str(row.applicantId) !== userIdOf(c))
      throw denied(
        'APPROVAL_APPLICANT_ONLY',
        'Only the applicant can change their approval.',
      );
    // Submitted since it was read, perhaps by this very request's first attempt: answer the approval as it is.
    if (!isApplicantState(row.status))
      throw recordChanged(
        await detailFor(deps, c.get('authz'), userIdOf(c), row),
      );
    return next();
  };

  routes.get(
    '/approvals',
    authenticate,
    authorization,
    participating,
    describeRoute({
      'x-agent-read-opt-out':
        'Approvals are read by their approvers in the application, closed to agent credentials.',
      tags,
      summary: 'List approvals',
      operationId: 'listApprovals',
      description:
        'Requires any `support.approvals` action. `view=approver` lists the approvals the caller decides (any status), `view=mine` those they applied for, `view=all` everything within `view` (403 `APPROVAL_VIEW_DENIED` without it).',
      responses: {
        '200': listResponse(ApprovalSummary, ListMeta),
        ...apiErrorResponses,
      },
    }),
    apiValidator('query', ListApprovalsQuery),
    async (c) => {
      const query = c.req.valid('query');
      const me = userIdOf(c);
      const authz = c.get('authz');
      // `mine` and `approver` are the caller's own; `all` is what `view` reaches.
      const policy =
        query.view === 'all' ? await approvalPolicy(authz, 'view') : undefined;
      if (query.view === 'all' && !policy)
        throw denied(
          'APPROVAL_VIEW_DENIED',
          'Viewing every approval is not allowed.',
        );
      const approvals = policy
        ? database.repository('approvals').withPolicy(policy)
        : database.repository('approvals');
      const q = query.q?.trim();
      const approvalNumber = q ? /^(?:AP?-)?(\d{1,9})$/i.exec(q) : null;
      const ticketNumber = q ? /^(?:#|NS-)?(\d{1,9})$/i.exec(q) : null;
      const where = allOf([
        query.view === 'mine' && ((f) => f.string('applicantId').eq(me)),
        query.view === 'approver' && ((f) => f.string('approverId').eq(me)),
        query.status && ((f) => f.string('status').eq(query.status!)),
        query.itemId && ((f) => f.string('itemId').eq(query.itemId!)),
        query.ticketId && ((f) => f.string('ticketId').eq(query.ticketId!)),
        q &&
          ((f) =>
            f.or([
              f
                .relation('ticket')
                .some((ticket) =>
                  ticket.or([
                    ticket.string('title').includes(q, { mode: 'insensitive' }),
                    ...(ticketNumber && !/^AP?-/i.test(q)
                      ? [ticket.number('number').eq(Number(ticketNumber[1]))]
                      : []),
                  ]),
                ),
              ...(approvalNumber && !/^NS-/i.test(q)
                ? [f.number('number').eq(Number(approvalNumber[1]))]
                : []),
            ])),
      ]);
      const sort: RepositorySort<Row> =
        query.sort === 'status'
          ? (s) => [
              s.field('status')[query.order](),
              s.field('updatedAt').desc(),
              s.field('id').asc(),
            ]
          : (s) => [
              s.field(query.sort)[query.order]().nullsLast(),
              s.field('id').asc(),
            ];
      if (query.countOnly === 'true')
        return c.json({
          data: [],
          meta: {
            page: query.page,
            pageSize: query.pageSize,
            total: await approvals.count(where),
          },
        });
      const [rows, total] = await Promise.all([
        approvals.findMany({
          ...where,
          sort,
          limit: query.pageSize,
          offset: (query.page - 1) * query.pageSize,
        }),
        approvals.count(where),
      ]);
      return c.json({
        data: await approvalSummaries(root(), rows),
        meta: { page: query.page, pageSize: query.pageSize, total },
      });
    },
  );

  routes.get(
    '/approvals/approverPreview',
    authenticate,
    authorization,
    creating,
    describeRoute({
      'x-agent-read-opt-out':
        'Approvals are read by their approvers in the application, closed to agent credentials.',
      tags,
      summary: "Preview whom an item's approvers setting offers",
      operationId: 'previewApprover',
      description:
        "Requires `support.approvals` `create`. The people the item's approvers setting offers the caller, by name, without the caller and anyone who can no longer decide. Writes nothing.",
      responses: {
        '200': dataResponse(ApproverPreview),
        ...apiErrorResponses,
      },
    }),
    apiValidator('query', ApproverPreviewQuery),
    async (c) => {
      const { itemId } = c.req.valid('query');
      return c.json({
        data: await approverOptions(root(), {
          itemId,
          applicantId: userIdOf(c),
        }),
      });
    },
  );

  routes.get(
    '/approvalApprovers',
    authenticate,
    authorization,
    requireActionOrSettings([create], {
      id: WORKFLOWS_SETTINGS,
      action: 'read',
    }),
    describeRoute({
      'x-agent-read-opt-out':
        'Approvals are read by their approvers in the application, closed to agent credentials.',
      tags,
      summary: 'List the people who can be approvers',
      operationId: 'listApprovalApprovers',
      description: `Requires \`support.approvals\` \`create\` or the \`${WORKFLOWS_SETTINGS}\` settings item's \`read\`. Enabled people who may decide approvals (\`support.approvals\` \`decide\`), by name, never customer (portal) accounts, matching \`q\` by name or email, at most \`limit\` (50 by default). The caller is left out unless \`includeSelf=true\` (the approvers setting); nobody approves their own request. \`itemId\` keeps to the people that item's approvers setting offers, when it offers any.`,
      responses: {
        '200': dataResponse(Assignee.array()),
        ...apiErrorResponses,
      },
    }),
    apiValidator('query', ApproversQuery),
    async (c) => {
      const { q, limit, includeSelf, itemId } = c.req.valid('query');
      const offered = itemId
        ? (await approverOptions(root(), { itemId, applicantId: userIdOf(c) }))
            .approvers
        : [];
      let query = database
        .query()
        .selectFrom('user')
        .select(['id', 'name'])
        .where('kind', '=', 'person')
        .where('disabledAt', 'is', null)
        .where('deletedAt', 'is', null)
        .where(notCustomer);
      if (includeSelf !== 'true') query = query.where('id', '!=', userIdOf(c));
      if (offered.length)
        query = query.where(
          'id',
          'in',
          offered.map((person) => person.id),
        );
      if (q) {
        // A `%` or `_` the person typed widens the match a little; it reveals nothing beyond the list itself.
        // Lower-cased on both sides: LIKE ignores case on SQLite and MySQL but not on PostgreSQL.
        const pattern = `%${q.toLowerCase()}%`;
        query = query.where((eb) =>
          eb.or([
            eb(eb.fn.lower('name'), 'like', pattern),
            eb(eb.fn.lower('email'), 'like', pattern),
          ]),
        );
      }
      // Only whoever may decide approvals, filtered in the same read whatever the number of people.
      const deciding = await approvalDecidingSets(root());
      if (!deciding.everyone)
        query = query.where((eb) =>
          eb(
            'id',
            'in',
            eb
              .selectFrom('authorizationPermissionSetAssignments')
              .select('subjectId')
              .where('subjectType', '=', 'user')
              .where('permissionSetKey', 'in', deciding.keys),
          ),
        );
      const deciders = await query
        .orderBy('name', 'asc')
        .limit(limit)
        .execute();
      return c.json({
        data: deciders.map((row) => ({
          id: str(row.id),
          name: str(row.name),
        })),
      });
    },
  );

  // A ticket merged into another is worked on there: no approval is started on it or moved to it.
  const refuseMergedTicket = async (ticketId: string): Promise<void> => {
    const ticket = await root()
      .repository('tickets')
      .findOne({
        filter: { id: ticketId },
        select: (s) => s.fields('mergedIntoId'),
      });
    if (ticket?.mergedIntoId) throw ticketMerged();
  };

  routes.get(
    '/approvalTicketOptions',
    authenticate,
    authorization,
    creating,
    describeRoute({
      'x-agent-read-opt-out':
        'Approvals are read by their approvers in the application, closed to agent credentials.',
      tags,
      summary: 'List the tickets an approval can be started on',
      operationId: 'listApprovalTicketOptions',
      description:
        'Requires `support.approvals` `create`. Tickets the caller handles (`support.tickets` `handle`), most recently updated first, matching `q` by number (`#1009`, `1009`) or title; empty without `handle`. Creating an approval checks again.',
      responses: {
        '200': dataResponse(ApprovalTicketOption.array()),
        ...apiErrorResponses,
      },
    }),
    apiValidator('query', TicketOptionsQuery),
    async (c) => {
      const { q, limit } = c.req.valid('query');
      const policy = await ticketPolicy(c.get('authz'), 'handle');
      if (!policy) return c.json({ data: [] });
      const words = q?.trim();
      const number = words ? /^(?:#|NS-)?(\d{1,9})$/i.exec(words) : null;
      const where = allOf([
        words &&
          ((f) =>
            f.or([
              f.string('title').includes(words, { mode: 'insensitive' }),
              ...(number ? [f.number('number').eq(Number(number[1]))] : []),
            ])),
      ]);
      const rows = await database
        .repository('tickets')
        .withPolicy(policy)
        .findMany({
          ...where,
          sort: (s) => [s.field('updatedAt').desc(), s.field('id').asc()],
          limit,
        });
      // Each with its status, as a new task's ticket options are.
      const [companies, substatuses, merged] = await Promise.all([
        byIds(
          root(),
          'companies',
          ['id', 'name'],
          rows.map((row) => row.companyId),
        ),
        substatusesById(
          root(),
          rows.map((row) => row.substatusId),
        ),
        mergedIntoNumbers(root(), rows),
      ]);
      const owners = await userNames(
        root(),
        rows.map((row) => row.ownerId),
      );
      return c.json({
        data: rows.map((row) => {
          const company = companies.get(str(row.companyId));
          return {
            id: str(row.id),
            number: Number(row.number),
            title: str(row.title),
            substatus: substatuses.get(str(row.substatusId)) ?? null,
            owner: row.ownerId ? (owners.get(str(row.ownerId)) ?? null) : null,
            company: company
              ? { id: str(company.id), name: str(company.name) }
              : null,
            mergedIntoNumber: merged.get(str(row.id)) ?? null,
          };
        }),
      });
    },
  );

  routes.post(
    '/approvals',
    authenticate,
    authorization,
    creating,
    describeRoute({
      tags,
      summary: 'Start an approval',
      operationId: 'createApproval',
      description:
        'Requires `support.approvals` `create` and `support.tickets` `handle` on the ticket. Creates a draft; the approver is the applicant’s choice, or the rules’ (`approverSource`). With `submit: true` the draft is submitted in the same transaction, and a refusal creates nothing. Send an `Idempotency-Key`. A draft writes nothing on the ticket.',
      responses: {
        '201': dataResponse(ApprovalDetailSchema, 'The approval.'),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'A field is invalid (`TICKET_INVALID`, `ITEM_INVALID`, `ITEM_DISABLED`, `APPROVER_INVALID`, `APPROVER_IS_APPLICANT`, and with `submit` also `DESCRIPTION_REQUIRED`, `APPROVER_REQUIRED`), each under its field; or the operation key is invalid.',
        ),
        '403': apiErrorResponse(
          403,
          'The caller does not handle the ticket (`TICKET_HANDLE_DENIED`).',
        ),
        '409': apiErrorResponse(
          409,
          'The operation key was used for another request (`OPERATION_CONFLICT`).',
        ),
      },
    }),
    apiValidator('header', IdempotencyHeader),
    apiValidator('json', CreateApprovalInput),
    async (c) => {
      const input = c.req.valid('json');
      const key = c.req.valid('header')['idempotency-key'];
      const me = userIdOf(c);
      const authz = c.get('authz');
      if (!(await reachesTicket(database, authz, 'view', input.ticketId)))
        throw fieldError(
          'ticketId',
          'TICKET_INVALID',
          'The ticket does not exist.',
        );
      if (!(await reachesTicket(database, authz, 'handle', input.ticketId)))
        throw handleDenied();
      await refuseMergedTicket(input.ticketId);
      await checkItem(root(), input.itemId);
      if (input.approverId) await checkApprover(root(), input.approverId, me);
      let result;
      try {
        result = await executeIdempotentMutation({
          connection: root(),
          key,
          principal: `${deps.appName}:${me}`,
          operation: 'approvals/create',
          input,
          authorize: () => undefined,
          authorizeReplay: async () => undefined,
          execute: async (transaction) => {
            const created = await createApproval(
              transaction,
              deps.runtime(),
              {
                ticketId: input.ticketId,
                itemId: input.itemId,
                amount: amountOf(input.amount),
                description: input.description ?? null,
                approverId: input.approverId ?? null,
              },
              me,
            );
            await attachFiles(transaction, {
              fileIds: input.fileIds,
              ownerType: 'approval',
              ownerId: created.id,
              actorId: me,
            });
            if (input.submit)
              await submitApproval(
                transaction,
                deps.runtime(),
                created.id,
                me,
                1,
              );
            return created;
          },
        });
      } catch (error) {
        throw submitError(error);
      }
      c.header('Idempotency-Replayed', String(result.replayed));
      const row = await visibleApproval(c, database, result.data.id);
      return c.json({ data: await detailFor(deps, authz, me, row) }, 201);
    },
  );

  routes.get(
    '/approvals/:approvalId',
    authenticate,
    authorization,
    participating,
    describeRoute({
      'x-agent-read-opt-out':
        'Approvals are read by their approvers in the application, closed to agent credentials.',
      tags,
      summary: 'Get an approval',
      operationId: 'getApproval',
      description:
        'Requires `support.approvals` `view` reaching it, or being its applicant or approver while holding any approvals action. `can` says what the caller may do; `available` lists the status changes with their blockers; `history` is the log with names; a draft carries the rules’ `suggestedApprover`.',
      responses: {
        '200': dataResponse(ApprovalDetailSchema),
        ...apiErrorResponses,
        '404': apiErrorResponse(
          404,
          'The approval does not exist, or the caller may not open it (`APPROVAL_NOT_FOUND`).',
        ),
      },
    }),
    apiValidator('param', ApprovalParams),
    async (c) => {
      const { approvalId } = c.req.valid('param');
      const row = await visibleApproval(c, database, approvalId);
      return c.json({
        data: await detailFor(deps, c.get('authz'), userIdOf(c), row),
      });
    },
  );

  routes.post(
    '/approvals/:approvalId/comments',
    authenticate,
    authorization,
    participating,
    describeRoute({
      tags,
      summary: 'Comment on an approval',
      operationId: 'createApprovalComment',
      description:
        'Whoever may open the approval may comment on it, whatever its status: as `GET /approvals/:approvalId` requires. Its applicant and its approver, other than the writer, are told. Send an `Idempotency-Key`. Answers the approval with its comments.',
      responses: {
        '201': dataResponse(ApprovalDetailSchema, 'The approval.'),
        ...apiErrorResponses,
        '404': apiErrorResponse(
          404,
          'The approval does not exist, or the caller may not open it (`APPROVAL_NOT_FOUND`).',
        ),
        '409': apiErrorResponse(
          409,
          'The operation key was used for another request (`OPERATION_CONFLICT`).',
        ),
      },
    }),
    apiValidator('param', ApprovalParams),
    apiValidator('header', IdempotencyHeader),
    apiValidator('json', CreateApprovalCommentInput),
    async (c) => {
      const { approvalId } = c.req.valid('param');
      const input = c.req.valid('json');
      const key = c.req.valid('header')['idempotency-key'];
      const me = userIdOf(c);
      await visibleApproval(c, database, approvalId);
      const result = await executeIdempotentMutation({
        connection: root(),
        key,
        principal: `${deps.appName}:${me}`,
        operation: `approvals/${approvalId}/comments`,
        input,
        authorize: () => undefined,
        authorizeReplay: async () => undefined,
        execute: async (transaction) => {
          const comment = await addApprovalComment(transaction, {
            approvalId,
            authorId: me,
            content: input.content,
          });
          await approvalCommentNotices(transaction, {
            approvalId,
            commentId: comment.id,
            authorId: me,
            content: input.content,
          });
          return comment;
        },
      });
      c.header('Idempotency-Replayed', String(result.replayed));
      const row = await visibleApproval(c, database, approvalId);
      return c.json(
        { data: await detailFor(deps, c.get('authz'), me, row) },
        201,
      );
    },
  );

  routes.patch(
    '/approvals/:approvalId',
    authenticate,
    authorization,
    creating,
    ownDraft,
    describeRoute({
      tags,
      summary: 'Change a draft or withdrawn approval',
      operationId: 'updateApproval',
      description:
        'Requires `support.approvals` `create`; the applicant’s own draft, or one they withdrew. Send the fields that change with the `version` that was read. `approverId: null` goes back to the rules, which a changed item or amount asks again. With `submit: true` the draft is saved and submitted in one transaction, the rules asked once more unless the applicant chose the approver; a refusal keeps the draft as it was. A retry after an unknown outcome answers 409 with the approval as it is.',
      responses: {
        '200': dataResponse(ApprovalDetailSchema, 'The approval.'),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'A field is invalid (`TICKET_INVALID`, `TICKET_LOCKED` for one withdrawn, `ITEM_INVALID`, `ITEM_DISABLED`, `APPROVER_INVALID`, `APPROVER_IS_APPLICANT`, with `submit` also `DESCRIPTION_REQUIRED`, `APPROVER_REQUIRED`).',
        ),
        '403': apiErrorResponse(
          403,
          'Not the applicant (`APPROVAL_APPLICANT_ONLY`).',
        ),
        '404': apiErrorResponse(
          404,
          'The approval does not exist (`APPROVAL_NOT_FOUND`).',
        ),
        '409': apiErrorResponse(
          409,
          'The approval changed since it was read, or is no longer a draft (`RECORD_CHANGED`); `metadata.record` is the latest.',
        ),
      },
    }),
    apiValidator('param', ApprovalParams),
    apiValidator('json', UpdateApprovalInput),
    async (c) => {
      const { approvalId } = c.req.valid('param');
      const input = c.req.valid('json');
      const me = userIdOf(c);
      const authz = c.get('authz');
      // Moved to another ticket: one the caller may handle, as a new approval's.
      if (input.ticketId !== undefined) {
        if (!(await reachesTicket(database, authz, 'view', input.ticketId)))
          throw fieldError(
            'ticketId',
            'TICKET_INVALID',
            'The ticket does not exist.',
          );
        if (!(await reachesTicket(database, authz, 'handle', input.ticketId)))
          throw handleDenied();
        await refuseMergedTicket(input.ticketId);
      }
      const stale = async () => {
        const row = await database
          .repository('approvals')
          .findOne({ filter: { id: approvalId } });
        return recordChanged(
          row ? await detailFor(deps, authz, me, row) : null,
        );
      };
      let outcome: 'saved' | 'stale';
      try {
        outcome = await database.transaction(async (connection) => {
          const row = await connection
            .repository('approvals')
            .findOne({ filter: { id: approvalId } });
          if (
            !row ||
            !isApplicantState(row.status) ||
            Number(row.lifecycleVersion) !== input.version
          )
            return 'stale' as const;
          const values: Record<string, unknown> = {};
          if (
            input.ticketId !== undefined &&
            input.ticketId !== str(row.ticketId)
          ) {
            // A withdrawn approval's submission and withdrawal are on its ticket's timeline: it stays there.
            if (row.status !== 'draft')
              throw fieldError(
                'ticketId',
                'TICKET_LOCKED',
                'Only a draft can move to another ticket.',
              );
            values.ticketId = input.ticketId;
          }
          if (input.itemId !== undefined && input.itemId !== str(row.itemId)) {
            await checkItem(connection, input.itemId, str(row.itemId));
            values.itemId = input.itemId;
          }
          if (input.amount !== undefined)
            values.amount = amountOf(input.amount);
          if (input.description !== undefined)
            values.description = input.description;
          const itemId =
            (values.itemId as string | undefined) ?? str(row.itemId);
          const manual =
            input.approverId !== undefined
              ? input.approverId !== null
              : row.approverSource === 'manual';
          if (input.approverId) {
            await checkApprover(connection, input.approverId, me);
            Object.assign(values, {
              approverId: input.approverId,
              approverSource: 'manual',
            });
          } else if (!manual) {
            // Following the setting as the approval was created with it: the item's one approver, if exactly one.
            const { approvers } = await approverOptions(connection, {
              itemId,
              applicantId: me,
              approvalId,
            });
            const only = approvers.length === 1 ? approvers[0] : null;
            Object.assign(values, {
              approverId: only?.id ?? null,
              approverSource: only ? 'rule' : null,
            });
          }
          if (
            !(await updateApprovalIf(connection, approvalId, input.version, {
              ...values,
              updatedAt: new Date(),
            }))
          )
            return 'stale' as const;
          await recordEdits(connection, me, row, values, input);
          if (input.fileIds !== undefined) {
            // The whole set: kept ones stay, new uploads are attached, the rest go back to the uploader.
            const held = new Set(
              (
                await connection.query
                  .selectFrom('supportFiles')
                  .select('id')
                  .where('ownerType', '=', 'approval')
                  .where('ownerId', '=', approvalId)
                  .execute()
              ).map((file) => str(file.id)),
            );
            const keep = input.fileIds.filter((id) => held.has(id));
            await detachFiles(connection, 'approval', approvalId, keep);
            await attachFiles(connection, {
              fileIds: input.fileIds.filter((id) => !held.has(id)),
              ownerType: 'approval',
              ownerId: approvalId,
              actorId: me,
            });
          }
          if (input.submit)
            await submitApproval(
              connection,
              deps.runtime(),
              approvalId,
              me,
              input.version + 1,
            );
          return 'saved' as const;
        });
      } catch (error) {
        throw submitError(error);
      }
      if (outcome === 'stale') throw await stale();
      const row = await visibleApproval(c, database, approvalId);
      return c.json({ data: await detailFor(deps, authz, me, row) });
    },
  );

  routes.delete(
    '/approvals/:approvalId',
    authenticate,
    authorization,
    requireAction({ resource: APPROVALS_RESOURCE, action: 'delete' }, [
      'approvals',
    ]),
    async (c, next) => {
      const approvalId = c.req.param('approvalId') ?? '';
      const row = await visibleApproval(c, database, approvalId);
      if (
        !(await reachesApproval(database, c.get('authz'), 'delete', approvalId))
      )
        throw denied(
          'APPROVAL_DELETE_DENIED',
          'Deleting this approval is not allowed.',
        );
      if (!isApplicantState(row.status)) throw notDraft();
      return next();
    },
    describeRoute({
      tags,
      summary: 'Delete a draft or withdrawn approval',
      operationId: 'deleteApproval',
      description:
        'Requires `support.approvals` `delete` on this approval (one’s own, or every one) while it is a draft or withdrawn. One awaiting a decision, or decided, stays on record.',
      responses: {
        '204': emptyResponse('The draft was deleted.'),
        ...apiErrorResponses,
        '403': apiErrorResponse(
          403,
          'Not one the caller may delete (`APPROVAL_DELETE_DENIED`).',
        ),
        '409': apiErrorResponse(
          409,
          'It was submitted since it was read (`APPROVAL_NOT_DRAFT`).',
        ),
        '404': apiErrorResponse(
          404,
          'The approval does not exist (`APPROVAL_NOT_FOUND`).',
        ),
      },
    }),
    apiValidator('param', ApprovalParams),
    async (c) => {
      const { approvalId } = c.req.valid('param');
      const files = await database.transaction(async (connection) => {
        // Its comments go with it, once it is one that may go: a draft, or withdrawn.
        const row = await connection.query
          .selectFrom('approvals')
          .select('status')
          .where('id', '=', approvalId)
          .executeTakeFirst();
        if (
          !row ||
          !(APPLICANT_STATES as readonly string[]).includes(str(row.status))
        )
          throw notDraft();
        for (const table of ['approvalComments', 'approvalActivities'])
          await connection.query
            .deleteFrom(table)
            .where('approvalId', '=', approvalId)
            .execute();
        const result = await connection.repository('approvals').deleteMany({
          filter: (f) =>
            f.and([
              f.string('id').eq(approvalId),
              f.or(
                APPLICANT_STATES.map((state) => f.string('status').eq(state)),
              ),
            ]),
        });
        if (!result.deletedCount) throw notDraft();
        return connection.query
          .selectFrom(FILES_COLLECTION)
          .select(['id', 'key'])
          .where('ownerType', '=', 'approval')
          .where('ownerId', '=', approvalId)
          .execute();
      });
      await deleteFiles(database.connection(), files);
      return c.body(null, 204);
    },
  );

  routes.get(
    '/tickets/:ticketId/approvals',
    authenticate,
    authorization,
    requireAction({ resource: TICKETS_RESOURCE, action: 'view' }, ['tickets']),
    describeRoute({
      'x-agent-read-opt-out':
        'Approvals are read by their approvers in the application, closed to agent credentials.',
      tags,
      summary: 'List a ticket’s approvals',
      operationId: 'listTicketApprovals',
      description:
        'Requires `support.tickets` `view` on the ticket and any `support.approvals` action (403 `APPROVAL_VIEW_DENIED` without one). Every approval of the ticket, newest first; `canOpen` says whether the caller may open it.',
      responses: {
        '200': listResponse(TicketApprovalRow, BatchMeta),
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
      const authz = c.get('authz');
      const me = userIdOf(c);
      if (!(await reachesTicket(database, authz, 'view', ticketId)))
        throw ticketNotFound(ticketId);
      if (!(await takesPartInApprovals(authz)))
        throw denied(
          'APPROVAL_VIEW_DENIED',
          'Viewing approvals is not allowed.',
        );
      const rows = await database.repository('approvals').findMany({
        filter: { ticketId },
        sort: (s) => [s.field('createdAt').desc(), s.field('id').asc()],
        limit,
      });
      const total = await database
        .repository('approvals')
        .count({ filter: { ticketId } });
      const policy = await approvalPolicy(authz, 'view');
      const viewable = new Set(
        policy && rows.length
          ? (
              await database
                .repository('approvals')
                .withPolicy(policy)
                .findMany({
                  filter: (f) =>
                    f.or(rows.map((row) => f.string('id').eq(str(row.id)))),
                })
            ).map((row) => str(row.id))
          : [],
      );
      const summaries = await approvalSummaries(root(), rows);
      return c.json({
        data: summaries.map((summary, index) => {
          const row = rows[index];
          const canOpen =
            viewable.has(summary.id) ||
            str(row.applicantId) === me ||
            str(row.approverId) === me;
          // What it asks and what its approver said, for the row's preview: only to who may open it.
          const description = canOpen ? text(row.description) || null : null;
          const decisionComment = canOpen
            ? text(row.decisionComment) || null
            : null;
          return { ...summary, canOpen, description, decisionComment };
        }),
        meta: { total },
      });
    },
  );

  routes.route(
    '/',
    recordLifecycleRoutes(
      {
        lifecycle: APPROVAL_LIFECYCLE,
        collection: 'approvals',
        resource: APPROVALS_RESOURCE,
        noun: 'Approval',
        policy: (authz, action) =>
          approvalPolicy(authz, action === 'handle' ? 'decide' : 'view'),
        notFound: approvalNotFound,
        handleDenied: approvalDenied,
        deniedCode: 'APPROVAL_ACTION_DENIED',
        viewActions: ['view', 'create', 'decide'],
        canView: async (c, id) =>
          Boolean(
            await openableApproval(database, c.get('authz'), userIdOf(c), id),
          ),
        fireActions: ['create', 'decide'],
        canFire: (c, id) => takesPart(database, c.get('authz'), id),
        // Deciding takes `decide` on this approval; submitting and withdrawing, `create`. The guards then say whose.
        mayFire: async (c, id, transition) =>
          DECISIONS.has(transition)
            ? reachesApproval(database, c.get('authz'), 'decide', id)
            : Boolean(await approvalPolicy(c.get('authz'), 'create')),
        mapError: (error) => submitError(error, 'input'),
      },
      database,
      deps.runtime,
      authenticate,
      authorization,
    ),
  );

  return routes;
}

/**
 * What an edit changed, in the approval's history (`approvalActivities`): another ticket, another item, an approver picked or handed
 * back to the setting, a new description. Items and people are kept as they read then. An approver the setting moved
 * with the item is not an edit of its own: the item's change says it.
 */
async function recordEdits(
  connection: DatabaseConnection,
  actorId: string,
  row: Record<string, unknown>,
  values: Record<string, unknown>,
  input: {
    readonly description?: string | null;
    readonly approverId?: string | null;
  },
): Promise<void> {
  const approvalId = str(row.id);
  if (values.ticketId !== undefined) {
    const tickets = await connection.query
      .selectFrom('tickets')
      .select(['id', 'number', 'title'])
      .where('id', 'in', [str(row.ticketId), str(values.ticketId)])
      .execute();
    const named = (id: string) => {
      const ticket = tickets.find((entry) => str(entry.id) === id);
      return ticket
        ? { id, number: Number(ticket.number), title: str(ticket.title) }
        : null;
    };
    await recordApprovalActivity(connection, {
      approvalId,
      actorId,
      action: 'ticketChanged',
      from: named(str(row.ticketId)),
      to: named(str(values.ticketId)),
    });
  }
  if (values.itemId !== undefined) {
    const items = await connection.query
      .selectFrom('approvalItems')
      .select(['id', 'key', 'name'])
      .where('id', 'in', [str(row.itemId), str(values.itemId)])
      .execute();
    const named = (id: string) => {
      const item = items.find((entry) => str(entry.id) === id);
      return item
        ? {
            id,
            key: str(item.key),
            name: typeof item.name === 'string' ? item.name : null,
          }
        : null;
    };
    await recordApprovalActivity(connection, {
      approvalId,
      actorId,
      action: 'itemChanged',
      from: named(str(row.itemId)),
      to: named(str(values.itemId)),
    });
  }
  if (input.approverId !== undefined) {
    const before = row.approverId ? str(row.approverId) : null;
    const after =
      values.approverId === undefined
        ? before
        : values.approverId
          ? str(values.approverId)
          : null;
    if (before !== after) {
      const names = await userNames(
        connection,
        [before, after].filter(Boolean),
      );
      const person = (id: string | null) =>
        id ? (names.get(id) ?? { id, name: null }) : null;
      await recordApprovalActivity(connection, {
        approvalId,
        actorId,
        action: 'approverChanged',
        from: person(before),
        to: person(after),
      });
    }
  }
  if (
    input.description !== undefined &&
    (input.description ?? null) !==
      (typeof row.description === 'string' ? row.description : null)
  )
    await recordApprovalActivity(connection, {
      approvalId,
      actorId,
      action: 'descriptionChanged',
    });
}
