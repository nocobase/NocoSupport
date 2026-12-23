import {
  apiErrorResponses,
  apiValidator,
  dataResponse,
  describeRoute,
} from '@nocobase/app-server/router';
import type { DatabaseManager } from '@nocobase/db';
import { Hono, type MiddlewareHandler } from 'hono';
import { z } from 'zod';

import {
  noticeView,
  NOTICE_SOURCE,
  NOTIFICATION_TYPES,
} from '../../support/inbox.js';
import { PORTAL_ACCOUNT_NOT_ALLOWED } from '../../support/portal-guard.js';
import { userIdOf, type SupportEnv } from './shared.js';
import { denied } from './ticket-access.js';

// The inbox's application endpoints. The in-app items themselves (list, read state, deletion) are
// `@nocobase/app-plugin-notification-in-app`'s, under `/api/notificationInApp`; approvals, and the approvals waiting
// on the caller, are the approvals plugin's own (`/api/approvalFlows`). These answer what the support feature knows about the caller's
// items: their own data only. A customer's portal account has no inbox: 403 `PORTAL_ACCOUNT_NOT_ALLOWED`.

const tags = ['Inbox'];

const Json: z.ZodType = z.lazy(() =>
  z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.null(),
    z.array(Json),
    z.record(z.string(), Json),
  ]),
);

const Notice = z
  .object({
    notificationId: z.string(),
    source: z.literal(NOTICE_SOURCE),
    kind: z.literal('info'),
    type: z.enum(NOTIFICATION_TYPES),
    subject: z
      .object({
        type: z.enum(['ticket', 'task', 'company']),
        id: z.string(),
        label: z.string().nullable(),
      })
      .nullable(),
    decisionKey: z.null(),
    data: z.record(z.string(), Json).nullable(),
    count: z.number().int(),
    resolvedAt: z.iso.datetime().nullable().meta({
      description:
        'Set once the reminder no longer holds (the SLA timer met or re-dated, the task done or re-dated, the service renewed): shown settled.',
    }),
    outcome: z.null(),
  })
  .meta({ ref: 'SupportInboxNotice' });

const NoticesQuery = z.object({
  ids: z
    .string()
    .min(1)
    .transform((value) => [
      ...new Set(
        value
          .split(',')
          .map((id) => id.trim())
          .filter(Boolean),
      ),
    ])
    .pipe(z.array(z.string().max(64)).min(1).max(100))
    .meta({
      description:
        'Up to 100 `notificationId`s of in-app items, comma-separated.',
    }),
});

export function inboxRoutes(
  database: DatabaseManager,
  authenticate: MiddlewareHandler,
): Hono<SupportEnv> {
  const routes = new Hono<SupportEnv>();
  const root = () => database.connection();

  /** The caller is a colleague: a customer's portal account has no inbox. */
  const staffOnly: MiddlewareHandler<SupportEnv> = async (c, next) => {
    const customer = await root()
      .query.selectFrom('contacts')
      .select('id')
      .where('userId', '=', userIdOf(c))
      .executeTakeFirst();
    if (customer)
      throw denied(
        PORTAL_ACCOUNT_NOT_ALLOWED,
        'A customer portal account has no inbox.',
      );
    return next();
  };

  routes.get(
    '/inbox/notices',
    authenticate,
    staffOnly,
    describeRoute({
      'x-agent-read-opt-out':
        'The own support inbox of the signed-in person, closed to agent credentials.',
      tags,
      summary: 'What the support feature knows about my in-app items',
      operationId: 'listInboxNotices',
      description:
        'For the caller’s own in-app items, by `notificationId`: who sent them (`source: support`), their type, subject and data, and for a decision whether it still waits (`resolvedAt`, `outcome`). Items the support feature did not send, or of another person, are left out.',
      responses: { '200': dataResponse(Notice.array()), ...apiErrorResponses },
    }),
    apiValidator('query', NoticesQuery),
    async (c) => {
      const { ids } = c.req.valid('query');
      const rows = await root()
        .query.selectFrom('supportNotices')
        .selectAll()
        .where('userId', '=', userIdOf(c))
        .where('notificationId', 'in', ids)
        .execute();
      return c.json({ data: rows.map(noticeView) });
    },
  );

  return routes;
}
