import { randomUUID } from 'node:crypto';

import { authenticationToken } from '@nocobase/app-plugin-authentication';
import { authorizationToken } from '@nocobase/app-plugin-authorization/server';
import type { Application } from '@nocobase/app-server/application';
import {
  ApiError,
  apiErrorResponse,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  defineApiRoutes,
  describeRoute,
  executeIdempotentMutation,
  getClientAddress,
  listResponse,
  type AppApiRouteContribution,
} from '@nocobase/app-server/router';
import { loggingToken } from '@nocobase/app-server/logging';
import { databaseManagerToken, type DatabaseConnection } from '@nocobase/db';
import { Hono, type MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import { supportMailToken } from '../../providers/support-mail.js';
import {
  FORM_REQUESTS_SETTINGS,
  WEB_FORM_SETTINGS,
} from '../../support/resources.js';
import { readSetting } from '../../support/settings.js';
import { RECORD_NAME_MAX, TICKET_TITLE_WIDTH } from '../../support/values.js';
import {
  CountOnly,
  Page,
  NameWithin,
  PageSize,
  RequestText,
  requireSettings,
  str,
  SUPPORT_DOMAIN,
  userIdOf,
  userNames,
  type Condition,
  type SupportEnv,
} from './shared.js';
import { IdempotencyHeader } from './ticket-schemas.js';

// The public web form and the queue behind it. Whoever fills in the form is unknown: an address typed into it proves
// nothing, so nothing here makes a ticket, tells them whether the address is known, or mails anyone until a person at
// support has looked. That also keeps the form from being a way to send mail to a third party.

type Row = Record<string, unknown>;

const tags = ['Web form'];
const HOUR_MS = 60 * 60_000;
const RETENTION_MS = 30 * 24 * HOUR_MS;
/**
 * How much one address can send. Behind a proxy not named in `security.trustedProxies` all visitors share one, so there
 * it also caps the whole form.
 */
const PER_ADDRESS_PER_HOUR = 20;
/** Beyond this, more from one address is dropped without saying so, as it would only repeat. */
const PER_EMAIL_PER_HOUR = 5;
const ALL_PER_HOUR = 200;
/** A flood stops at what a person could still clear. */
const MOST_WAITING = 2000;

const Id = z.string().min(1).max(36);
const Params = z.object({ id: Id });
const SubmitInput = z.strictObject({
  name: NameWithin(RECORD_NAME_MAX, 120),
  email: z.email().max(320),
  // Asked of everyone: support serves companies, and the request is matched to one before it becomes a ticket.
  company: NameWithin(RECORD_NAME_MAX, 255),
  title: NameWithin(TICKET_TITLE_WIDTH, 255),
  description: RequestText.pipe(z.string().min(1)),
  website: z.string().max(255).optional().meta({
    description: 'Left empty by people. Filled in, the request is dropped.',
  }),
});
const ConvertInput = z
  .strictObject({
    contactId: Id.optional(),
    companyId: Id.optional(),
    name: z.string().trim().min(1).max(64).optional(),
    // As claiming mail takes them: a new contact's, or what an existing one lacks.
    phone: z.string().trim().max(64).optional(),
    jobTitle: z.string().trim().max(255).optional(),
  })
  .refine((v) => Boolean(v.contactId || (v.companyId && v.name)));
const Named = z.object({ id: z.string(), name: z.string() });
const RequestSummary = z
  .object({
    id: z.string(),
    name: z.string(),
    email: z.string(),
    company: z.string().nullable(),
    title: z.string(),
    preview: z.string().meta({
      description: 'The start of what was asked, on one line, for the list.',
    }),
    createdAt: z.unknown(),
    state: z.enum(['pending', 'converted', 'ignored']),
    decidedAt: z.unknown().meta({
      description:
        'When a person made it a ticket or ignored it; null while it waits.',
    }),
    decidedBy: Named.nullable().meta({
      description: 'Who made it a ticket or ignored it.',
    }),
    ticket: z
      .object({ id: z.string(), number: z.number(), title: z.string() })
      .nullable()
      .meta({ description: 'The ticket it became.' }),
  })
  .meta({ ref: 'SupportFormRequestSummary' });
const RequestDetail = RequestSummary.extend({
  description: z.string(),
  ticketId: z.string().nullable(),
  match: z.object({ contact: Named, company: Named }).nullable().meta({
    description:
      'The contact with this address, when exactly one has it. A hint for the person deciding: the address is unproven.',
  }),
}).meta({ ref: 'SupportFormRequest' });

const closed = () =>
  new ApiError({
    status: 'NOT_FOUND',
    reason: 'FORM_CLOSED',
    domain: SUPPORT_DOMAIN,
    message: 'This form is not open.',
  });
const notFound = () =>
  new ApiError({
    status: 'NOT_FOUND',
    reason: 'FORM_REQUEST_NOT_FOUND',
    domain: SUPPORT_DOMAIN,
    message: 'This request has already been dealt with.',
  });

const STATES = ['pending', 'converted', 'ignored'] as const;
type RequestState = (typeof STATES)[number];
const stateOf = (value: unknown): RequestState =>
  STATES.find((state) => state === value) ?? 'pending';

export const supportWebFormRoutes: AppApiRouteContribution<Application> =
  defineApiRoutes((app) => {
    const routes = new Hono<SupportEnv>();
    const database = app.container.resolve(databaseManagerToken);
    const mail = () => app.container.resolve(supportMailToken);
    const auth = app.container.resolve(authenticationToken).required();
    const authz = app.container.resolve(authorizationToken).middleware();
    const root = (): DatabaseConnection => database.connection();
    const logger = app.container.resolve(loggingToken).getLogger('web-form');
    /**
     * The one employed contact at an active company whose address a request came from, if exactly one: the request is
     * theirs, as the request's drawer proposes. Two contacts with one address say nothing about which one it is.
     */
    const knownContact = async (
      connection: DatabaseConnection,
      email: string,
    ): Promise<string | null> => {
      const contacts = await connection.query
        .selectFrom('contacts as c')
        .innerJoin('companies as co', 'co.id', 'c.companyId')
        .select('c.id')
        .where((eb) => eb(eb.fn.lower('c.email'), '=', email))
        .where('c.employed', '=', true)
        .where('co.status', '=', 'active')
        .limit(2)
        .execute();
      return contacts.length === 1 ? str(contacts[0].id) : null;
    };
    /**
     * A request from a known contact's address becomes their ticket at once, as a person converting it would make it:
     * replies go to that address, so whoever typed it gets nothing back unless they are that contact. Anything else, or
     * a conversion that fails, waits for a person.
     */
    const convertKnown = async (id: string): Promise<void> => {
      const ticketId = await database.transaction(async (connection) => {
        const row = await connection
          .repository('supportFormRequests')
          .findOne({ filter: { id, state: 'pending' } });
        if (!row) return null;
        const contactId = await knownContact(connection, str(row.email));
        const { mailboxId } = (await readSetting(connection, 'webForm')).values;
        if (!contactId || !mailboxId) return null;
        const opened = await mail().openFromForm(connection, row, {
          mailboxId,
          contactId,
        });
        // Decided by nobody: the list says it became a ticket by itself.
        const claimed = await connection.query
          .updateTable('supportFormRequests')
          .set({
            state: 'converted',
            ticketId: opened,
            decidedById: null,
            decidedAt: new Date(),
          })
          .where('id', '=', id)
          .where('state', '=', 'pending')
          .execute();
        // A manual decision may have won while the ticket was being opened. Roll back the ticket too.
        if (claimed.updatedCount !== 1) throw notFound();
        return opened;
      });
      // The acknowledgement goes out after, as a claimed mail's does: a provider can take seconds to accept it, while the
      // ticket is already made. What is not sent stays queued, and every mailbox poll sends it again.
      if (ticketId)
        void mail()
          .submitTicket(ticketId)
          .catch(() => undefined);
    };
    // Requests as listed: with who decided them, and the ticket one became, by its number and title.
    const summaries = async (rows: readonly Row[]) => {
      const ticketIds = [
        ...new Set(rows.map((r) => str(r.ticketId)).filter(Boolean)),
      ];
      const tickets = new Map(
        (ticketIds.length
          ? await root()
              .query.selectFrom('tickets')
              .select(['id', 'number', 'title'])
              .where('id', 'in', ticketIds)
              .execute()
          : []
        ).map((t) => [
          str(t.id),
          { id: str(t.id), number: Number(t.number), title: str(t.title) },
        ]),
      );
      const people = await userNames(
        database,
        rows.map((r) => r.decidedById).filter(Boolean),
      );
      return rows.map((row) => ({
        id: str(row.id),
        name: str(row.name),
        email: str(row.email),
        company: row.company ? str(row.company) : null,
        title: str(row.title),
        preview: str(row.description)
          .replace(/\s+/gu, ' ')
          .trim()
          .slice(0, 300),
        createdAt: row.createdAt,
        state: stateOf(row.state),
        decidedAt: row.decidedAt ?? null,
        decidedBy: row.decidedById
          ? (people.get(str(row.decidedById)) ?? {
              id: str(row.decidedById),
              name: '',
            })
          : null,
        ticket: row.ticketId ? (tickets.get(str(row.ticketId)) ?? null) : null,
      }));
    };
    for (const path of [
      '/formRequests',
      '/formRequests/*',
      '/supportWebForm/*',
    ])
      routes.use(path, auth, authz);
    const permission =
      (action: string): MiddlewareHandler<SupportEnv> =>
      async (c, next) => {
        await c.get('authz').require({
          resource: { type: 'resource', id: FORM_REQUESTS_SETTINGS },
          action,
        });
        return next();
      };

    /** The mailbox the form answers from, when it is open and that mailbox still works. */
    const openMailbox = async (): Promise<string | null> => {
      const { enabled, mailboxId } = (await readSetting(root(), 'webForm'))
        .values;
      if (!enabled || !mailboxId) return null;
      const mailbox = await root()
        .query.selectFrom('supportMailboxes')
        .select('id')
        .where('id', '=', mailboxId)
        .where('enabled', '=', true)
        .executeTakeFirst();
      return mailbox ? mailboxId : null;
    };

    /** Whether at least `most` rows exist since `since` that match. Reads no more than it needs to say so. */
    const reached = async (
      most: number,
      since: Date,
      where?: { column: string; value: string },
    ): Promise<boolean> => {
      let query = root()
        .query.selectFrom('supportFormRequests')
        .select('id')
        .where('createdAt', '>=', since);
      if (where) query = query.where(where.column, '=', where.value);
      return (await query.limit(most).execute()).length >= most;
    };

    // Public, because whoever uses this has no account. What keeps it from being abused is what it refuses below.
    routes.get(
      '/publicForm',
      describeRoute({
        'x-agent-read-opt-out':
          'The public web form: for visitors and its administrators, not agent credentials.',
        tags,
        summary: 'Say whether the web form is open',
        operationId: 'getPublicForm',
        description: 'Public. Says nothing but whether it is open.',
        responses: {
          '200': dataResponse(z.object({ open: z.boolean() })),
          ...apiErrorResponses,
        },
      }),
      async (c) => c.json({ data: { open: (await openMailbox()) !== null } }),
    );

    routes.post(
      '/publicForm/requests',
      bodyLimit({
        maxSize: 64 * 1024,
        onError: () => {
          throw new ApiError({
            status: 'INVALID_ARGUMENT',
            reason: 'INVALID_INPUT',
            domain: SUPPORT_DOMAIN,
            message: 'This is too long.',
          });
        },
      }),
      describeRoute({
        tags,
        summary: 'Send a request through the web form',
        operationId: 'submitPublicForm',
        description:
          'Public. Answers the same whether the address is known or not, and whether the request was kept, so it reveals nothing about who is a customer. A person at support decides what becomes of it.',
        responses: {
          '202': dataResponse(z.object({ received: z.literal(true) })),
          ...apiErrorResponses,
          '404': apiErrorResponse(404, 'The form is closed (`FORM_CLOSED`).'),
          '429': apiErrorResponse(
            429,
            'Too much has come in (`FORM_RATE_LIMITED`).',
          ),
        },
      }),
      apiValidator('json', SubmitInput),
      async (c) => {
        const input = c.req.valid('json');
        if ((await openMailbox()) === null) throw closed();
        const received = c.json({ data: { received: true as const } }, 202);
        if (input.website) return received;
        const now = new Date();
        const hourAgo = new Date(now.getTime() - HOUR_MS);
        const clientAddress = getClientAddress(c)?.slice(0, 64) ?? null;
        const waiting = await root()
          .query.selectFrom('supportFormRequests')
          .select('id')
          .where('state', '=', 'pending')
          .limit(MOST_WAITING)
          .execute();
        if (
          waiting.length >= MOST_WAITING ||
          (await reached(ALL_PER_HOUR, hourAgo)) ||
          (clientAddress !== null &&
            (await reached(PER_ADDRESS_PER_HOUR, hourAgo, {
              column: 'clientAddress',
              value: clientAddress,
            })))
        )
          throw new ApiError({
            status: 'RESOURCE_EXHAUSTED',
            reason: 'FORM_RATE_LIMITED',
            domain: SUPPORT_DOMAIN,
            message: 'Too much has come in. Try again later.',
          });
        const email = input.email.trim().toLowerCase();
        if (
          await reached(PER_EMAIL_PER_HOUR, hourAgo, {
            column: 'email',
            value: email,
          })
        )
          return received;
        // Sending twice by accident leaves one.
        const repeat = await root()
          .query.selectFrom('supportFormRequests')
          .select('id')
          .where('email', '=', email)
          .where('title', '=', input.title)
          .where('description', '=', input.description)
          .where('createdAt', '>=', hourAgo)
          .executeTakeFirst();
        if (repeat) return received;
        const id = randomUUID();
        await root()
          .query.insertInto('supportFormRequests')
          .values({
            id,
            name: input.name,
            email,
            company: input.company || null,
            title: input.title,
            description: input.description,
            clientAddress,
            state: 'pending',
            createdAt: now,
          })
          .execute();
        // What has been dealt with goes after a month; what waits stays until someone looks.
        await root()
          .query.deleteFrom('supportFormRequests')
          .where('state', '!=', 'pending')
          .where('createdAt', '<', new Date(now.getTime() - RETENTION_MS))
          .execute();
        // After answering, so the answer is the same and as quick whoever the address belongs to.
        setTimeout(() => {
          convertKnown(id).catch((error: unknown) => {
            logger.warn(
              { requestId: id, error: String(error) },
              'A request from a known contact could not become a ticket; it waits for a person.',
            );
          });
        }, 0);
        return received;
      },
    );

    routes.get(
      '/supportWebForm/mailboxes',
      requireSettings(WEB_FORM_SETTINGS, 'read'),
      describeRoute({
        'x-agent-read-opt-out':
          'The public web form: for visitors and its administrators, not agent credentials.',
        tags,
        summary: 'List the mailboxes the form can answer from',
        operationId: 'listSupportWebFormMailboxes',
        description: `The enabled mailboxes. Requires \`${WEB_FORM_SETTINGS}\` \`read\`.`,
        responses: {
          '200': dataResponse(
            z.array(
              z.object({
                id: z.string(),
                address: z.string(),
                displayName: z.string(),
              }),
            ),
          ),
          ...apiErrorResponses,
        },
      }),
      async (c) => {
        const rows = await root()
          .query.selectFrom('supportMailboxes')
          .select(['id', 'address', 'displayName'])
          .where('enabled', '=', true)
          .orderBy('address', 'asc')
          .limit(200)
          .execute();
        return c.json({
          data: rows.map((row) => ({
            id: str(row.id),
            address: str(row.address),
            displayName: str(row.displayName),
          })),
        });
      },
    );

    routes.get(
      '/formRequests',
      permission('read'),
      describeRoute({
        'x-agent-read-opt-out':
          'The public web form: for visitors and its administrators, not agent credentials.',
        tags,
        summary: 'List what the web form brought in',
        operationId: 'listSupportFormRequests',
        description: `What waits for a decision, newest first; or what became a ticket, or was ignored, the latest decided first. Requires \`${FORM_REQUESTS_SETTINGS}\` \`read\`.`,
        responses: {
          '200': listResponse(RequestSummary),
          ...apiErrorResponses,
        },
      }),
      apiValidator(
        'query',
        z.object({
          page: Page,
          pageSize: PageSize,
          countOnly: CountOnly,
          // What waits for a person, what became a ticket, or what was ignored.
          view: z.enum(STATES).default('pending'),
          // Words of the subject, or of the name, address or company the person typed.
          q: z.string().trim().max(200).optional(),
        }),
      ),
      async (c) => {
        const { page, pageSize, countOnly, view, q } = c.req.valid('query');
        const repository = root().repository('supportFormRequests');
        const filter: Condition = (f) =>
          f.and([
            f.string('state').eq(view),
            ...(q
              ? [
                  f.or(
                    (['title', 'name', 'email', 'company'] as const).map(
                      (field) =>
                        f.string(field).includes(q, { mode: 'insensitive' }),
                    ),
                  ),
                ]
              : []),
          ]);
        const total = await repository.count({ filter });
        if (countOnly === 'true')
          return c.json({ data: [], meta: { total, page, pageSize } });
        const rows = await repository.findMany({
          filter,
          sort: (s) =>
            view === 'pending'
              ? [s.field('createdAt').desc(), s.field('id').desc()]
              : [
                  s.field('decidedAt').desc(),
                  s.field('createdAt').desc(),
                  s.field('id').desc(),
                ],
          limit: pageSize,
          offset: (page - 1) * pageSize,
        });
        return c.json({
          data: await summaries(rows),
          meta: { total, page, pageSize },
        });
      },
    );

    // Before `/formRequests/:id`, which would otherwise take `channel` for an id.
    routes.get(
      '/formRequests/channel',
      permission('read'),
      describeRoute({
        'x-agent-read-opt-out':
          'The public web form: for visitors and its administrators, not agent credentials.',
        tags,
        summary: 'Say whether the web form is open',
        operationId: 'readSupportFormRequestsChannel',
        description: `Whether the web form is turned on, and nothing else of its settings, for whoever reads its requests: the sidebar shows Forms only while it is on or a request waits. Requires \`${FORM_REQUESTS_SETTINGS}\` \`read\`.`,
        responses: {
          '200': dataResponse(z.object({ enabled: z.boolean() })),
          ...apiErrorResponses,
        },
      }),
      async (c) => {
        const { enabled } = (await readSetting(root(), 'webForm')).values;
        return c.json({ data: { enabled: Boolean(enabled) } });
      },
    );

    routes.get(
      '/formRequests/:id',
      permission('read'),
      describeRoute({
        'x-agent-read-opt-out':
          'The public web form: for visitors and its administrators, not agent credentials.',
        tags,
        summary: 'Read one request from the web form',
        operationId: 'getSupportFormRequest',
        description: `Requires \`${FORM_REQUESTS_SETTINGS}\` \`read\`.`,
        responses: {
          '200': dataResponse(RequestDetail),
          ...apiErrorResponses,
          '404': apiErrorResponse(404),
        },
      }),
      apiValidator('param', Params),
      async (c) => {
        const row = await root()
          .repository('supportFormRequests')
          .findOne({ filter: { id: c.req.valid('param').id } });
        if (!row) throw notFound();
        // Two contacts with an address say nothing about which one this is.
        const contacts = await root()
          .query.selectFrom('contacts')
          .select(['id', 'name', 'companyId'])
          .where((eb) => eb(eb.fn.lower('email'), '=', str(row.email)))
          .where('employed', '=', true)
          .limit(2)
          .execute();
        const contact = contacts.length === 1 ? contacts[0] : undefined;
        const company = contact
          ? await root()
              .query.selectFrom('companies')
              .select(['id', 'name'])
              .where('id', '=', str(contact.companyId))
              .where('status', '=', 'active')
              .executeTakeFirst()
          : undefined;
        const [described] = await summaries([row]);
        return c.json({
          data: {
            ...described,
            description: str(row.description),
            ticketId: row.ticketId ? str(row.ticketId) : null,
            match:
              contact && company
                ? {
                    contact: { id: str(contact.id), name: str(contact.name) },
                    company: { id: str(company.id), name: str(company.name) },
                  }
                : null,
          },
        });
      },
    );

    routes.post(
      '/formRequests/:id/convert',
      permission('convert'),
      describeRoute({
        tags,
        summary: 'Make a ticket of a request from the web form',
        operationId: 'convertSupportFormRequest',
        description: `Under a contact with the same address, or a new one on a chosen company. Replies then go by email from the form's mailbox. Requires \`${FORM_REQUESTS_SETTINGS}\` \`convert\`.`,
        responses: {
          '200': dataResponse(z.object({ id: Id, ticketId: z.string() })),
          ...apiErrorResponses,
          '400': apiErrorResponse(
            400,
            'The contact has another address or the company is not active (`MAIL_CONTACT_INVALID`), or no mailbox is set (`WEB_FORM_MAILBOX_REQUIRED`).',
          ),
          '404': apiErrorResponse(404),
        },
      }),
      apiValidator('param', Params),
      apiValidator('header', IdempotencyHeader),
      apiValidator('json', ConvertInput),
      async (c) => {
        const { id } = c.req.valid('param');
        const input = c.req.valid('json');
        const decidedById = userIdOf(c);
        const result = await executeIdempotentMutation({
          connection: root(),
          key: c.req.valid('header')['idempotency-key'],
          principal: `${app.appName}:${decidedById}`,
          operation: `formRequest:${id}:convert`,
          input,
          authorize: () => undefined,
          authorizeReplay: async () => undefined,
          execute: async (connection) => {
            const { mailboxId } = (await readSetting(connection, 'webForm'))
              .values;
            if (!mailboxId)
              throw new ApiError({
                status: 'INVALID_ARGUMENT',
                reason: 'WEB_FORM_MAILBOX_REQUIRED',
                domain: SUPPORT_DOMAIN,
                message: 'The web form has no mailbox to answer from.',
              });
            const row = await connection
              .repository('supportFormRequests')
              .findOne({ filter: { id, state: 'pending' } });
            if (!row) throw notFound();
            const ticketId = await mail().openFromForm(connection, row, {
              mailboxId,
              ...input,
              decidedById,
            });
            const claimed = await connection.query
              .updateTable('supportFormRequests')
              .set({
                state: 'converted',
                ticketId,
                decidedById,
                decidedAt: new Date(),
              })
              .where('id', '=', id)
              .where('state', '=', 'pending')
              .execute();
            if (claimed.updatedCount !== 1) throw notFound();
            return { id, ticketId };
          },
        });
        // The acknowledgement goes out after the answer, as a claimed mail's does: a provider can take seconds to accept
        // it, while the ticket is already made. What is not sent stays queued, and every mailbox poll sends it again.
        void mail()
          .submitTicket(result.data.ticketId)
          .catch(() => undefined);
        return c.json({ data: result.data });
      },
    );

    routes.post(
      '/formRequests/:id/ignore',
      permission('ignore'),
      describeRoute({
        tags,
        summary: 'Set aside a request from the web form',
        operationId: 'ignoreSupportFormRequest',
        description: `Nobody is told. Requires \`${FORM_REQUESTS_SETTINGS}\` \`ignore\`.`,
        responses: {
          '200': dataResponse(z.object({ id: Id })),
          ...apiErrorResponses,
          '404': apiErrorResponse(404),
        },
      }),
      apiValidator('param', Params),
      apiValidator('header', IdempotencyHeader),
      apiValidator('json', z.object({})),
      async (c) => {
        const { id } = c.req.valid('param');
        const decidedById = userIdOf(c);
        const result = await executeIdempotentMutation({
          connection: root(),
          key: c.req.valid('header')['idempotency-key'],
          principal: `${app.appName}:${decidedById}`,
          operation: `formRequest:${id}:ignore`,
          input: {},
          authorize: () => undefined,
          authorizeReplay: async () => undefined,
          execute: async (connection) => {
            const ignored = await connection.query
              .updateTable('supportFormRequests')
              .set({ state: 'ignored', decidedById, decidedAt: new Date() })
              .where('id', '=', id)
              .where('state', '=', 'pending')
              .execute();
            if (ignored.updatedCount !== 1) throw notFound();
            return { id };
          },
        });
        return c.json({ data: result.data });
      },
    );

    routes.post(
      '/formRequests/:id/restore',
      permission('ignore'),
      describeRoute({
        tags,
        summary: 'Take back a request set aside from the web form',
        operationId: 'restoreSupportFormRequest',
        description: `Handled again as if it had just come in: from a known contact's address it becomes their ticket, anything else waits for a person. Answers \`converted\` with the ticket when it became one. Requires \`${FORM_REQUESTS_SETTINGS}\` \`ignore\`.`,
        responses: {
          '200': dataResponse(
            z.object({
              id: Id,
              state: z.enum(['pending', 'converted']),
              ticketId: z.string().nullable(),
            }),
          ),
          ...apiErrorResponses,
          '404': apiErrorResponse(404),
        },
      }),
      apiValidator('param', Params),
      apiValidator('header', IdempotencyHeader),
      apiValidator('json', z.object({})),
      async (c) => {
        const { id } = c.req.valid('param');
        const decidedById = userIdOf(c);
        await executeIdempotentMutation({
          connection: root(),
          key: c.req.valid('header')['idempotency-key'],
          principal: `${app.appName}:${decidedById}`,
          operation: `formRequest:${id}:restore`,
          input: {},
          authorize: () => undefined,
          authorizeReplay: async () => undefined,
          execute: async (connection) => {
            const restored = await connection.query
              .updateTable('supportFormRequests')
              .set({ state: 'pending', decidedById: null, decidedAt: null })
              .where('id', '=', id)
              .where('state', '=', 'ignored')
              .execute();
            if (restored.updatedCount !== 1) throw notFound();
            return { id };
          },
        });
        // As a request that just came in: a known contact's becomes their ticket.
        await convertKnown(id).catch((error: unknown) => {
          logger.warn(
            { requestId: id, error: String(error) },
            'A restored request from a known contact could not become a ticket; it waits for a person.',
          );
        });
        const row = await root()
          .query.selectFrom('supportFormRequests')
          .select(['state', 'ticketId'])
          .where('id', '=', id)
          .executeTakeFirst();
        return c.json({
          data: {
            id,
            state: row?.state === 'converted' ? 'converted' : 'pending',
            ticketId: row?.ticketId ? str(row.ticketId) : null,
          },
        });
      },
    );

    const router = new Hono();
    router.route('/', routes);
    return router;
  });
