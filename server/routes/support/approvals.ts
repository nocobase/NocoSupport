import {
  approvalRouteMiddleware,
  approvalRouter,
  viewerOf,
} from '@nocobase/app-plugin-approvals/server/route-kit';
import { approvalViewsToken } from '@nocobase/app-plugin-approvals/server/tokens';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import {
  apiErrorResponse,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  describeRoute,
  listResponse,
} from '@nocobase/app-server/router';
import { databaseManagerToken } from '@nocobase/db';
import type { ServiceToken } from '@nocobase/service-provider';
import type { Hono } from 'hono';

import { SUPPORT_APPROVAL_KEY } from '../../support/approval-flow.js';
import { ticketRefKey } from '../../support/approval-ref.js';
import {
  approvalFiles,
  approvalRecords,
  draftReader,
  listApprovals,
  ticketApprovalIds,
} from '../../support/approvals.js';
import {
  byIds,
  mergedIntoNumbers,
  substatusesById,
  userNames,
} from '../../support/tickets.js';
import {
  ApprovalDetail,
  ApprovalParams,
  ApprovalSummary,
  ApprovalTicketOption,
  ListApprovalsQuery,
  TicketApprovalRow,
  TicketApprovalsParams,
  TicketOptionsQuery,
} from './approval-schemas.js';
import { allOf, ListMeta, notFound, numberStartsWith, str } from './shared.js';
import {
  denied,
  reachesTicket,
  ticketNotFound,
  ticketPolicy,
} from './ticket-access.js';

type ServiceOf<T> = T extends ServiceToken<infer Service> ? Service : never;
type Views = ServiceOf<typeof approvalViewsToken>;
type Events = Awaited<ReturnType<Views['events']>>['data'][number][];

const tags = ['Support approvals'];
const AGENT_OPT_OUT = {
  'x-agent-read-opt-out':
    'Approvals are read by the people who apply and decide, closed to agent credentials.',
} as const;
/** More events than any one approval has; the plugin answers at most this many at once. */
const EVENTS_PAGE = 100;
/** The events an approval's history tells; the plugin's others (an unread copy, a write-back) are not the reader's. */
const TOLD = new Set([
  'submit',
  'resubmit',
  'approve',
  'reject',
  'return',
  'withdraw',
  'cancel',
  'terminate',
  'auto_approve',
  'comment',
]);

/**
 * What the approvals pages read. The approvals plugin runs the approval and answers every write itself
 * (`/approvalFlows/…`); these add the ticket's facts to its documents, under its own rules on who sees which: the plugin
 * decides whether the caller may open a document and what they may do with it.
 */
