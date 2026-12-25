import type { Application } from '@nocobase/app-server/application';
import type { AppApiRouteContribution } from '@nocobase/app-server/router';
import { randomUUID } from 'node:crypto';
import { mailServiceToken } from '@nocobase/app-plugin-mail/server';
import {
  userAdministrationServiceToken,
  authenticationToken,
} from '@nocobase/app-plugin-authentication';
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
} from '@nocobase/app-server/router';
import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { z } from 'zod';
import {
  supportMailServersToken,
  supportMailToken,
} from '../../providers/support-mail.js';
import {
  createMailOAuthBrowserBinding,
  handleMailApiError,
  isHttpsOrigin,
  setMailOAuthBrowserBindingCookie,
} from '@nocobase/app-plugin-mail/server/route-kit';
import {
  isBlockedMailTarget,
  MAIL_TARGET_BLOCKED,
} from '../../providers/support-mail/target.js';
import { MailServerSchema } from './mail-servers.js';
import {
  detectMailServer,
  systemDns,
} from '../../providers/support-mail/detect.js';
import { unquotedText } from '../../providers/support-mail/mail-body.js';
import {
  mailError,
  refusedByPolicy,
  type MailboxInput,
} from '../../providers/support-mail/service.js';
import { readSetting } from '../../support/settings.js';
import {
  AckTexts,
  completeAcks,
  legacyAck,
} from '../../support/acknowledgements.js';
import { sentRecipients } from '../../support/mail-recipients.js';
import {
  MAILBOX_SETTINGS,
  PENDING_MAIL_SETTINGS,
  MAIL_OPERATIONS,
  IGNORED_SENDER,
  fullMailText,
  shownMailBody,
  shownReplyBody,
} from '../../providers/support-mail/contracts.js';
import type {
  IncomingMail,
  MailEnvelope,
} from '../../providers/support-mail/contracts.js';
import {
  fieldError,
  requireSettings,
  str,
  userIdOf,
  userNames,
  type SupportEnv,
  CountOnly,
  Page,
  PageSize,
  type Condition,
  onDuplicate,
} from './shared.js';
import { IdempotencyHeader } from './ticket-schemas.js';
import {
  companyLogos,
  servedMimeType,
  UPLOAD_POLICY,
} from '../../support/files.js';
import {
  reachesTicket,
  denied,
  ticketNotFound,
  ticketPolicy,
} from './ticket-access.js';
import { PRIORITIES } from '../../support/values.js';
import { activeUsers } from '../../support/tickets.js';

const Id = z.string().min(1).max(255);
const Params = z.object({ id: Id });
const TicketParams = z.object({ ticketId: Id });

/** The most of a mail's attachment that is passed on: more than any mailbox takes. */
const MOST_ATTACHMENT_BYTES = 50 * 1024 * 1024;

/** Breaks a stream off once more than `limit` bytes went through, whatever size was declared. */
const cappedAt = (limit: number) => {
  let sent = 0;
  return new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      sent += chunk.byteLength;
      if (sent > limit)
        controller.error(new Error('The mail attachment is too large.'));
      else controller.enqueue(chunk);
    },
  });
};
const DeliveryParams = z.object({ ticketId: Id, deliveryId: Id });
const Mailbox = z.object({
  serviceUserId: Id,
  accountId: Id,
  identityId: Id,
  displayName: z
    .string()
    .trim()
    .min(1)
    .max(255)
    .regex(/^[^\r\n]+$/),
  enabled: z.boolean().default(false),
  serviceId: Id.nullable().default(null),
  priority: z.enum(PRIORITIES).default('normal'),
  tagIds: z.array(Id).max(100).default([]),
  // Senders whose mail goes straight to ignored mail unless they are contacts: `name@example.com`, or `@example.com`
  // for every address at that domain (not its subdomains).
  ignoredSenders: z
    .array(z.string().trim().toLowerCase().max(255).regex(IGNORED_SENDER))
    .max(500)
    .default([]),
  acknowledge: z.boolean().default(false),
  // The acknowledgement in each of the twelve languages, sent in the customer's as written; a language left out, or
  // left empty, is as shipped. Returned with every language.
  acks: AckTexts.default({}),
});
/**
 * A mailbox as the API shows it: its acknowledgement in every language, the one text it kept before standing for its
 * own until it is saved again, and not that text itself.
 */
function mailboxView(row: Record<string, unknown>): Record<string, unknown> {
  const { ack, ...rest } = row;
  return { ...rest, acks: completeAcks('mail', row.acks, legacyAck(ack)) };
}
const MailboxView = Mailbox.extend({
  id: Id,
  // The demo dataset's mailbox: no account behind it, so it takes in no mail and sends none.
  demo: z.boolean(),
  address: z.string(),
  cursor: z.string().nullable(),
  enabledAt: z.unknown(),
  syncError: z.string().nullable(),
  createdAt: z.unknown(),
  updatedAt: z.unknown(),
});
const PendingView = z.object({
  id: Id,
  mailboxId: Id,
  state: z.string(),
  reason: z.string().nullable(),
  snapshot: z.unknown(),
  ticketId: Id.nullable(),
  entryId: Id.nullable(),
  createdAt: z.unknown(),
});
// The message's attachments as the staff pages show files, read from Mail until the mail is claimed.
const PendingFile = z.object({
  id: Id,
  filename: z.string(),
  ext: z.string(),
  mimeType: z.string(),
  size: z.number(),
  createdAt: z.unknown(),
  updatedAt: z.unknown(),
  contentUrl: z.string(),
  inline: z.boolean(),
  // Why the upload policy will leave it out of the ticket, by its name, size or count; null when it goes in.
  refusal: z
    .enum([
      'FILE_TYPE_BLOCKED',
      'FILE_TOO_LARGE',
      'FILE_TYPE_MISMATCH',
      'MAIL_TOO_MANY_ATTACHMENTS',
    ])
    .nullable(),
});
const PendingSummary = PendingView.omit({ snapshot: true }).extend({
  // When the mailbox received it, or when it was recorded when the provider does not say.
  receivedAt: z.unknown(),
  // When it was ignored, by a person or the automatic filter; null while it waits.
  ignoredAt: z.unknown(),
  // Who ignored it by hand; null when a filter or the ignored senders did, or it was ignored before this was kept.
  ignoredBy: z.object({ id: Id, name: z.string() }).nullable(),
  // How processed mail went into its ticket: opened it or was added to it, and who did it by hand (null on its own).
  outcome: z.enum(['created', 'added']).nullable(),
  processedAt: z.unknown(),
  processedBy: z.object({ id: Id, name: z.string() }).nullable(),
  // The support mailbox it came to, by its address and the name it sends under.
  mailbox: z
    .object({ id: Id, address: z.string(), displayName: z.string() })
    .nullable(),
  // The ticket processed mail went into; null otherwise or once that ticket is gone.
  ticket: z
    .object({ id: Id, number: z.number(), title: z.string() })
    .nullable(),
  subject: z.string(),
  from: z.unknown(),
  preview: z.string(),
  hasAttachments: z.boolean(),
});
const MailAddressView = z.object({
  address: z.string(),
  name: z.string().optional(),
});
// A stored envelope as the ticket shows it; JSON may come back as text, by dialect.
const readEnvelope = (
  value: unknown,
): { from: MailEnvelope['from']; cc: MailEnvelope['cc'] } | null => {
  const item = (typeof value === 'string' ? JSON.parse(value) : value) as
    MailEnvelope | null | undefined;
  if (!item) return null;
  return {
    from: item.from ?? null,
    cc: Array.isArray(item.cc) ? item.cc : [],
  };
};
const DeliveryView = z.object({
  id: Id,
  mailboxId: Id,
  ticketId: Id,
  entryId: Id.nullable(),
  submissionId: Id.nullable(),
  status: z.string(),
  error: z.string().nullable(),
  createdAt: z.unknown(),
  deliveryError: z.unknown().optional(),
  canRetry: z.boolean().optional(),
  refreshUnavailable: z.boolean().optional(),
  // Whom it went to and was copied to, once composed.
  to: z.array(MailAddressView).optional(),
  cc: z.array(MailAddressView).optional(),
  text: z.string().nullable().optional().meta({
    description:
      'An acknowledgement’s text as it went, in the language it was sent in; absent for a reply, whose text is its message.',
  }),
});
const ignoreInput = z.object({
  // Also ignore its sender from now on: its address, or every address at its domain.
  ignoreSender: z.enum(['address', 'domain']).optional(),
});
const claimInput = z
  .object({
    // The new ticket's title, as the person named it; mail that goes into an existing ticket leaves its title alone.
    title: z.string().trim().min(1).max(255).optional(),
    // Whom the new ticket goes to: someone else only with `assign` on tickets, as when creating one.
    ownerId: Id.nullable().optional(),
    contactId: Id.optional(),
    companyId: Id.optional(),
    name: z.string().trim().min(1).max(64).optional(),
    // A new contact's, or what an existing contact does not have yet; an existing value is never replaced here.
    phone: z.string().trim().max(64).optional(),
    jobTitle: z.string().trim().max(255).optional(),
    // Mail that replies to a ticket: `join` adds it to that ticket when its sender is not one of the ticket's contacts
    // yet, making them one; `new` makes a ticket of its own whatever it replies to. Left out, it follows its thread.
    thread: z.enum(['join', 'new']).optional(),
    // With `join`, for mail whose thread names several tickets (`MAIL_THREAD_CONFLICT`): which of them it goes to.
    ticketId: Id.optional(),
  })
  .refine((v) => Boolean(v.contactId || (v.companyId && v.name)));
