import { randomUUID } from 'node:crypto';

import {
  apiErrorResponse,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  describeRoute,
} from '@nocobase/app-server/router';
import type { DatabaseManager } from '@nocobase/db';
import { Hono, type MiddlewareHandler } from 'hono';
import { z } from 'zod';

import {
  choicesOf,
  noticeView,
  NOTICE_SOURCE,
  NOTIFICATION_TYPES,
} from '../../support/inbox.js';
import { PORTAL_ACCOUNT_NOT_ALLOWED } from '../../support/portal-guard.js';
import {
  isVersionConflict,
  iso,
  recordChanged,
  str,
  userIdOf,
  type SupportEnv,
} from './shared.js';
import { denied } from './ticket-access.js';

// The inbox's application endpoints. The in-app items themselves (list, read state, deletion) are
// `@nocobase/app-plugin-notification-in-app`'s, under `/api/notificationInApp`; the approvals waiting on the caller
// are `GET /approvals?view=approver&status=pending`. These answer what the support feature knows about the caller's
// items, and the caller's notification preferences: their own data only. A customer's portal account has no inbox:
// 403 `PORTAL_ACCOUNT_NOT_ALLOWED`.

const tags = ['Inbox'];

const Types = z.object(
  Object.fromEntries(
    NOTIFICATION_TYPES.map((type) => [type, z.boolean()]),
  ) as Record<(typeof NOTIFICATION_TYPES)[number], z.ZodBoolean>,
);

const Preferences = z
  .object({
    types: Types.meta({
      description:
        'Every notification type, on unless turned off. Decisions cannot be turned off.',
    }),
    version: z.number().int().meta({
      description: '0 until the person first saves; send it back to PUT.',
    }),
    updatedAt: z.iso.datetime().nullable(),
  })
  .meta({ ref: 'SupportNotificationPreferences' });

const PreferencesInput = z.strictObject({
  version: z.number().int().min(0),
  types: Types.partial().refine((types) => Object.keys(types).length > 0, {
    message: 'Send at least one type.',
  }),
});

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
        type: z.enum(['ticket', 'task', 'approval', 'company']),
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

  const preferencesOf = async (userId: string) => {
    const row = await root()
      .repository('supportNotificationPreferences')
      .findOne({ filter: { userId } });
    return {
      types: choicesOf(row?.types),
      version: row ? Number(row.version) : 0,
      updatedAt: row?.updatedAt ? iso(row.updatedAt) : null,
    };
  };

  routes.get(
    '/me/notificationPreferences',
    authenticate,
    staffOnly,
    describeRoute({
      tags,
      summary: 'Get my notification preferences',
      operationId: 'getMyNotificationPreferences',
      description:
        'The signed-in colleague’s own choices of which notification types reach their inbox; every type is on until turned off.',
      responses: { '200': dataResponse(Preferences), ...apiErrorResponses },
    }),
    async (c) => c.json({ data: await preferencesOf(userIdOf(c)) }),
  );

  routes.put(
    '/me/notificationPreferences',
    authenticate,
    staffOnly,
    describeRoute({
      tags,
      summary: 'Save my notification preferences',
      operationId: 'saveMyNotificationPreferences',
      description:
        'Send the types that change with the `version` that was read (0 before the first save). Applies to notifications sent from now on.',
      responses: {
        '200': dataResponse(Preferences),
        ...apiErrorResponses,
        '409': apiErrorResponse(
          409,
          'They were saved elsewhere since they were read (`RECORD_CHANGED`); `metadata.record` is the latest.',
        ),
      },
    }),
    apiValidator('json', PreferencesInput),
    async (c) => {
      const input = c.req.valid('json');
      const me = userIdOf(c);
      const repository = root().repository('supportNotificationPreferences');
      const now = new Date();
      const row = await repository.findOne({ filter: { userId: me } });
      if ((row ? Number(row.version) : 0) !== input.version)
        throw recordChanged(await preferencesOf(me));
      const types = { ...choicesOf(row?.types), ...input.types };
      try {
        if (row)
          await repository.updateOne({
            filter: { id: str(row.id) },
            ifVersion: input.version,
            values: { types, updatedAt: now },
          });
        else
          await repository.createOne({
            values: {
              id: randomUUID(),
              userId: me,
              types,
              createdAt: now,
              updatedAt: now,
            },
          });
      } catch (error) {
        // A concurrent save, or a first save that lost the race for the person's one row.
        if (
          isVersionConflict(error) ||
          (!row && (await repository.exists({ filter: { userId: me } })))
        )
          throw recordChanged(await preferencesOf(me));
        throw error;
      }
      return c.json({ data: await preferencesOf(me) });
    },
  );

  routes.get(
    '/inbox/notices',
    authenticate,
    staffOnly,
    describeRoute({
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