export function approvalRoutes(app: AppPluginApplication): Hono {
  const { container } = app;
  const { auth, authz } = approvalRouteMiddleware(app);
  const database = () => container.resolve(databaseManagerToken);
  const views = () => container.resolve(approvalViewsToken);
  const routes = approvalRouter();

  routes.get(
    '/approvals',
    auth,
    authz,
    describeRoute({
      ...AGENT_OPT_OUT,
      tags,
      summary: 'List approvals',
      operationId: 'listApprovals',
      description:
        'The approvals the caller decides (`approver`) or applied for (`mine`), or every one (`all`, needs `approvalFlows.documents` `view`). A draft is listed only for its applicant.',
      responses: {
        '200': listResponse(ApprovalSummary, ListMeta),
        ...apiErrorResponses,
      },
    }),
    apiValidator('query', ListApprovalsQuery),
    async (c) => {
      const { countOnly, ...query } = c.req.valid('query');
      const viewer = await viewerOf(c, app);
      if (query.view === 'all' && !viewer.canView)
        throw denied(
          'APPROVALS_VIEW_DENIED',
          'Viewing every approval needs the approvals view permission.',
        );
      const { data, total } = await listApprovals(
        database().connection(),
        viewer.id,
        query,
        countOnly === 'true',
      );
      return c.json({
        data,
        meta: { page: query.page, pageSize: query.pageSize, total },
      });
    },
  );

  routes.get(
    '/approvals/:approvalId',
    auth,
    authz,
    describeRoute({
      ...AGENT_OPT_OUT,
      tags,
      summary: 'Get an approval',
      operationId: 'getApproval',
      description:
        'For its applicant, who decides or decided it, and whoever holds `approvalFlows.documents` `view`; a draft only for its applicant.',
      responses: {
        '200': dataResponse(ApprovalDetail),
        ...apiErrorResponses,
        '404': apiErrorResponse(404, 'The approval does not exist.'),
      },
    }),
    apiValidator('param', ApprovalParams),
    async (c) => {
      const { approvalId } = c.req.valid('param');
      const viewer = await draftReader(
        database().connection(),
        approvalId,
        await viewerOf(c, app),
      );
      // Refuses whoever takes no part in it, before anything of it is read here.
      const document = await views().document(approvalId, viewer);
      const [record] =
        document.approvalKey === SUPPORT_APPROVAL_KEY
          ? await approvalRecords(database().connection(), [approvalId])
          : [];
      if (!record)
        throw notFound(
          'APPROVAL_NOT_FOUND',
          `Approval ${approvalId} was not found.`,
        );
      const { summary, ticketStatus } = record;
      const events: Events = [];
      if (document.run) {
        let pageToken: string | undefined;
        do {
          const page = await views().events(approvalId, viewer, {
            pageSize: EVENTS_PAGE,
            ...(pageToken ? { pageToken } : {}),
          });
          events.push(...page.data);
          pageToken = page.meta.nextPageToken;
        } while (pageToken);
      }
      const canOpen = summary.ticket
        ? await reachesTicket(
            database(),
            c.get('authz'),
            'view',
            summary.ticket.id,
          )
        : false;
      const task = document.myTasks.find((mine) => mine.allowed?.length);
      const allowed = (action: string) =>
        task?.allowed?.some((name) => name === action) ?? false;
      const { actions } = document;
      return c.json({
        data: {
          ...summary,
          ticket:
            summary.ticket && ticketStatus
              ? { ...summary.ticket, ...ticketStatus, canOpen }
              : null,
          // As the plugin answers it, so a field the caller may not see stays out.
          description: str(document.values.description) || null,
          decisionComment: record.decisionComment,
          isApplicant: summary.applicant?.id === viewer.id,
          task:
            task && document.run
              ? {
                  id: task.id,
                  revision: document.run.revision,
                  approve: allowed('approve'),
                  reject: allowed('reject'),
                  return: allowed('return'),
                  needsComment: {
                    approve: task.needsComment?.approve ?? false,
                    reject: task.needsComment?.reject ?? false,
                    return: task.needsComment?.return ?? true,
                  },
                }
              : null,
          returnedRun:
            actions.resubmit && document.run
              ? { runId: document.run.id, revision: document.run.revision }
              : null,
          can: {
            edit: actions.edit,
            delete: actions.delete,
            submit: actions.submit,
            resubmit: actions.resubmit,
            withdraw: actions.withdraw.allowed,
            cancel: actions.cancel,
            comment: actions.comment,
          },
          history: [
            {
              id: 'create',
              action: 'create',
              at: summary.createdAt,
              actor: summary.applicant,
              comment: null,
              changes: [],
            },
            ...events
              .filter((event) => TOLD.has(event.action))
              .map((event) => ({
                id: event.id,
                action: event.action,
                at: event.at,
                actor: event.actor
                  ? { id: event.actor.id, name: event.actor.nickname }
                  : null,
                comment:
                  str(event.data.comment) || str(event.data.reason) || null,
                changes:
                  event.action === 'resubmit' ? changesOf(event.data) : [],
              })),
          ],
          files: approvalFiles(
            approvalId,
            document.values.attachments,
            summary.updatedAt,
          ),
        },
      });
    },
  );

  routes.get(
    '/tickets/:ticketId/approvals',
    auth,
    authz,
    describeRoute({
      ...AGENT_OPT_OUT,
      tags,
      summary: "List a ticket's approvals",
      operationId: 'listTicketApprovals',
      description:
        'For whoever may view the ticket (`support.tickets` `view`), the newest first: the submitted ones, whose number, item, amount and decision the ticket’s activity tells too, and the caller’s own drafts. What only the approval’s page tells comes with those the caller may open (`canOpen`).',
      responses: {
        '200': dataResponse(TicketApprovalRow.array()),
        ...apiErrorResponses,
        '404': apiErrorResponse(
          404,
          'The ticket does not exist (`TICKET_NOT_FOUND`).',
        ),
      },
    }),
    apiValidator('param', TicketApprovalsParams),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      const viewer = await viewerOf(c, app);
      const policy = await ticketPolicy(c.get('authz'), 'view');
      const ticket =
        policy &&
        (await database()
          .repository('tickets')
          .withPolicy(policy)
          .findOne({ filter: { id: ticketId } }));
      if (!ticket) throw ticketNotFound(ticketId);
      const number = Number(ticket.number);
      const connection = database().connection();
      const ids = await ticketApprovalIds(connection, number, viewer.id);
      if (!ids.length) return c.json({ data: [] });
      const [records, visible] = await Promise.all([
        approvalRecords(connection, ids),
        viewer.canView
          ? new Set(ids)
          : views()
              .documents(viewer, {
                refKey: ticketRefKey(number),
                approvalKey: SUPPORT_APPROVAL_KEY,
                mine: false,
                page: 1,
                pageSize: 100,
              })
              .then(({ data }) => new Set(data.map((row) => row.id))),
      ]);
      return c.json({
        data: records.map(({ summary, description, decisionComment }) => {
          const canOpen = visible.has(summary.id);
          return {
            ...summary,
            canOpen,
            description: canOpen ? description : null,
            decisionComment: canOpen ? decisionComment : null,
          };
        }),
      });
    },
  );

  routes.get(
    '/approvalTicketOptions',
    auth,
    authz,
    describeRoute({
      ...AGENT_OPT_OUT,
      tags,
      summary: 'List the tickets an approval can be started on',
      operationId: 'listApprovalTicketOptions',
      description:
        'The tickets the caller handles (`support.tickets` `handle`), most recently updated first, matching `q` by number or title; empty without `handle`. Creating an approval checks again.',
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
      const number = q ? /^(?:#|NS-)?(\d{1,9})$/iu.exec(q) : null;
      const rows = await database()
        .repository('tickets')
        .withPolicy(policy)
        .findMany({
          ...allOf([
            q &&
              ((f) =>
                f.or([
                  f.string('title').includes(q, { mode: 'insensitive' }),
                  ...(number ? numberStartsWith(f, number[1]) : []),
                ])),
          ]),
          sort: (s) => [s.field('updatedAt').desc(), s.field('id').asc()],
          limit,
        });
      const connection = database().connection();
      const [companies, substatuses, merged, owners] = await Promise.all([
        byIds(
          connection,
          'companies',
          ['id', 'name'],
          rows.map((row) => row.companyId),
        ),
        substatusesById(
          connection,
          rows.map((row) => row.substatusId),
        ),
        mergedIntoNumbers(connection, rows),
        userNames(
          connection,
          rows.map((row) => row.ownerId),
        ),
      ]);
      return c.json({
        data: rows.map((row) => {
          const company = companies.get(str(row.companyId));
          return {
            id: str(row.id),
            number: Number(row.number),
            title: str(row.title),
            substatus: substatuses.get(str(row.substatusId)) ?? null,
            owner: owners.get(str(row.ownerId)) ?? null,
            company: company
              ? { id: str(company.id), name: str(company.name) }
              : null,
            mergedIntoNumber: merged.get(str(row.id)) ?? null,
          };
        }),
      });
    },
  );

  return routes as unknown as Hono;
}

/** What the applicant changed, by field; the values the approval works out itself are left out. */
function changesOf(
  data: Readonly<Record<string, unknown>>,
): { field: string; from: unknown; to: unknown }[] {
  const changes = data.changes as
    | Record<string, { from: unknown; to: unknown; computed?: boolean }>
    | undefined;
  return Object.entries(changes ?? {})
    .filter(([, change]) => !change.computed)
    .map(([field, { from, to }]) => ({ field, from, to }));
}