const tags = ['Support mail'];
const permission =
  (id: string, action: string): MiddlewareHandler<SupportEnv> =>
  async (c, next) => {
    await c
      .get('authz')
      .require({ resource: { type: 'resource', id }, action });
    return next();
  };
/**
 * What an acknowledgement said as it went: the composed mail's text, translated if it was, else what it was made from;
 * without the customer's mail it quoted beneath, which the timeline shows already.
 */
const acknowledgementText = (r: Record<string, unknown>): string | null => {
  let compose: unknown = r.compose;
  if (typeof compose === 'string')
    try {
      compose = JSON.parse(compose);
    } catch {
      compose = null;
    }
  const composed =
    compose && typeof compose === 'object'
      ? (compose as { text?: unknown }).text
      : undefined;
  const sent =
    (typeof composed === 'string' && composed.trim() ? composed : null) ??
    (str(r.text).trim() ? str(r.text) : null);
  return sent === null ? null : unquotedText(sent);
};

const readDelivery = (r: Record<string, unknown>) =>
  Object.fromEntries(
    [
      'id',
      'mailboxId',
      'ticketId',
      'entryId',
      'submissionId',
      'status',
      'error',
      'createdAt',
      'deliveryError',
      'canRetry',
      'refreshUnavailable',
    ].map((k) => [k, r[k] ?? null]),
  );

/** Mail that waits for a person: the pending mail list's first view, and what the sidebar counts. */
export const waitingMail: Condition = (f) =>
  f.or([f.string('state').eq('pending'), f.string('state').eq('retry')]);

