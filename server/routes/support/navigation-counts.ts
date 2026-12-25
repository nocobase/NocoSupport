import type { AuthorizationContext } from '@nocobase/app-plugin-authorization/server';
import {
  ApiError,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  describeRoute,
} from '@nocobase/app-server/router';
import { AuthorizationDeniedError } from '@nocobase/authorization/core';
import type { DatabaseManager } from '@nocobase/db';
import { Hono, type MiddlewareHandler } from 'hono';
import { z } from 'zod';

import type { ImLogger } from '../../providers/support-im/values.js';
import type { SupportTaskTracking } from '../../providers/support-external/service.js';
import { PENDING_MAIL_SETTINGS } from '../../providers/support-mail/contracts.js';
import { ticketList, type PagedReader } from '../../providers/ticket-list.js';
import { listApprovals } from '../../support/approvals.js';
import {
  NAVIGATION_COUNTS,
  type NavigationCountName,
} from '../../support/navigation-counts.js';
import { FORM_REQUESTS_SETTINGS } from '../../support/resources.js';
import { ListApprovalsQuery } from './approval-schemas.js';
import { waitingMail } from './mail.js';
import { userIdOf, type SupportEnv } from './shared.js';
import { ListTasksQuery } from './task-schemas.js';
import { taskList } from './tasks.js';
import { ticketPolicy } from './ticket-access.js';
import { ListTicketsQuery } from './ticket-schemas.js';

const NAMES = Object.keys(NAVIGATION_COUNTS) as [
  NavigationCountName,
  ...NavigationCountName[],
];

export interface NavigationCountDeps {
  readonly database: DatabaseManager;
  readonly tracking: () => SupportTaskTracking;
  readonly logger: Pick<ImLogger, 'warn'>;
  readonly authenticate: MiddlewareHandler;
  readonly authorization: MiddlewareHandler;
}

interface Caller {
  readonly authz: AuthorizationContext;
  readonly me: string;
  readonly now: Date;
}

/** A count, or null for a caller who may not read its list. */
type Count = (caller: Caller) => Promise<number | null>;

/** A failure that says the caller may not read the list, rather than that reading it went wrong. */
const refused = (error: unknown): boolean =>
  error instanceof AuthorizationDeniedError ||
  (error instanceof ApiError && error.status === 'PERMISSION_DENIED');

/**
 * Each count, by the reading its list's route does: the list's own function asked for its total alone, or the list's
 * filter, under the permission that route requires.
 */
function countReaders({
  database,
  tracking,
}: NavigationCountDeps): () => Record<NavigationCountName, Count> {
  const queryOf = (name: NavigationCountName) => ({
    ...NAVIGATION_COUNTS[name].query,
    countOnly: 'true',
  });
  const may = async (
    { authz }: Caller,
    type: string,
    id: string,
    action: string,
  ) =>
    (await authz.authorize({ resource: { type, id }, action })).effect !==
    'deny';

  return () => {
    // One permission check for every count of tickets the request asks for.
    let policy: ReturnType<typeof ticketPolicy> | undefined;
    const tickets =
      (name: NavigationCountName): Count =>
      async ({ authz, me, now }) => {
        const view = await (policy ??= ticketPolicy(authz, 'view'));
        if (!view) return null;
        const { meta } = await ticketList(
          database,
          database
            .repository('tickets')
            .withPolicy(view) as unknown as PagedReader,
          ListTicketsQuery.parse(queryOf(name)),
          me,
          now,
        );
        return meta.total;
      };
    return {
      myTickets: tickets('myTickets'),
      'tickets-unassigned': tickets('tickets-unassigned'),
      'tickets-awaitingReply': tickets('tickets-awaitingReply'),
      'tickets-breached': tickets('tickets-breached'),
      'tickets-warning': tickets('tickets-warning'),
      tasks: async ({ authz, me, now }) =>
        (
          await taskList(
            { database, tracking },
            authz,
            ListTasksQuery.parse(queryOf('tasks')),
            me,
            now,
          )
        ).meta.total,
      // Whatever waits on them: anyone may be asked to decide.
      approvals: async ({ me }) =>
        (
          await listApprovals(
            database.connection(),
            me,
            ListApprovalsQuery.parse(queryOf('approvals')),
            true,
          )
        ).total,
      pendingMail: async (by) =>
        (await may(by, 'resource', PENDING_MAIL_SETTINGS, 'read'))
          ? database
              .connection()
              .repository('supportMailMessages')
              .count({ filter: waitingMail })
          : null,
      formRequests: async (by) =>
        (await may(by, 'resource', FORM_REQUESTS_SETTINGS, 'read'))
          ? database
              .connection()
              .repository('supportFormRequests')
              .count({ filter: { state: 'pending' } })
          : null,
      knowledgeGaps: async (by) =>
        (await may(by, 'kb', 'kb.knowledge', 'read.all'))
          ? database
              .connection()
              .repository('supportKnowledgeGaps')
              .count({ filter: { status: 'open' } })
          : null,
    };
  };
}

/**
 * `GET /supportNavigationCounts`: the sidebar's counts in one request. The session and the caller's grants are read
 * once for all of them, and each count is its list's total under that list's permissions; a count the caller may not
 * read, or that failed, is left out, as the sidebar shows nothing for it.
 */
export function navigationCountRoutes(
  deps: NavigationCountDeps,
): Hono<SupportEnv> {
  const { authenticate, authorization, logger } = deps;
  const readers = countReaders(deps);
  const routes = new Hono<SupportEnv>();
  routes.get(
    '/supportNavigationCounts',
    authenticate,
    authorization,
    describeRoute({
      'x-agent-read-opt-out':
        'The staff sidebar’s counts: read by the pages, and the same as the lists they total.',
      tags: ['Support'],
      summary: "Read the sidebar's counts",
      operationId: 'getSupportNavigationCounts',
      description:
        "The totals of the lists the staff sidebar counts, by entry: `myTickets` and the tickets' views of work (`tickets-unassigned`, `tickets-awaitingReply`, `tickets-breached`, `tickets-warning`), `tasks` (the caller's), `approvals` (waiting on the caller), `pendingMail`, `formRequests` and `knowledgeGaps`. Each is its list's `meta.total` under that list's own permissions; one the caller may not read, or that failed, is left out. `names` asks for some of them, all by default.",
      responses: {
        '200': dataResponse(
          z
            .partialRecord(z.enum(NAMES), z.number().int())
            .meta({ ref: 'SupportNavigationCounts' }),
        ),
        ...apiErrorResponses,
      },
    }),
    apiValidator(
      'query',
      z.object({
        names: z.string().max(512).optional().meta({
          description: 'Comma-separated count names; all if left out.',
        }),
      }),
    ),
    async (c) => {
      const asked = c.req.valid('query').names;
      const names = asked
        ? NAMES.filter((name) => asked.split(',').includes(name))
        : NAMES;
      const caller = {
        authz: c.get('authz'),
        me: userIdOf(c),
        now: new Date(),
      };
      const read = readers();
      const counts = await Promise.all(
        names.map(async (name) => {
          try {
            const total = await read[name](caller);
            return total === null ? [] : [[name, total] as const];
          } catch (error) {
            if (!refused(error))
              logger.warn(
                { err: error, count: name },
                'A sidebar count failed.',
              );
            return [];
          }
        }),
      );
      return c.json({ data: Object.fromEntries(counts.flat()) });
    },
  );
  return routes;
}
