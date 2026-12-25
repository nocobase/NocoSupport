import type { Application } from '@nocobase/app-server/application';
import { randomUUID } from 'node:crypto';
import { mailServiceToken } from '@nocobase/app-plugin-mail/server';
import { authenticationToken } from '@nocobase/app-plugin-authentication';
import { authorizationToken } from '@nocobase/app-plugin-authorization/server';
import { databaseManagerToken } from '@nocobase/db';
import {
  defineApiRoutes,
  describeRoute,
  apiValidator,
  apiErrorResponses,
  apiErrorResponse,
  dataResponse,
  emptyResponse,
  listResponse,
  executeIdempotentMutation,
  type AppApiRouteContribution,
} from '@nocobase/app-server/router';
import { Hono } from 'hono';
import { z } from 'zod';
import { supportMailServersToken } from '../../providers/support-mail.js';
import { MAILBOX_SETTINGS } from '../../providers/support-mail/contracts.js';
import { mailError } from '../../providers/support-mail/service.js';
import { onDuplicate, userIdOf, type SupportEnv } from './shared.js';
import { IdempotencyHeader } from './ticket-schemas.js';

const Id = z.string().min(1).max(255);
const Host = z
  .string()
  .trim()
  .min(1)
  .max(255)
  .regex(/^[a-zA-Z0-9.:_-]+$/)
  .transform((host) => host.toLowerCase());
const Port = z.number().int().min(1).max(65535);
export const MailServerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .regex(/^[^\r\n]+$/),
  imapHost: Host,
  imapPort: Port,
  imapSecure: z.boolean(),
  smtpHost: Host,
  smtpPort: Port,
  smtpSecure: z.boolean(),
  sentCopyMode: z.enum(['server', 'client']),
});
const ServerView = MailServerSchema.extend({ id: Id, key: z.string() });
/** Where a saved password goes, and how: changing any of it needs the mailboxes to connect again. */
const ENDPOINT = [
  'imapHost',
  'imapPort',
  'imapSecure',
  'smtpHost',
  'smtpPort',
  'smtpSecure',
] as const;
const tags = ['Support mail'];