export const supportMailRoutes: AppApiRouteContribution<Application> =
  defineApiRoutes((app) => {
    const routes = new Hono<SupportEnv>();
    const database = app.container.resolve(databaseManagerToken);
    const service = () => app.container.resolve(supportMailToken);
    const auth = app.container.resolve(authenticationToken).required();
    const authz = app.container.resolve(authorizationToken).middleware();
    const root = () => database.connection();
    type Connection = ReturnType<typeof root>;
    /** A message still waiting for a person, or not found. */
    /** A message waiting for a person, or one that was ignored, which can be read and restored; not found otherwise. */
    /** Mail a person decides about, or, to be read, also mail already processed into a ticket. */
    async function pendingMail(id: string, { processed = false } = {}) {
      const row = await root()
        .repository('supportMailMessages')
        .findOne({ filter: { id } });
      const states = ['pending', 'retry', 'ignored'];
      if (processed) states.push('processed');
      // A support mailbox's own sent copy is listed nowhere, so it is read nowhere either.
      if (
        !row ||
        !states.includes(str(row.state)) ||
        row.reason === 'MAIL_SENT'
      )
        throw mailError('MAIL_PENDING_NOT_FOUND', 'NOT_FOUND');
      return row;
    }
    /** The message as recorded with the mail, stored as JSON. */
    const snapshotOf = (row: Record<string, unknown>): Partial<IncomingMail> =>
      ((typeof row.snapshot === 'string'
        ? JSON.parse(row.snapshot)
        : row.snapshot) ?? {}) as Partial<IncomingMail>;
    const attachmentsOf = (snapshot: Partial<IncomingMail>) =>
      (snapshot.message?.attachments ?? []).filter(
        (a) => a && typeof a.id === 'string',
      );
    /** A mail's whole text, shown in the browser as plain text that runs nothing. */
    const plainText = (c: Context, snapshot: Partial<IncomingMail>) => {
      c.header('Cache-Control', 'private, no-store');
      c.header('Content-Type', 'text/plain; charset=utf-8');
      c.header('X-Content-Type-Options', 'nosniff');
      c.header('Content-Security-Policy', "sandbox; default-src 'none'");
      return c.body(snapshot.message ? fullMailText(snapshot.message) : '');
    };
    const extensionOf = (name: string) =>
      /\.([A-Za-z0-9]{1,16})$/.exec(name)?.[1]?.toLowerCase() ?? '';
    /** Mail accounts already holding an address, read before a transaction since Mail reads on its own. */
    async function holdersOf(address: string, actorId: string) {
      return (
        await app.container
          .resolve(mailServiceToken)
          .listManagedAccounts({ actorId })
      ).filter((a) => a.address.toLowerCase() === address.toLowerCase());
    }
    /** The service account holding an address no support mailbox has taken yet, if there is one. */
    async function unsavedOwnerOf(
      connection: Connection,
      holders: readonly { id: string; userId: string }[],
    ) {
      for (const account of holders) {
        const taken = await connection
          .repository('supportMailboxes')
          .findOne({ filter: { accountId: account.id } });
        if (taken) continue;
        const user = await connection
          .repository('user')
          .findOne({ filter: { id: account.userId } });
        if (user?.kind === 'service' && !user.disabledAt && !user.deletedAt)
          return { id: str(user.id), name: str(user.name) };
      }
      return undefined;
    }
    for (const path of [
      '/supportMailboxes',
      '/supportMailboxes/*',
      '/pendingMail',
      '/pendingMail/*',
      '/tickets/:ticketId/mail',
      '/tickets/:ticketId/mail/*',
      '/tickets/:ticketId/merge',
    ])
      routes.use(path, auth, authz);
    const ticketAccess =
      (action: 'view' | 'handle'): MiddlewareHandler<SupportEnv> =>
      async (c, next) => {
        if (!(await ticketPolicy(c.get('authz'), action)))
          throw denied(
            'TICKET_MAIL_DENIED',
            'Access to ticket mail is not allowed.',
          );
        if (
          !(await reachesTicket(
            database,
            c.get('authz'),
            action,
            c.req.param('ticketId') ?? '',
          ))
        )
          throw ticketNotFound(c.req.param('ticketId') ?? '');
        return next();
      };
    routes.get(
      '/supportMailboxes',
      requireSettings(MAILBOX_SETTINGS, 'read'),
      describeRoute({
        'x-agent-read-opt-out':
          'Support records are not yet offered to the read-only commands of the built-in Agent.',
        tags,
        summary: 'List support mailboxes',
        operationId: 'listSupportMailboxes',
        responses: { '200': listResponse(MailboxView), ...apiErrorResponses },
      }),
      async (c) => {
        const rows = await root()
          .repository('supportMailboxes')
          .findMany({ limit: 100 });
        const demo = new Set(
          (
            await root()
              .query.selectFrom('supportDemoRecords')
              .select('recordId')
              .where('collection', '=', 'supportMailboxes')
              .execute()
          ).map((row) => str(row.recordId)),
        );
        const data = rows.map((row) => ({
          ...mailboxView(row),
          demo: demo.has(str(row.id)),
        }));
        return c.json({ data, meta: { total: data.length } });
      },
    );
    routes.get(
      '/supportMailboxes/defaults',
      permission(MAILBOX_SETTINGS, 'update'),
      describeRoute({
        'x-agent-read-opt-out':
          'Support records are not yet offered to the read-only commands of the built-in Agent.',
        tags,
        summary: 'List mailbox default services and tags',
        operationId: 'getSupportMailboxDefaults',
        responses: {
          '200': dataResponse(
            z.object({
              services: z.array(z.object({ id: Id, name: z.string() })),
              tags: z.array(
                z.object({ id: Id, name: z.string(), color: z.string() }),
              ),
              acks: AckTexts.meta({
                description:
                  'The acknowledgement NocoSupport ships, in each of the twelve languages, for a new mailbox.',
              }),
            }),
          ),
          ...apiErrorResponses,
        },
      }),
      async (c) => {
        // A tag with its colour, so the form draws it as tickets do.
        const [services, tags] = await Promise.all(
          [
            ['services', ['id', 'name']],
            ['tags', ['id', 'name', 'color']],
          ].map(([table, fields]) =>
            root()
              .repository(table as string)
              .findMany({
                filter: { enabled: true },
                select: (s) => s.fields(...(fields as string[])),
                limit: 1000,
              }),
          ),
        );
        return c.json({
          data: { services, tags, acks: completeAcks('mail', null) },
        });
      },
    );
    routes.get(
      '/supportMailboxes/serviceUsers',
      permission(MAILBOX_SETTINGS, 'connect'),
      describeRoute({
        'x-agent-read-opt-out':
          'Support records are not yet offered to the read-only commands of the built-in Agent.',
        tags,
        summary: 'List service identities for support mail',
        operationId: 'listSupportMailServiceUsers',
        responses: {
          '200': listResponse(z.object({ id: Id, name: z.string() })),
          ...apiErrorResponses,
        },
      }),
      apiValidator('query', z.object({ q: z.string().max(255).optional() })),
      async (c) => {
        const q = c.req.valid('query').q;
        const rows = await root()
          .repository('user')
          .findMany({
            filter: (f) =>
              f.and([
                f.string('kind').eq('service'),
                f.date('disabledAt').empty(),
                f.date('deletedAt').empty(),
                ...(q
                  ? [f.string('name').includes(q, { mode: 'insensitive' })]
                  : []),
              ]),
            select: (s) => s.fields('id', 'name'),
            limit: 50,
          });
        return c.json({ data: rows, meta: { total: rows.length } });
      },
    );
    routes.post(
      '/supportMailboxes/serviceUsers',
      permission(MAILBOX_SETTINGS, 'connect'),
      describeRoute({
        tags,
        summary: 'Create a dedicated service identity',
        operationId: 'createSupportMailServiceUser',
        responses: {
          '200': dataResponse(z.object({ id: Id, name: z.string() })),
          ...apiErrorResponses,
          '400': apiErrorResponse(400),
          '409': apiErrorResponse(409),
        },
      }),
      apiValidator('header', IdempotencyHeader),
      apiValidator(
        'json',
        z.object({
          name: z.string().trim().min(1).max(255),
          // The address about to connect: a service account already holding it is handed back instead.
          address: z.email().optional(),
        }),
      ),
      async (c) => {
        const { address, ...input } = c.req.valid('json');
        const holders = address ? await holdersOf(address, userIdOf(c)) : [];
        const result = await executeIdempotentMutation({
          connection: root(),
          key: c.req.valid('header')['idempotency-key'],
          principal: `${app.appName}:${userIdOf(c)}`,
          operation: 'supportMailboxes:createServiceUser',
          input: { ...input, address },
          authorize: () => undefined,
          authorizeReplay: async () => undefined,
          execute: async (connection) => {
            // A connection whose mailbox was never saved left its account behind; Mail will not connect the same
            // address under a second user, so the next try continues with the first.
            const left = await unsavedOwnerOf(connection, holders);
            if (left) return left;
            const user = await app.container
              .resolve(userAdministrationServiceToken)
              .withConnection(connection)
              .createServiceAccount(input);
            return { id: user.id, name: user.name };
          },
        });
        return c.json({ data: result.data });
      },
    );
    const accountOwner = z.object({ serviceUserId: Id });
    routes.get(
      '/supportMailboxes/accounts',
      permission(MAILBOX_SETTINGS, 'connect'),
      describeRoute({
        'x-agent-read-opt-out':
          'Support records are not yet offered to the read-only commands of the built-in Agent.',
        tags,
        summary: 'List accounts of a configured service identity',
        operationId: 'listSupportMailboxAccounts',
        responses: {
          '200': dataResponse(
            z.object({
              accounts: z.array(z.unknown()),
              identities: z.array(z.unknown()),
              providers: z.array(z.unknown()),
            }),
          ),
          ...apiErrorResponses,
        },
      }),
      // Without a service account yet, as when a new mailbox is about to connect, only the providers.
      apiValidator('query', z.object({ serviceUserId: Id.optional() })),
      async (c) => {
        const serviceUserId = c.req.valid('query').serviceUserId;
        const actorId = serviceUserId
          ? await service().serviceActor(serviceUserId)
          : undefined;
        const mail = app.container.resolve(mailServiceToken);
        const accounts = actorId ? await mail.listAccounts({ actorId }) : [];
        const identities = [];
        for (const account of accounts)
          identities.push(
            ...(await mail.listIdentities({ actorId: actorId! }, account.id)),
          );
        const servers = await app.container
          .resolve(supportMailServersToken)
          .refresh();
        const names = new Map(servers.map((s) => [s.key, s.name]));
        // A provider nobody configured is left out: IMAP/SMTP is set up by adding a server beside this list, and
        // telling an administrator about the rest asks for what only the configuration file can give.
        const providers = (await mail.listProviders())
          .filter((p) => p.configured !== false)
          .map((p) => ({ ...p, label: names.get(p.name) ?? p.label }));
        return c.json({ data: { accounts, identities, providers } });
      },
    );
    const dns = systemDns();
    routes.get(
      '/supportMailboxes/detect',
      permission(MAILBOX_SETTINGS, 'connect'),
      describeRoute({
        'x-agent-read-opt-out':
          'Support records are not yet offered to the read-only commands of the built-in Agent.',
        tags,
        summary: 'Find the mail servers of an email domain',
        operationId: 'detectSupportMailServer',
        description:
          'Takes the domain only, never the address. Looks at known consumer domains, then MX and SRV records.',
        responses: {
          '200': dataResponse(
            z.object({
              kind: z.enum(['server', 'oauth', 'unknown']),
              name: z.string().optional(),
              type: z.literal('microsoft').optional(),
              server: z.unknown().optional(),
            }),
          ),
          ...apiErrorResponses,
        },
      }),
      apiValidator(
        'query',
        z.object({ domain: z.string().trim().min(3).max(255) }),
      ),
      async (c) =>
        c.json({
          data: await detectMailServer(c.req.valid('query').domain, dns),
        }),
    );
    const Provider = z.object({
      type: z.enum(['gmail', 'microsoft', 'imap-smtp']),
      name: Id,
    });
    routes.post(
      '/supportMailboxes/connect',
      permission(MAILBOX_SETTINGS, 'connect'),
      describeRoute({
        tags,
        summary: 'Connect a service mailbox through Mail',
        operationId: 'connectSupportMailbox',
        responses: {
          '200': dataResponse(z.unknown()),
          ...apiErrorResponses,
          '400': apiErrorResponse(400),
          '409': apiErrorResponse(409),
        },
      }),
      apiValidator('header', IdempotencyHeader),
      apiValidator(
        'json',
        accountOwner
          .extend({
            // A configured provider, or an IMAP/SMTP server to set up (or reuse) on the way.
            provider: Provider.optional(),
            server: MailServerSchema.optional(),
            address: z.email(),
            displayName: z.string().max(255).optional(),
            username: z.string().max(255).optional(),
            password: z.string().min(1).max(4096),
          })
          .refine((v) => Boolean(v.provider) !== Boolean(v.server), {
            message: 'Give either a provider or a server.',
          }),
      ),
      async (c) => {
        const { serviceUserId, server, provider, ...credentials } =
          c.req.valid('json');
        const actorId = await service().serviceActor(serviceUserId);
        const servers = app.container.resolve(supportMailServersToken);
        if (server) await servers.validateTargets(server);
        const intent = await executeIdempotentMutation({
          connection: root(),
          key: c.req.valid('header')['idempotency-key'],
          principal: `${app.appName}:${userIdOf(c)}`,
          operation: 'supportMailboxes:connect',
          input: { serviceUserId, server, provider, ...credentials },
          authorize: () => undefined,
          authorizeReplay: async () => undefined,
          execute: async (connection) => ({
            initialSyncReceivedAfter: new Date().toISOString(),
            serverKey: server ? await servers.ensure(connection, server) : null,
          }),
        });
        if (server) await servers.refresh();
        const input = {
          ...credentials,
          provider: intent.data.serverKey
            ? { type: 'imap-smtp' as const, name: intent.data.serverKey }
            : provider!,
        };
        // Credentials are hashed with the input, never stored in the receipt. Mail owns account uniqueness/vault writes.
        const mail = app.container.resolve(mailServiceToken);
        const existing = (await mail.listAccounts({ actorId })).find(
          (account) =>
            account.provider.type === input.provider.type &&
            account.provider.name === input.provider.name &&
            account.address.toLowerCase() === input.address.toLowerCase(),
        );
        // Mail refuses an address another user holds with a bare error; say which.
        if (
          !existing &&
          (await holdersOf(input.address, actorId)).some(
            (a) => a.userId !== actorId,
          )
        )
          throw mailError('MAIL_ADDRESS_TAKEN');
        if (existing) return c.json({ data: existing });
        try {
          const account = await mail.connectAccount(
            { actorId },
            {
              ...input,
              initialSyncReceivedAfter: intent.data.initialSyncReceivedAfter,
            },
          );
          return c.json({ data: account });
        } catch (error) {
          if (isBlockedMailTarget(error))
            throw mailError(MAIL_TARGET_BLOCKED, 'INVALID_ARGUMENT');
          if (error instanceof Error) return handleMailApiError(error, c);
          throw error;
        }
      },
    );
    routes.post(
      '/supportMailboxes/authorize',
      permission(MAILBOX_SETTINGS, 'connect'),
      describeRoute({
        tags,
        summary: 'Authorize a service mailbox through Mail OAuth',
        operationId: 'authorizeSupportMailbox',
        responses: {
          '200': dataResponse(z.unknown()),
          ...apiErrorResponses,
          '400': apiErrorResponse(400),
        },
      }),
      apiValidator('header', IdempotencyHeader),
      apiValidator('json', accountOwner.extend({ provider: Provider })),
      async (c) => {
        const { serviceUserId, provider } = c.req.valid('json');
        const actorId = await service().serviceActor(serviceUserId);
        const intent = await executeIdempotentMutation({
          connection: root(),
          key: c.req.valid('header')['idempotency-key'],
          principal: `${app.appName}:${userIdOf(c)}`,
          operation: 'supportMailboxes:authorize',
          input: { serviceUserId, provider },
          authorize: () => undefined,
          authorizeReplay: async () => undefined,
          execute: async () => ({
            initialSyncReceivedAfter: new Date().toISOString(),
          }),
        });
        const origin =
          app.config.get<string>('app.publicOrigin') ??
          new URL(c.req.url).origin;
        const callback =
          app.config.get<string>('mail.oauthCallbackUrl') ??
          '/mail/oauth/callback';
        const redirectUri = /^https?:\/\//.test(callback)
          ? callback
          : new URL(
              `${app.publicBasePath}${callback.startsWith('/') ? callback : `/${callback}`}`,
              origin,
            ).href;
        // The callback completes only in the browser that started here, which presents this cookie.
        const browserBinding = createMailOAuthBrowserBinding();
        const mail = app.container.resolve(mailServiceToken);
        let started: Awaited<ReturnType<typeof mail.startAuthorization>>;
        try {
          started = await mail.startAuthorization(
            { actorId },
            {
              provider,
              redirectUri,
              initialSyncReceivedAfter: intent.data.initialSyncReceivedAfter,
              browserBinding,
            },
          );
        } catch (error) {
          // A provider that is not configured or turned off: said as connecting with a password says it.
          if (error instanceof Error) return handleMailApiError(error, c);
          throw error;
        }
        setMailOAuthBrowserBindingCookie(c, started.state, browserBinding, {
          callbackUrl: redirectUri,
          secure: isHttpsOrigin(origin),
        });
        return c.json({ data: started });
      },
    );
    for (const method of ['post', 'put'] as const) {
      const path =
        method === 'post' ? '/supportMailboxes' : '/supportMailboxes/:id';
      routes[method](
        path,
        permission(MAILBOX_SETTINGS, 'update'),
        describeRoute({
          tags,
          summary: 'Save a support mailbox',
          operationId:
            method === 'post' ? 'createSupportMailbox' : 'updateSupportMailbox',
          responses: {
            '200': dataResponse(MailboxView),
            ...apiErrorResponses,
            '400': apiErrorResponse(400),
            '404': apiErrorResponse(404),
            '409': apiErrorResponse(409),
          },
        }),
        apiValidator('param', z.object({ id: Id.optional() })),
        apiValidator('header', IdempotencyHeader),
        apiValidator('json', Mailbox),
        async (c) => {
          const input: MailboxInput = c.req.valid('json');
          const id = c.req.valid('param').id;
          // Preparation validates without mutating Mail. Receipt conflicts/replays must have no identity side effect.
          const values = await service().prepareMailbox(input, id);
          const result = await executeIdempotentMutation({
            connection: root(),
            key: c.req.valid('header')['idempotency-key'],
            principal: `${app.appName}:${userIdOf(c)}`,
            operation: `supportMailboxes:${id ?? 'create'}`,
            input,
            authorize: () => undefined,
            authorizeReplay: async () => undefined,
            execute: async (transaction) => {
              const repository = transaction.repository('supportMailboxes');
              const saved = id
                ? await repository.updateOne({ filter: { id }, values })
                : await repository.createOne({
                    values: {
                      ...values,
                      id: randomUUID(),
                      createdAt: new Date(),
                    },
                  });
              return saved.record;
            },
          }).catch(
            // Someone set the same account up as a mailbox at the same time.
            onDuplicate(() =>
              mailError('MAIL_ADDRESS_TAKEN', 'ALREADY_EXISTS'),
            ),
          );
          if (!result.replayed && result.data.enabled)
            await service().syncMailboxIdentity(str(result.data.id));
          return c.json({ data: mailboxView(result.data) });
        },
      );
    }
    routes.delete(
      '/supportMailboxes/:id',
      permission(MAILBOX_SETTINGS, 'update'),
      describeRoute({
        tags,
        summary:
          'Remove a support mailbox that has never received or sent mail',
        operationId: 'deleteSupportMailbox',
        description:
          "A mailbox that has taken in mail, carries a ticket's thread or sent a reply holds history and is only turned off (`MAILBOX_IN_USE`); one the web form answers from is refused too (`MAILBOX_WEB_FORM`). Its Mail account is disconnected with it.",
        responses: {
          '204': emptyResponse('The mailbox was removed.'),
          ...apiErrorResponses,
          '400': apiErrorResponse(400),
          '404': apiErrorResponse(404),
        },
      }),
      apiValidator('param', Params),
      async (c) => {
        const { id } = c.req.valid('param');
        const row = await root()
          .repository('supportMailboxes')
          .findOne({ filter: { id } });
        if (!row) throw mailError('MAILBOX_NOT_FOUND', 'NOT_FOUND');
        for (const table of [
          'supportMailMessages',
          'supportMailThreads',
          'supportMailDeliveries',
        ] as const) {
          const used = await root()
            .query.selectFrom(table)
            .select('id')
            .where('mailboxId', '=', id)
            .limit(1)
            .executeTakeFirst();
          if (used) throw mailError('MAILBOX_IN_USE');
        }
        if ((await readSetting(root(), 'webForm')).values.mailboxId === id)
          throw mailError('MAILBOX_WEB_FORM');
        await root().transaction(async (transaction) => {
          await transaction.query
            .deleteFrom('supportDemoRecords')
            .where('collection', '=', 'supportMailboxes')
            .where('recordId', '=', id)
            .execute();
          await transaction.query
            .deleteFrom('supportMailboxes')
            .where('id', '=', id)
            .execute();
        });
        // Mail's account goes with it, so it is no longer synchronized; connecting the address again makes a new one.
        await app.container
          .resolve(mailServiceToken)
          .removeAccount(
            { actorId: str(row.serviceUserId) },
            str(row.accountId),
          )
          .catch(() => undefined);
        return c.body(null, 204);
      },
    );
    // A mailbox's own log of taking in mail and sending it, from Mail, as its service user: what System settings › Mail
    // showed for it, on the mailbox's page since 2026-11-30, under the mailboxes' own grant rather than Mail's admin.
    const MailLogError = z
      .object({
        code: z.string(),
        category: z.string(),
        retryable: z.boolean(),
      })
      .nullable();
    const SyncRunLog = z
      .object({
        id: z.string(),
        mode: z.string(),
        phase: z.string(),
        status: z.string(),
        processedMessages: z.number().int(),
        error: MailLogError,
        createdAt: z.string(),
        completedAt: z.string().nullable(),
        canManage: z.boolean(),
      })
      .meta({ ref: 'SupportMailboxSyncRun' });
    const SubmissionLog = z
      .object({
        id: z.string(),
        status: z.string(),
        recipientCount: z.number().int(),
        scheduledAt: z.string().nullable(),
        error: MailLogError,
        createdAt: z.string(),
        updatedAt: z.string(),
        canRetry: z.boolean(),
      })
      .meta({ ref: 'SupportMailboxSubmission' });
    const errorOf = (error: unknown) => {
      const value = error as
        { code?: unknown; category?: unknown; retryable?: unknown } | undefined;
      return value?.code
        ? {
            code: str(value.code),
            category: str(value.category),
            retryable: Boolean(value.retryable),
          }
        : null;
    };
    routes.get(
      '/supportMailboxes/:id/syncRuns',
      requireSettings(MAILBOX_SETTINGS, 'read'),
      describeRoute({
        'x-agent-read-opt-out':
          'Support records are not yet offered to the read-only commands of the built-in Agent.',
        tags,
        summary: 'List a support mailbox’s latest synchronization runs',
        operationId: 'listSupportMailboxSyncRuns',
        description:
          'Its latest 50, newest first, read from Mail as the mailbox’s service user. `canManage` is whether the caller may retry or cancel one (`support.mailboxes` `update`).',
        responses: {
          '200': listResponse(SyncRunLog),
          ...apiErrorResponses,
          '404': apiErrorResponse(404),
        },
      }),
      apiValidator('param', Params),
      async (c) => {
        const { id } = c.req.valid('param');
        const manage = await c.get('authz').can({
          resource: { type: 'resource', id: MAILBOX_SETTINGS },
          action: 'update',
        });
        const rows = await service().mailboxLog(id, 'syncRuns');
        const data = rows.map((row) => ({
          id: str(row.id),
          mode: str(row.mode),
          phase: str(row.phase),
          status: str(row.status),
          processedMessages: Number(row.processedMessages ?? 0),
          error: errorOf(row.error),
          createdAt: str(row.createdAt),
          completedAt: row.completedAt ? str(row.completedAt) : null,
          canManage: manage,
        }));
        return c.json({ data, meta: { total: data.length } });
      },
    );
    routes.get(
      '/supportMailboxes/:id/submissions',
      requireSettings(MAILBOX_SETTINGS, 'read'),
      describeRoute({
        'x-agent-read-opt-out':
          'Support records are not yet offered to the read-only commands of the built-in Agent.',
        tags,
        summary: 'List a support mailbox’s latest sends',
        operationId: 'listSupportMailboxSubmissions',
        description:
          'Its latest 50, newest first, read from Mail as the mailbox’s service user, with how many recipients each had and never a subject, a body or the recipients themselves. `canRetry`: it failed in a way sending again may fix, and the caller may (`support.mailboxes` `update`).',
        responses: {
          '200': listResponse(SubmissionLog),
          ...apiErrorResponses,
          '404': apiErrorResponse(404),
        },
      }),
      apiValidator('param', Params),
      async (c) => {
        const { id } = c.req.valid('param');
        const manage = await c.get('authz').can({
          resource: { type: 'resource', id: MAILBOX_SETTINGS },
          action: 'update',
        });
        const rows = await service().mailboxLog(id, 'submissions');
        const data = rows.map((row) => ({
          id: str(row.id),
          status: str(row.status),
          recipientCount: Array.isArray(row.recipients)
            ? row.recipients.length
            : 0,
          scheduledAt: row.scheduledAt ? str(row.scheduledAt) : null,
          error: errorOf(row.error),
          createdAt: str(row.createdAt),
          updatedAt: str(row.updatedAt),
          canRetry: manage && Boolean(row.canRetry),
        }));
        return c.json({ data, meta: { total: data.length } });
      },
    );
    for (const action of ['retry', 'cancel'] as const)
      routes.post(
        `/supportMailboxes/:id/syncRuns/:runId/${action}`,
        permission(MAILBOX_SETTINGS, 'update'),
        describeRoute({
          tags,
          summary:
            action === 'retry'
              ? 'Retry a support mailbox’s failed synchronization run'
              : 'Cancel a support mailbox’s pending or running synchronization run',
          operationId:
            action === 'retry'
              ? 'retrySupportMailboxSyncRun'
              : 'cancelSupportMailboxSyncRun',
          description:
            'Refused as it stands (400) with Mail’s reason: `MAIL_SYNC_RUN_STATE_INVALID` for a run this does not apply to, `MAIL_ACCOUNT_INACTIVE`, `MAIL_ACCOUNT_REMOVING` or `MAIL_INITIAL_SYNC_REQUIRED`.',
          responses: {
            '204': emptyResponse('Done.'),
            ...apiErrorResponses,
            '400': apiErrorResponse(400),
            '404': apiErrorResponse(404),
          },
        }),
        apiValidator('param', z.object({ id: Id, runId: z.string().min(1) })),
        async (c) => {
          const { id, runId } = c.req.valid('param');
          await service().mailboxSyncRun(id, runId, action);
          return c.body(null, 204);
        },
      );
    routes.post(
      '/supportMailboxes/:id/submissions/:submissionId/retry',
      permission(MAILBOX_SETTINGS, 'update'),
      describeRoute({
        tags,
        summary: 'Send a support mailbox’s failed send again',
        operationId: 'retrySupportMailboxSubmission',
        description:
          'A ticket’s reply is sent again as its delivery on the ticket is, so the ticket says how it went (`MAIL_RETRY_NOT_ELIGIBLE` when it cannot be).',
        responses: {
          '204': emptyResponse('Sent again.'),
          ...apiErrorResponses,
          '400': apiErrorResponse(400),
          '404': apiErrorResponse(404),
        },
      }),
      apiValidator(
        'param',
        z.object({ id: Id, submissionId: z.string().min(1) }),
      ),
      async (c) => {
        const { id, submissionId } = c.req.valid('param');
        await service().retryMailboxSubmission(id, submissionId);
        return c.body(null, 204);
      },
    );
    routes.get(
      '/pendingMail',
      permission(PENDING_MAIL_SETTINGS, 'read'),
      describeRoute({
        'x-agent-read-opt-out':
          'Support records are not yet offered to the read-only commands of the built-in Agent.',
        tags,
        summary: 'List mail awaiting a decision',
        operationId: 'listPendingSupportMail',
        responses: {
          '200': listResponse(PendingSummary),
          ...apiErrorResponses,
        },
      }),
      apiValidator(
        'query',
        z.object({
          page: Page,
          pageSize: PageSize,
          countOnly: CountOnly,
          // What waits for a person, what was ignored, by a person or the automatic filter, or what became part of a
          // ticket.
          view: z.enum(['pending', 'ignored', 'processed']).default('pending'),
          // Only the mail one support mailbox received.
          mailboxId: Id.optional(),
          // Waiting mail: one reason it waits for. Ignored mail: `MAIL_FILTERED` for what the automatic filter set
          // aside, `MAIL_SENDER_IGNORED` for what its mailbox's ignored senders did, `manual` for what a person did.
          reason: z.string().trim().min(1).max(64).optional(),
          // Processed mail: `auto` for what went in on its own, `manual` for what a person made into a ticket.
          handled: z.enum(['auto', 'manual']).optional(),
          // Words of the subject, or of the sender's name or address.
          q: z.string().trim().max(200).optional(),
        }),
      ),
      async (c) => {
        const {
          page,
          pageSize,
          countOnly,
          view,
          mailboxId,
          reason,
          handled,
          q,
        } = c.req.valid('query');
        const repository = root().repository('supportMailMessages');
        // A support mailbox's own sent copies are listed nowhere: they did not come in.
        const notSent = (f: Parameters<Condition>[0]) =>
          f.or([
            f.string('reason').empty(),
            f.string('reason').ne('MAIL_SENT'),
          ]);
        const inView: Condition = (f) =>
          view === 'ignored'
            ? f.and([f.string('state').eq('ignored'), notSent(f)])
            : view === 'processed'
              ? f.and([f.string('state').eq('processed'), notSent(f)])
              : waitingMail(f);
        const filter: Condition = (f) =>
          f.and([
            inView(f),
            ...(mailboxId ? [f.string('mailboxId').eq(mailboxId)] : []),
            ...(q
              ? [
                  f
                    .text('searchText')
                    .includes(q.toLowerCase(), { mode: 'insensitive' }),
                ]
              : []),
            ...(reason && view === 'pending'
              ? [f.string('reason').eq(reason)]
              : []),
            ...(reason && view === 'ignored'
              ? [
                  reason === 'manual'
                    ? f.or([
                        f.string('reason').empty(),
                        f.and([
                          f.string('reason').ne('MAIL_FILTERED'),
                          f.string('reason').ne('MAIL_SENDER_IGNORED'),
                        ]),
                      ])
                    : f.string('reason').eq(reason),
                ]
              : []),
            ...(handled && view === 'processed'
              ? [
                  handled === 'manual'
                    ? f.string('processedById').notEmpty()
                    : f.string('processedById').empty(),
                ]
              : []),
          ]);
        const total = await repository.count({ filter });
        if (countOnly === 'true')
          return c.json({ data: [], meta: { page, pageSize, total } });
        const rows = await repository.findMany({
          filter,
          // Ignored mail by when it was ignored, the latest first; waiting mail by when it came.
          sort: (s) =>
            view === 'ignored'
              ? [
                  s.field('ignoredAt').desc(),
                  s.field('createdAt').desc(),
                  s.field('id').desc(),
                ]
              : [s.field('createdAt').desc(), s.field('id').desc()],
          limit: pageSize,
          offset: (page - 1) * pageSize,
        });
        // The ticket each processed mail went into, by its number and title.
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
          rows.flatMap((r) => [r.processedById, r.ignoredById]).filter(Boolean),
        );
        const mailboxIds = [
          ...new Set(rows.map((r) => str(r.mailboxId)).filter(Boolean)),
        ];
        const mailboxes = new Map(
          (mailboxIds.length
            ? await root()
                .query.selectFrom('supportMailboxes')
                .select(['id', 'address', 'displayName'])
                .where('id', 'in', mailboxIds)
                .execute()
            : []
          ).map((m) => [
            str(m.id),
            {
              id: str(m.id),
              address: str(m.address),
              displayName: str(m.displayName),
            },
          ]),
        );
        return c.json({
          data: rows.map((r) => {
            const item: unknown =
              typeof r.snapshot === 'string'
                ? JSON.parse(r.snapshot)
                : r.snapshot;
            const message = (
              item as {
                message: {
                  subject: string;
                  from?: unknown;
                  preview?: string;
                  text?: string;
                  receivedAt?: string;
                  hasAttachments: boolean;
                };
              }
            ).message;
            return {
              id: r.id,
              mailboxId: r.mailboxId,
              state: r.state,
              reason: r.reason ?? null,
              ticketId: r.ticketId ?? null,
              entryId: r.entryId ?? null,
              createdAt: r.createdAt,
              receivedAt: message.receivedAt ?? r.createdAt,
              ignoredAt: r.ignoredAt ?? null,
              ignoredBy: r.ignoredById
                ? (people.get(str(r.ignoredById)) ?? {
                    id: str(r.ignoredById),
                    name: '',
                  })
                : null,
              ticket: tickets.get(str(r.ticketId)) ?? null,
              mailbox: mailboxes.get(str(r.mailboxId)) ?? null,
              outcome:
                r.outcome === 'created' || r.outcome === 'added'
                  ? r.outcome
                  : null,
              processedAt: r.processedAt ?? null,
              processedBy: r.processedById
                ? (people.get(str(r.processedById)) ?? {
                    id: str(r.processedById),
                    name: '',
                  })
                : null,
              subject: message.subject,
              from: message.from ?? null,
              preview: (message.preview ?? message.text ?? '').slice(0, 500),
              hasAttachments: message.hasAttachments,
            };
          }),
          meta: { total, page, pageSize },
        });
      },
    );
    routes.get(
      '/pendingMail/mailboxes',
      permission(PENDING_MAIL_SETTINGS, 'read'),
      describeRoute({
        'x-agent-read-opt-out':
          'Support records are not yet offered to the read-only commands of the built-in Agent.',
        tags,
        summary: 'List the support mailboxes mail can be filtered by',
        operationId: 'listPendingSupportMailMailboxes',
        description:
          'Each support mailbox by its address, the name it sends under and whether it receives, for whoever reads pending mail. The sidebar shows Mail only while one receives or mail waits.',
        responses: {
          '200': dataResponse(
            z.array(
              z.object({
                id: Id,
                address: z.string(),
                displayName: z.string(),
                enabled: z.boolean(),
              }),
            ),
          ),
          ...apiErrorResponses,
        },
      }),
      async (c) => {
        const rows = await root()
          .query.selectFrom('supportMailboxes')
          .select(['id', 'address', 'displayName', 'enabled'])
          .orderBy('address')
          .execute();
        return c.json({
          data: rows.map((m) => ({
            id: str(m.id),
            address: str(m.address),
            displayName: str(m.displayName),
            enabled: Boolean(m.enabled),
          })),
        });
      },
    );
    routes.get(
      '/pendingMail/:id',
      permission(PENDING_MAIL_SETTINGS, 'read'),
      describeRoute({
        'x-agent-read-opt-out':
          'Support records are not yet offered to the read-only commands of the built-in Agent.',
        tags,
        summary: 'Read one pending mail',
        operationId: 'getPendingSupportMail',
        responses: {
          '200': dataResponse(
            PendingView.extend({
              files: z.array(PendingFile),
              // When the snapshot's text is only its beginning: the whole text's length, and where it is read.
              fullBody: z
                .object({ length: z.number(), url: z.string() })
                .nullable(),
              // A reply's text without the earlier mail it quotes, as its ticket would keep it; null when it is no
              // reply or no quote is told apart.
              replyText: z.string().nullable(),
              // The one active contact of an active company with the sender's address, for the claim form to start from.
              senderContact: z
                .object({
                  id: Id,
                  name: z.string(),
                  email: z.string().nullable(),
                  phone: z.string().nullable(),
                  jobTitle: z.string().nullable(),
                  company: z.object({
                    id: Id,
                    name: z.string(),
                    logo: z.unknown().nullable(),
                  }),
                })
                .nullable(),
              // Processed mail: how it went into its ticket, when, and who did it by hand (null on its own).
              outcome: z.enum(['created', 'added']).nullable(),
              processedAt: z.unknown(),
              processedBy: z.object({ id: Id, name: z.string() }).nullable(),
              // Ignored mail: when, and who did it by hand (null when a filter or the ignored senders did, or it was
              // ignored before this was kept).
              ignoredAt: z.unknown(),
              ignoredBy: z.object({ id: Id, name: z.string() }).nullable(),
              // The ticket it went into, or replies to but did not go into on its own: closed, or its sender not one
              // of its contacts.
              ticket: z
                .object({ id: Id, number: z.number(), title: z.string() })
                .nullable(),
              // Waiting mail whose thread names several tickets: those tickets, for a person to choose one, each with
              // how it is named: the mail answers one of its messages, has one in its thread's earlier mail, or its
              // subject carries the ticket's number.
              tickets: z.array(
                z.object({
                  id: Id,
                  number: z.number(),
                  title: z.string(),
                  via: z.array(z.enum(['reply', 'thread', 'subject'])),
                }),
              ),
            }),
          ),
          ...apiErrorResponses,
          '404': apiErrorResponse(404),
        },
      }),
      apiValidator('param', Params),
      async (c) => {
        const row = await pendingMail(c.req.valid('param').id, {
          processed: true,
        });
        const snapshot = snapshotOf(row);
        // A long body is sent cut short, as its ticket would show it; the page would stall rendering all of it.
        const body = snapshot.message
          ? shownMailBody(snapshot.message)
          : { text: '', fullLength: null };
        // A reply, by its headers or its subject: shown as its ticket would keep it, the quote a click away.
        const reply =
          snapshot.message &&
          (snapshot.message.inReplyTo ||
            /^\s*(?:re|回复|答复)\s*[:：]/iu.test(
              snapshot.message.subject ?? '',
            ))
            ? shownReplyBody(snapshot.message)
            : null;
        const base = app.publicBasePath.replace(/\/$/, '');
        const ticket = row.ticketId
          ? await root()
              .query.selectFrom('tickets')
              .select(['id', 'number', 'title'])
              .where('id', '=', str(row.ticketId))
              .executeTakeFirst()
          : undefined;
        // The sender as a contact, when exactly one active contact of an active company has that address: as claiming
        // would take them, so the form starts there.
        const sender = snapshot.message?.from?.address?.trim().toLowerCase();
        const matches = sender
          ? await root()
              .query.selectFrom('contacts')
              .innerJoin('companies', 'companies.id', 'contacts.companyId')
              .select([
                'contacts.id as id',
                'contacts.name as name',
                'contacts.email as email',
                'contacts.phone as phone',
                'contacts.jobTitle as jobTitle',
                'contacts.employed as employed',
                'companies.id as companyId',
                'companies.name as companyName',
                'companies.status as companyStatus',
                'companies.logoFileId as logoFileId',
              ])
              .where((eb) => eb(eb.fn.lower('contacts.email'), '=', sender))
              .limit(2)
              .execute()
          : [];
        const match =
          matches.length === 1 &&
          matches[0].employed &&
          matches[0].companyStatus === 'active'
            ? matches[0]
            : undefined;
        const logo = match
          ? (
              await companyLogos(root(), [
                { id: match.companyId, logoFileId: match.logoFileId },
              ])
            ).get(str(match.companyId))
          : undefined;
        const attachments = attachmentsOf(snapshot);
        const refused = refusedByPolicy(attachments, UPLOAD_POLICY);
        const files = attachments.map((a) => {
          const ext = extensionOf(a.fileName);
          return {
            id: a.id,
            filename: a.fileName,
            ext,
            // The type is the server's, from the extension, not what the sender said.
            mimeType: servedMimeType(ext),
            size: a.size,
            createdAt: row.createdAt,
            updatedAt: row.createdAt,
            contentUrl: `${base}/api/pendingMail/${encodeURIComponent(str(row.id))}/attachments/${encodeURIComponent(a.id)}`,
            // What the policy refuses is only ever downloaded.
            inline:
              servedMimeType(ext) !== 'application/octet-stream' &&
              !refused.has(a.id),
            refusal: refused.get(a.id) ?? null,
          };
        });
        return c.json({
          data: {
            ...Object.fromEntries(
              [
                'id',
                'mailboxId',
                'state',
                'reason',
                'ticketId',
                'entryId',
                'createdAt',
              ].map((k) => [k, row[k] ?? null]),
            ),
            snapshot:
              snapshot.message && body.fullLength !== null
                ? {
                    ...snapshot,
                    message: {
                      ...snapshot.message,
                      text: body.text,
                      html: undefined,
                    },
                  }
                : snapshot,
            ticket: ticket
              ? {
                  id: str(ticket.id),
                  number: Number(ticket.number),
                  title: str(ticket.title),
                }
              : null,
            tickets:
              row.state === 'pending' &&
              row.reason === 'MAIL_THREAD_CONFLICT' &&
              snapshot.message
                ? (
                    await service().threadTickets(
                      str(row.mailboxId),
                      snapshot.message,
                    )
                  ).map((candidate) => ({
                    id: str(candidate.id),
                    number: Number(candidate.number),
                    title: str(candidate.title),
                    via: candidate.via as ('reply' | 'thread' | 'subject')[],
                  }))
                : [],
            outcome:
              row.outcome === 'created' || row.outcome === 'added'
                ? row.outcome
                : null,
            processedAt: row.processedAt ?? null,
            processedBy: row.processedById
              ? ((await userNames(database, [row.processedById])).get(
                  str(row.processedById),
                ) ?? {
                  id: str(row.processedById),
                  name: '',
                })
              : null,
            ignoredAt: row.ignoredAt ?? null,
            ignoredBy: row.ignoredById
              ? ((await userNames(database, [row.ignoredById])).get(
                  str(row.ignoredById),
                ) ?? {
                  id: str(row.ignoredById),
                  name: '',
                })
              : null,
            senderContact: match
              ? {
                  id: str(match.id),
                  name: str(match.name),
                  email: match.email ? str(match.email) : null,
                  phone: match.phone ? str(match.phone) : null,
                  jobTitle: match.jobTitle ? str(match.jobTitle) : null,
                  company: {
                    id: str(match.companyId),
                    name: str(match.companyName),
                    logo: logo ?? null,
                  },
                }
              : null,
            replyText: reply?.quoteHidden ? reply.text : null,
            fullBody:
              body.fullLength === null
                ? null
                : {
                    length: body.fullLength,
                    url: `${base}/api/pendingMail/${encodeURIComponent(str(row.id))}/body`,
                  },
            files,
          },
        });
      },
    );
    routes.get(
      '/pendingMail/:id/body',
      permission(PENDING_MAIL_SETTINGS, 'read'),
      describeRoute({
        'x-agent-read-opt-out':
          'Support records are not yet offered to the read-only commands of the built-in Agent.',
        tags,
        summary: 'Read the whole text of one pending mail',
        operationId: 'getPendingSupportMailBody',
        description:
          'Plain text, shown in the browser as it is (`nosniff`, sandboxed): the whole of a body cut short elsewhere.',
        responses: {
          '200': { description: 'The text.' },
          ...apiErrorResponses,
          '404': apiErrorResponse(404),
        },
      }),
      apiValidator('param', Params),
      async (c) => {
        const row = await pendingMail(c.req.valid('param').id, {
          processed: true,
        });
        return plainText(c, snapshotOf(row));
      },
    );
    routes.get(
      '/tickets/:ticketId/mail/bodies/:entryId',
      ticketAccess('view'),
      describeRoute({
        'x-agent-read-opt-out':
          'Support records are not yet offered to the read-only commands of the built-in Agent.',
        tags,
        summary: 'Read the whole text of the mail behind one ticket message',
        operationId: 'getTicketMailBody',
        description:
          'Plain text, shown in the browser as it is (`nosniff`, sandboxed): the whole of a mail the ticket shows cut short.',
        responses: {
          '200': { description: 'The text.' },
          ...apiErrorResponses,
          '404': apiErrorResponse(404),
        },
      }),
      apiValidator('param', TicketParams.extend({ entryId: Id })),
      async (c) => {
        const { ticketId, entryId } = c.req.valid('param');
        const row = await root()
          .repository('supportMailMessages')
          .findOne({ filter: { ticketId, entryId } });
        if (!row) throw mailError('MAIL_PENDING_NOT_FOUND', 'NOT_FOUND');
        return plainText(c, snapshotOf(row));
      },
    );
    routes.get(
      '/pendingMail/:id/attachments/:attachmentId',
      permission(PENDING_MAIL_SETTINGS, 'read'),
      describeRoute({
        'x-agent-read-opt-out':
          'Support records are not yet offered to the read-only commands of the built-in Agent.',
        tags,
        summary: 'Read one attachment of a pending mail',
        operationId: 'getPendingSupportMailAttachment',
        description:
          'The bytes from Mail, served as an attachment (`nosniff`, sandboxed), as the files of a ticket are.',
        responses: {
          '200': { description: 'The attachment.' },
          ...apiErrorResponses,
          '404': apiErrorResponse(404),
        },
      }),
      apiValidator('param', z.object({ id: Id, attachmentId: Id })),
      async (c) => {
        const { id, attachmentId } = c.req.valid('param');
        const row = await pendingMail(id, { processed: true });
        // Only what this message carries: its snapshot names the attachments a reader may open.
        const attachment = attachmentsOf(snapshotOf(row)).find(
          (a) => a.id === attachmentId,
        );
        if (!attachment) throw mailError('MAIL_PENDING_NOT_FOUND', 'NOT_FOUND');
        const mailbox = await service().mailbox(str(row.mailboxId));
        const content = await app.container
          .resolve(mailServiceToken)
          .getAttachment(
            { actorId: str(mailbox.serviceUserId) },
            str(mailbox.accountId),
            str(row.messageId),
            attachment.id,
          );
        if (Number(content.size) > MOST_ATTACHMENT_BYTES) {
          await content.stream.cancel().catch(() => undefined);
          throw mailError('MAIL_ATTACHMENT_TOO_LARGE');
        }
        c.header('Cache-Control', 'private, no-store');
        c.header(
          'Content-Type',
          servedMimeType(extensionOf(attachment.fileName)),
        );
        c.header('X-Content-Type-Options', 'nosniff');
        c.header('Content-Security-Policy', "sandbox; default-src 'none'");
        c.header(
          'Content-Disposition',
          `attachment; filename*=UTF-8''${encodeURIComponent(attachment.fileName).replace(/['()*]/g, (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`)}`,
        );
        return c.body(
          content.stream.pipeThrough(cappedAt(MOST_ATTACHMENT_BYTES)),
        );
      },
    );
    routes.post(
      '/pendingMail/:id/retry',
      permission(PENDING_MAIL_SETTINGS, 'claim'),
      describeRoute({
        tags,
        summary: 'Retry processing one failed incoming message',
        operationId: 'retryIncomingSupportMail',
        responses: {
          // How it went: processed into a ticket, or still waiting and why.
          '200': dataResponse(
            z.object({
              id: Id,
              state: z.string(),
              reason: z.string().nullable(),
              outcome: z.enum(['created', 'added']).nullable(),
              ticket: z
                .object({ id: Id, number: z.number(), title: z.string() })
                .nullable(),
            }),
          ),
          ...apiErrorResponses,
          '400': apiErrorResponse(400),
          '404': apiErrorResponse(404),
          '409': apiErrorResponse(409),
        },
      }),
      apiValidator('param', Params),
      apiValidator('header', IdempotencyHeader),
      apiValidator('json', z.object({})),
      async (c) => {
        const { id } = c.req.valid('param');
        const receipt = await executeIdempotentMutation({
          connection: root(),
          key: c.req.valid('header')['idempotency-key'],
          principal: `${app.appName}:${userIdOf(c)}`,
          operation: `pendingMail:${id}:retry`,
          input: {},
          authorize: () => undefined,
          authorizeReplay: async () => undefined,
          execute: async () => ({ id }),
        });
        const row = await root()
          .repository('supportMailMessages')
          .findOne({ filter: { id } });
        if (!receipt.replayed || row?.state === 'retry')
          await service().retryIncoming(id);
        const after = await root()
          .repository('supportMailMessages')
          .findOne({ filter: { id } });
        const ticket =
          after?.state === 'processed' && after.ticketId
            ? await root()
                .query.selectFrom('tickets')
                .select(['id', 'number', 'title'])
                .where('id', '=', str(after.ticketId))
                .executeTakeFirst()
            : undefined;
        return c.json({
          data: {
            id,
            state: str(after?.state),
            reason: after?.reason ? str(after.reason) : null,
            outcome:
              after?.outcome === 'created' || after?.outcome === 'added'
                ? after.outcome
                : null,
            ticket: ticket
              ? {
                  id: str(ticket.id),
                  number: Number(ticket.number),
                  title: str(ticket.title),
                }
              : null,
          },
        });
      },
    );
    routes.post(
      '/pendingMail/:id/restore',
      permission(PENDING_MAIL_SETTINGS, 'ignore'),
      describeRoute({
        tags,
        summary: 'Process ignored mail again',
        operationId: 'restoreIgnoredSupportMail',
        description:
          'As if it had just arrived, the automatic filter left out: a ticket when its sender is a contact, pending mail otherwise. Requires `support.pendingMail` `ignore`.',
        responses: {
          '200': dataResponse(z.object({ id: Id })),
          ...apiErrorResponses,
          '400': apiErrorResponse(400),
          '404': apiErrorResponse(404),
          '409': apiErrorResponse(409),
        },
      }),
      apiValidator('param', Params),
      apiValidator('header', IdempotencyHeader),
      apiValidator('json', z.object({})),
      async (c) => {
        const { id } = c.req.valid('param');
        const receipt = await executeIdempotentMutation({
          connection: root(),
          key: c.req.valid('header')['idempotency-key'],
          principal: `${app.appName}:${userIdOf(c)}`,
          operation: `pendingMail:${id}:restore`,
          input: {},
          authorize: () => undefined,
          authorizeReplay: async () => undefined,
          execute: async () => ({ id }),
        });
        // A replay after it went through has nothing left to do; one that stopped before does it now.
        const row = await root()
          .repository('supportMailMessages')
          .findOne({ filter: { id } });
        if (!receipt.replayed || row?.state === 'ignored')
          await service().restoreIgnored(id);
        else if (row?.state === 'retry') await service().retryIncoming(id);
        return c.json({ data: { id } });
      },
    );
    for (const action of ['claim', 'ignore'] as const) {
      routes.post(
        `/pendingMail/:id/${action}`,
        permission(PENDING_MAIL_SETTINGS, action),
        describeRoute({
          tags,
          summary: `${action} pending mail`,
          operationId: `${action}SupportMail`,
          ...(action === 'ignore'
            ? {
                description:
                  "`ignoreSender` also has the mailbox ignore its sender from now on, by address or by domain, and sets aside that sender's other mail waiting as from an unknown sender; a contact's address is never added. `sender` says the rule and how many other mails it set aside.",
              }
            : {}),
          responses: {
            '200': dataResponse(
              z.object({
                id: Id,
                sender: z
                  .object({ rule: z.string(), ignored: z.number() })
                  .nullable()
                  .optional(),
              }),
            ),
            ...apiErrorResponses,
            '400': apiErrorResponse(400),
            '404': apiErrorResponse(404),
            '409': apiErrorResponse(409),
          },
        }),
        apiValidator('param', Params),
        apiValidator('header', IdempotencyHeader),
        apiValidator('json', action === 'claim' ? claimInput : ignoreInput),
        async (c) => {
          const { id } = c.req.valid('param');
          const input = c.req.valid('json');
          const ownerId =
            action === 'claim'
              ? (input as z.infer<typeof claimInput>).ownerId
              : null;
          if (ownerId) {
            if (
              ownerId !== userIdOf(c) &&
              !(await ticketPolicy(c.get('authz'), 'assign'))
            )
              throw fieldError(
                'ownerId',
                'OWNER_INVALID',
                'Without `assign`, only yourself can be the owner.',
              );
            if (!(await activeUsers(root(), [ownerId])).has(ownerId))
              throw fieldError(
                'ownerId',
                'OWNER_INVALID',
                'The owner does not exist or is disabled.',
              );
          }
          // Adding someone to a ticket is handling it: only for whoever may handle that ticket.
          if (
            action === 'claim' &&
            (input as z.infer<typeof claimInput>).thread === 'join'
          ) {
            const row = await pendingMail(id);
            // The ticket chosen among those a conflicting thread names, or the one it replies to.
            const ticketId =
              (input as z.infer<typeof claimInput>).ticketId ??
              str(row.ticketId);
            if (
              !ticketId ||
              !(await ticketPolicy(c.get('authz'), 'handle')) ||
              !(await reachesTicket(
                database,
                c.get('authz'),
                'handle',
                ticketId,
              ))
            )
              throw denied(
                'TICKET_MAIL_DENIED',
                'Adding mail to this ticket is not allowed.',
              );
          }
          const prepared =
            action === 'claim' ? await service().prepareClaim(id) : undefined;
          const result = await executeIdempotentMutation({
            connection: root(),
            key: c.req.valid('header')['idempotency-key'],
            principal: `${app.appName}:${userIdOf(c)}`,
            operation: `pendingMail:${id}:${action}`,
            input,
            authorize: () => undefined,
            authorizeReplay: async () => undefined,
            execute: async (connection) => {
              if (action === 'claim')
                return service().claim(
                  connection,
                  id,
                  input as z.infer<typeof claimInput>,
                  prepared!,
                  userIdOf(c),
                );
              const row = await connection
                .repository('supportMailMessages')
                .findOne({ filter: { id } });
              if (!row || !['pending', 'retry'].includes(str(row.state)))
                throw mailError('MAIL_PENDING_NOT_FOUND', 'NOT_FOUND');
              const ignored = await connection
                .repository('supportMailMessages')
                .updateMany({
                  filter: (f) =>
                    f.and([
                      f.string('id').eq(id),
                      f.or([
                        f.string('state').eq('pending'),
                        f.string('state').eq('retry'),
                      ]),
                    ]),
                  // Ignoring is a decision, not a reason: why it waited for a person stays with it, and who decided.
                  values: {
                    state: 'ignored',
                    ignoredAt: new Date(),
                    ignoredById: userIdOf(c),
                  },
                });
              if (!ignored.updatedCount)
                throw mailError('MAIL_PENDING_NOT_FOUND', 'NOT_FOUND');
              const by = (input as z.infer<typeof ignoreInput>).ignoreSender;
              return {
                id,
                sender: by
                  ? ((await service().ignoreSender(connection, row, by)) ??
                    null)
                  : null,
              };
            },
          });
          const row = await root()
            .repository('supportMailMessages')
            .findOne({ filter: { id } });
          // The acknowledgement goes out after the answer, as a reply's does: a provider can take seconds to accept it,
          // while the ticket is already made. What is not sent stays queued, and every mailbox poll sends it again.
          if (action === 'claim' && row?.ticketId)
            void service()
              .submitTicket(str(row.ticketId))
              .catch(() => undefined);
          return c.json({ data: result.data });
        },
      );
    }
    routes.get(
      '/tickets/:ticketId/mail',
      ticketAccess('view'),
      describeRoute({
        'x-agent-read-opt-out':
          'Support records are not yet offered to the read-only commands of the built-in Agent.',
        tags,
        summary: 'Read ticket mail associations and sending results',
        operationId: 'getTicketMail',
        responses: {
          '200': dataResponse(
            z.object({
              deliveries: z.array(DeliveryView),
              followers: z.array(z.object({ id: Id, contactId: Id })),
              mergedIntoId: Id.nullable(),
              // The ticket it was merged into by number, for the notice over its timeline to name.
              mergedIntoNumber: z.number().nullable().optional(),
              // The messages shown cut short: their mail's whole length, and where its whole text is read.
              cutBodies: z.array(
                z.object({ entryId: Id, length: z.number(), url: z.string() }),
              ),
              // The messages made from mail whose body could not be downloaded: what they hold is a preview at most.
              missingBodies: z.array(Id),
              // The attachments each message's mail had that the upload policy left out of the ticket, and why.
              refusedFiles: z.array(
                z.object({
                  entryId: Id,
                  files: z.array(
                    z.object({ name: z.string(), reason: z.string() }),
                  ),
                }),
              ),
              // The messages from replies shown without the earlier mail they quoted, and where the whole mail is read.
              quoteHidden: z.array(z.object({ entryId: Id, url: z.string() })),
              // Who each customer message that came by mail was from and copied to.
              envelopes: z.array(
                z.object({
                  entryId: Id,
                  from: MailAddressView.nullable(),
                  cc: z.array(MailAddressView),
                }),
              ),
            }),
          ),
          ...apiErrorResponses,
          '404': apiErrorResponse(404),
        },
      }),
      apiValidator('param', TicketParams),
      async (c) => {
        const { ticketId } = c.req.valid('param');
        const deliveries = await service().deliveryStatuses(ticketId);
        const sent = await sentRecipients(root(), deliveries);
        const followers = await root()
          .repository('supportMailFollowers')
          .findMany({
            filter: { ticketId },
            select: (s) => s.fields('id', 'contactId'),
          });
        const ticket = await root()
          .repository('tickets')
          .findOne({ filter: { id: ticketId } });
        const mergedInto = ticket?.mergedIntoId
          ? await root()
              .repository('tickets')
              .findOne({
                filter: { id: str(ticket.mergedIntoId) },
                select: (s) => s.fields('number'),
              })
          : null;
        const cut = await root()
          .repository('supportMailMessages')
          .findMany({
            filter: (f) =>
              f.and([
                f.string('ticketId').eq(ticketId),
                f.number('fullBodyLength').notEmpty(),
              ]),
            select: (s) => s.fields('entryId', 'fullBodyLength'),
          });
        const missing = await root()
          .repository('supportMailMessages')
          .findMany({
            filter: {
              ticketId,
              state: 'processed',
              reason: 'MAIL_CONTENT_INCOMPLETE',
            },
            select: (s) => s.fields('entryId'),
          });
        const enveloped = await root()
          .repository('supportMailMessages')
          .findMany({
            filter: (f) =>
              f.and([
                f.string('ticketId').eq(ticketId),
                f.string('entryId').notEmpty(),
              ]),
            select: (s) =>
              s.fields('entryId', 'envelope', 'refusedFiles', 'quoteHidden'),
          });
        return c.json({
          data: {
            deliveries: deliveries.map((d) => ({
              ...readDelivery(d),
              ...sent.get(str(d.id)),
              ...(d.entryId ? {} : { text: acknowledgementText(d) }),
            })),
            followers,
            mergedIntoId: ticket?.mergedIntoId ?? null,
            mergedIntoNumber:
              mergedInto?.number === undefined || mergedInto.number === null
                ? null
                : Number(mergedInto.number),
            cutBodies: cut
              .filter((r) => r.entryId)
              .map((r) => ({
                entryId: str(r.entryId),
                length: Number(r.fullBodyLength),
                url: `${app.publicBasePath.replace(/\/$/, '')}/api/tickets/${encodeURIComponent(ticketId)}/mail/bodies/${encodeURIComponent(str(r.entryId))}`,
              })),
            missingBodies: missing.map((r) => str(r.entryId)).filter(Boolean),
            quoteHidden: enveloped
              .filter((r) => Boolean(r.quoteHidden))
              .map((r) => ({
                entryId: str(r.entryId),
                url: `${app.publicBasePath.replace(/\/$/, '')}/api/tickets/${encodeURIComponent(ticketId)}/mail/bodies/${encodeURIComponent(str(r.entryId))}`,
              })),
            refusedFiles: enveloped.flatMap((r) => {
              const files = (
                typeof r.refusedFiles === 'string'
                  ? JSON.parse(r.refusedFiles)
                  : r.refusedFiles
              ) as { name?: unknown; reason?: unknown }[] | null;
              return Array.isArray(files) && files.length
                ? [
                    {
                      entryId: str(r.entryId),
                      files: files.map((f) => ({
                        name: str(f.name),
                        reason: str(f.reason),
                      })),
                    },
                  ]
                : [];
            }),
            envelopes: enveloped.flatMap((r) => {
              const envelope = readEnvelope(r.envelope);
              return envelope ? [{ entryId: str(r.entryId), ...envelope }] : [];
            }),
          },
        });
      },
    );
    routes.post(
      '/tickets/:ticketId/mail/:deliveryId/retry',
      permission(MAIL_OPERATIONS, 'retry'),
      ticketAccess('handle'),
      describeRoute({
        tags,
        summary: 'Retry an eligible Mail submission',
        operationId: 'retryTicketMail',
        responses: {
          '200': dataResponse(DeliveryView),
          ...apiErrorResponses,
          '400': apiErrorResponse(400),
          '404': apiErrorResponse(404),
          '409': apiErrorResponse(409),
        },
      }),
      apiValidator('param', DeliveryParams),
      apiValidator('header', IdempotencyHeader),
      apiValidator('json', z.object({})),
      async (c) => {
        const { ticketId, deliveryId } = c.req.valid('param');
        if (
          !(await root()
            .repository('supportMailDeliveries')
            .exists({ filter: { id: deliveryId, ticketId } }))
        )
          throw mailError('MAIL_DELIVERY_NOT_FOUND', 'NOT_FOUND');
        const receipt = await executeIdempotentMutation({
          connection: root(),
          key: c.req.valid('header')['idempotency-key'],
          principal: `${app.appName}:${userIdOf(c)}`,
          operation: `tickets:${ticketId}:mail:${deliveryId}:retry`,
          input: {},
          authorize: () => undefined,
          authorizeReplay: async () => undefined,
          execute: async () => ({ deliveryId }),
        });
        // Mail owns sending. A replay cannot start a second native retry after a later delivery failure.
        if (!receipt.replayed) await service().retry(deliveryId);
        else await service().submit(deliveryId); // Recovers only an unsubmitted compose with its stable Mail key.
        c.header('Idempotency-Replayed', String(receipt.replayed));
        return c.json({
          data: readDelivery(
            (await root()
              .repository('supportMailDeliveries')
              .findOne({ filter: { id: deliveryId } }))!,
          ),
        });
      },
    );
    routes.post(
      '/tickets/:ticketId/merge',
      permission(MAIL_OPERATIONS, 'merge'),
      ticketAccess('handle'),
      describeRoute({
        tags,
        summary: 'Merge a ticket into another of the same customer',
        operationId: 'mergeSupportTicket',
        responses: {
          '200': dataResponse(z.object({ sourceId: Id, targetId: Id })),
          ...apiErrorResponses,
          '400': apiErrorResponse(400),
          '404': apiErrorResponse(404),
          '409': apiErrorResponse(409),
        },
      }),
      apiValidator('param', TicketParams),
      apiValidator('header', IdempotencyHeader),
      apiValidator('json', z.object({ targetId: Id })),
      async (c) => {
        const { ticketId } = c.req.valid('param');
        const { targetId } = c.req.valid('json');
        if (
          !(await reachesTicket(database, c.get('authz'), 'handle', targetId))
        )
          throw denied(
            'TICKET_MERGE_DENIED',
            'Both tickets require handling permission.',
          );
        const result = await executeIdempotentMutation({
          connection: root(),
          key: c.req.valid('header')['idempotency-key'],
          principal: `${app.appName}:${userIdOf(c)}`,
          operation: `tickets:${ticketId}:merge`,
          input: { targetId },
          authorize: () => undefined,
          authorizeReplay: async () => undefined,
          execute: (connection) =>
            service().merge(connection, ticketId, targetId, userIdOf(c)),
        });
        return c.json({ data: result.data });
      },
    );
    const router = new Hono();
    router.route('/', routes);
    return router;
  });