/** The IMAP/SMTP servers mailboxes connect through; connecting a mailbox needs the same permission. */
export const supportMailServerRoutes: AppApiRouteContribution<Application> =
  defineApiRoutes((app) => {
    const routes = new Hono<SupportEnv>();
    const database = app.container.resolve(databaseManagerToken);
    const servers = () => app.container.resolve(supportMailServersToken);
    const auth = app.container.resolve(authenticationToken).required();
    const authz = app.container.resolve(authorizationToken).middleware();
    const root = () => database.connection();
    const connect = {
      resource: { type: 'resource', id: MAILBOX_SETTINGS },
      action: 'connect',
    } as const;
    for (const path of ['/supportMailServers', '/supportMailServers/*'])
      routes.use(path, auth, authz, async (c, next) => {
        await c.get('authz').require(connect);
        return next();
      });
    const notFound = () => mailError('MAIL_SERVER_NOT_FOUND', 'NOT_FOUND');
    /** Whether a mailbox is connected through this server, whose saved password Mail signs in with there. */
    const inUse = async (key: string, actorId: string) =>
      (
        await app.container
          .resolve(mailServiceToken)
          .listManagedAccounts({ actorId })
      ).some((account) => account.provider.name === key);
    const principal = (userId: string) => `${app.appName}:${userId}`;

    routes.get(
      '/supportMailServers',
      describeRoute({
        'x-agent-read-opt-out':
          'Channel and integration settings: administration only, closed to agent credentials.',
        tags,
        summary: 'List the mail servers set up in the settings',
        operationId: 'listSupportMailServers',
        responses: { '200': listResponse(ServerView), ...apiErrorResponses },
      }),
      async (c) => {
        const rows = await servers().list();
        return c.json({ data: rows, meta: { total: rows.length } });
      },
    );
    routes.post(
      '/supportMailServers',
      describeRoute({
        tags,
        summary: 'Set up a mail server',
        operationId: 'createSupportMailServer',
        responses: {
          '200': dataResponse(ServerView),
          ...apiErrorResponses,
          '400': apiErrorResponse(400),
        },
      }),
      apiValidator('header', IdempotencyHeader),
      apiValidator('json', MailServerSchema),
      async (c) => {
        const input = c.req.valid('json');
        await servers().validateTargets(input);
        const result = await executeIdempotentMutation({
          connection: root(),
          key: c.req.valid('header')['idempotency-key'],
          principal: principal(userIdOf(c)),
          operation: 'supportMailServers:create',
          input,
          authorize: () => undefined,
          authorizeReplay: async () => undefined,
          execute: async (connection) => {
            const now = new Date();
            const row = {
              id: randomUUID(),
              key: await servers().freshKey(connection, input.imapHost),
              ...input,
            };
            await connection.query
              .insertInto('supportMailServers')
              .values({ ...row, createdAt: now, updatedAt: now })
              .execute();
            return row;
          },
        }).catch(
          onDuplicate(() => mailError('MAIL_SERVER_EXISTS', 'ALREADY_EXISTS')),
        );
        await servers().refresh();
        return c.json({ data: result.data });
      },
    );
    const Params = z.object({ id: Id });
    routes.put(
      '/supportMailServers/:id',
      describeRoute({
        tags,
        summary: 'Change a mail server',
        description:
          'Its hosts, ports and encryption stay as they are while a mailbox is connected through it (`MAIL_SERVER_IN_USE`); its name and where sent mail is kept can always change.',
        operationId: 'updateSupportMailServer',
        responses: {
          '200': dataResponse(ServerView),
          ...apiErrorResponses,
          '400': apiErrorResponse(400),
          '404': apiErrorResponse(404),
        },
      }),
      apiValidator('param', Params),
      apiValidator('header', IdempotencyHeader),
      apiValidator('json', MailServerSchema),
      async (c) => {
        const input = c.req.valid('json');
        await servers().validateTargets(input);
        const { id } = c.req.valid('param');
        const current = (await servers().list()).find((s) => s.id === id);
        if (!current) throw notFound();
        // Mail would send the saved passwords of its mailboxes to the new address: they are disconnected first, and
        // connected again by whoever knows the password.
        if (
          ENDPOINT.some((field) =>
            typeof input[field] === 'boolean'
              ? Boolean(current[field]) !== input[field]
              : current[field] !== input[field],
          ) &&
          (await inUse(current.key, userIdOf(c)))
        )
          throw mailError('MAIL_SERVER_IN_USE');
        const result = await executeIdempotentMutation({
          connection: root(),
          key: c.req.valid('header')['idempotency-key'],
          principal: principal(userIdOf(c)),
          operation: 'supportMailServers:update',
          input: { id, ...input },
          authorize: () => undefined,
          authorizeReplay: async () => undefined,
          execute: async (connection) => {
            const [found] = await connection.query
              .selectFrom('supportMailServers')
              .select('key')
              .where('id', '=', id)
              .execute();
            if (!found) throw notFound();
            await connection.query
              .updateTable('supportMailServers')
              .set({ ...input, updatedAt: new Date() })
              .where('id', '=', id)
              .execute();
            return { id, key: String(found.key), ...input };
          },
        });
        await servers().refresh();
        return c.json({ data: result.data });
      },
    );
    // Deleting needs no operation key, like every other delete here: a repeat finds nothing and answers 404.
    routes.delete(
      '/supportMailServers/:id',
      describeRoute({
        tags,
        summary: 'Remove a mail server no mailbox is connected through',
        operationId: 'deleteSupportMailServer',
        responses: {
          '204': emptyResponse('The mail server was removed.'),
          ...apiErrorResponses,
          '400': apiErrorResponse(400),
          '404': apiErrorResponse(404),
        },
      }),
      apiValidator('param', Params),
      async (c) => {
        const { id } = c.req.valid('param');
        const row = (await servers().list()).find((s) => s.id === id);
        if (!row) throw notFound();
        if (await inUse(row.key, userIdOf(c)))
          throw mailError('MAIL_SERVER_IN_USE');
        const removed = await root()
          .query.deleteFrom('supportMailServers')
          .where('id', '=', id)
          .execute();
        if (removed.deletedCount !== 1) throw notFound();
        await servers().refresh();
        return c.body(null, 204);
      },
    );
    const router = new Hono();
    router.route('/', routes);
    return router;
  });
