import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';

import type { AuthEnv } from '@nocobase/app-plugin-authentication';
import type { ServerFileRepositoryManager } from '@nocobase/app-plugin-file/server';
import {
  ApiError,
  apiErrorResponse,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  describeRoute,
  executeIdempotentMutation,
  getClientAddress,
  listResponse,
} from '@nocobase/app-server/router';
import {
  isUniqueConstraintViolation,
  type DatabaseConnection,
  type DatabaseManager,
} from '@nocobase/db';
import type { LifecycleRuntime } from '@nocobase/lifecycle';
import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import type { SupportApiConfig } from '../../config/support-api.js';
import { reopenUntil } from '../../lifecycles/tickets.js';
import {
  apiAccessKeyHashes,
  FailedKeyGuard,
  pendingUploads,
  take,
} from '../../support/api-limits.js';
import { pendingUploadsFull, rateLimited } from './api-limits.js';
import { recordCustomerMessage } from '../../support/customer-message.js';
import {
  CUSTOMER_STATUSES,
  customerStatus,
} from '../../support/customer-status.js';
import {
  attachFiles,
  deleteFiles,
  FILES_ACCESS_PATH,
  FILES_COLLECTION,
  isFileId,
  FILES_DISK,
  filesOf,
  filesRuntime,
  servedMimeType,
  uploadRefusal,
  type FileView,
  UPLOAD_POLICY,
} from '../../support/files.js';
import { readSetting } from '../../support/settings.js';
import { toDate } from '../../support/ticket-rows.js';
import {
  createTicket,
  customerContacts,
  reopenWithinDays,
  userNames,
} from '../../support/tickets.js';
import { TICKET_IMPACTS } from '../../support/values.js';
import { str, SUPPORT_DOMAIN } from './shared.js';
import { lifecycleApiError } from './ticket-access.js';
import { IdempotencyHeader } from './ticket-schemas.js';

// The API channel: a company's own system creating tickets, writing as the customer and reading the support replies, with
// an `x-api-key` from Settings → API access. The key is a service account's, and the company that account was given
// access for is all it reaches, and of that only the tickets that came in through the API and their customer-visible
// conversation. Like the portal, it answers each field by name, so nothing internal can leave by accident.
//
// Files travel both ways with the same key. One is uploaded first (`POST /integration/files`), as the service account's
// own unattached upload, and then named in `fileIds` by the ticket or message it goes with, exactly as a person's upload
// is; what the conversation holds is downloaded from `GET /integration/files/:fileId`, which answers only a file of a
// ticket the key reaches or of a customer-visible message on one, so an internal note's file never leaves.

type Row = Record<string, unknown>;

interface ApiCaller {
  client: Row;
  company: Row;
}

type IntegrationEnv = {
  Variables: AuthEnv['Variables'] & { apiCaller: ApiCaller };
};

const tags = ['Support API'];

const rateLimitResponse = {
  ...apiErrorResponse(429, 'Too many requests (`RATE_LIMITED`).'),
  headers: {
    'Retry-After': {
      description: 'Seconds until the next window for RATE_LIMITED.',
      schema: { type: 'integer' as const },
    },
  },
};

const rateField = {
  read: 'readsPerMinute',
  write: 'writesPerMinute',
  upload: 'uploadsPerMinute',
} as const;

const iso = (value: unknown): string => toDate(value)?.toISOString() ?? '';

const Id = z.string().min(1).max(64);
const Instant = z.iso.datetime();
const PageSize = z.coerce.number().int().min(1).max(100).default(20);
const PageToken = z.string().max(500).optional().meta({
  description: 'The `nextPageToken` of the previous page.',
});

/** How many refusals are kept per access: enough to see a pattern, not a log of everything. */
const REFUSALS_KEPT = 20;

/** The largest multipart body any policy may allow; the policy itself is checked on every upload. */
const UPLOAD_BODY_CAP = 101 * 1024 * 1024;

const ApiFile = z
  .strictObject({
    id: z.string(),
    filename: z.string(),
    mimeType: z.string(),
    size: z.number().int(),
    url: z.string().meta({
      description:
        'Where its bytes are read, with the application’s base path: `GET` it with the same `x-api-key`.',
    }),
  })
  .meta({ ref: 'SupportApiFile' });

const FileIds = z.array(Id).max(100).optional().meta({
  description:
    'Ids of this key’s own uploads (`POST /api/integration/files`) to send with it. Each can be sent once, within 24 hours of its upload.',
});

const ApiTicket = z
  .strictObject({
    id: z.string(),
    number: z.number().int(),
    externalId: z.string().nullable().meta({
      description: 'Your own reference to the ticket.',
    }),
    title: z.string(),
    description: z.string().nullable(),
    attachments: z.array(ApiFile).meta({
      description: 'The files the ticket was created with.',
    }),
    status: z.enum(CUSTOMER_STATUSES).meta({
      description:
        'What the customer is told: `inProgress`, `waitingForYou`, `resolved` or `closed`.',
    }),
    contact: z.object({
      id: z.string(),
      name: z.string(),
      email: z.string().nullable(),
    }),
    canReply: z.boolean().meta({
      description:
        'False once the ticket is finished and past the reopen period, or merged.',
    }),
    reopensOnReply: z.boolean().meta({
      description: 'Whether a message now reopens the finished ticket.',
    }),
    mergedIntoId: z.string().nullable().meta({
      description:
        'The ticket this one was merged into; only tickets that came in through the API can be read.',
    }),
    createdAt: Instant,
    updatedAt: Instant.meta({
      description: 'Moves with every change to the ticket, internal work too.',
    }),
    lastActivityAt: Instant.meta({
      description: 'The latest message by either side, or the submission.',
    }),
  })
  .meta({ ref: 'SupportApiTicket' });

const ApiMessage = z
  .strictObject({
    id: z.string().meta({
      description: 'Ids sort in the order messages were written.',
    }),
    at: Instant,
    kind: z.enum(['customer', 'support']),
    author: z.object({ name: z.string() }),
    byAgent: z.boolean().meta({
      description:
        'A reply an agent sent itself, which its content also says; `author.name` is empty.',
    }),
    content: z.string(),
    attachments: z.array(ApiFile).meta({
      description: 'The files sent with the message.',
    }),
  })
  .meta({ ref: 'SupportApiMessage' });

const CursorMeta = z.object({
  nextPageToken: z.string().optional(),
});

const ListQuery = z.object({
  updatedAfter: Instant.optional().meta({
    description:
      'Only tickets changed after this time, the way to poll for changes.',
  }),
  externalId: z.string().min(1).max(255).optional(),
  pageSize: PageSize,
  pageToken: PageToken,
});
const TicketParams = z.object({ ticketId: Id });
const MessagesQuery = z.object({
  afterId: z.string().min(1).max(64).optional().meta({
    description:
      'Only messages after this one, the way to poll for new replies.',
  }),
  pageSize: PageSize,
  pageToken: PageToken,
});
const CreateTicketInput = z
  .strictObject({
    title: z.string().trim().min(1).max(255),
    description: z.string().trim().min(1).max(30000),
    contactId: Id.optional(),
    contactEmail: z.email().max(320).optional().meta({
      description:
        'Who the ticket is for, in place of `contactId`: a contact of the company with this address.',
    }),
    contactName: z.string().trim().min(1).max(100).optional().meta({
      description:
        'With `contactEmail` only: when the company has no contact with that address yet, one is created with this name. Left out, an unknown address is refused.',
    }),
    externalId: z.string().trim().min(1).max(255).optional().meta({
      description:
        'Your own reference to the ticket, unique within the company. A second ticket with it is refused with `EXTERNAL_ID_TAKEN`, whose metadata names the existing ticket.',
    }),
    impact: z.enum(TICKET_IMPACTS).optional().meta({
      description:
        'How far the problem reaches; leave it out when unsure. Sets the priority, as in the portal.',
    }),
    fileIds: FileIds,
  })
  .refine((input) => Boolean(input.contactId) !== Boolean(input.contactEmail), {
    path: ['contactId'],
    message: 'Give exactly one of contactId and contactEmail.',
  })
  .refine((input) => !input.contactName || Boolean(input.contactEmail), {
    path: ['contactName'],
    message: 'A name goes with contactEmail, not with contactId.',
  });
const CreateMessageInput = z.strictObject({
  content: z.string().trim().max(30000).default('').meta({
    description: 'May be empty when files are sent.',
  }),
  fileIds: FileIds,
});
const FileParams = z.object({ fileId: Id });

const denied = () =>
  new ApiError({
    status: 'PERMISSION_DENIED',
    reason: 'API_ACCESS_DENIED',
    domain: SUPPORT_DOMAIN,
    message: 'This key has no API access to a company that is active.',
  });
const ticketNotFound = () =>
  new ApiError({
    status: 'NOT_FOUND',
    reason: 'TICKET_NOT_FOUND',
    domain: SUPPORT_DOMAIN,
    message: 'The ticket does not exist.',
  });
const fileNotFound = () =>
  new ApiError({
    status: 'NOT_FOUND',
    reason: 'FILE_NOT_FOUND',
    domain: SUPPORT_DOMAIN,
    message: 'The file does not exist.',
  });
/** An upload that is refused as it is: too large answers 413, the rest 400. */
const uploadError = (reason: string, message: string) =>
  new ApiError({
    status: 'INVALID_ARGUMENT',
    reason,
    domain: SUPPORT_DOMAIN,
    message,
    ...(reason === 'FILE_TOO_LARGE' ? { httpStatus: 413 } : {}),
    fieldViolations: [{ field: 'file', reason, description: message }],
    metadata: { retryable: false },
  });
const stateChanged = (message: string) =>
  new ApiError({
    status: 'ABORTED',
    reason: 'STATE_CHANGED',
    domain: SUPPORT_DOMAIN,
    message,
  });
const invalidToken = () =>
  new ApiError({
    status: 'INVALID_ARGUMENT',
    reason: 'INVALID_INPUT',
    domain: SUPPORT_DOMAIN,
    message: 'The page token is not one this list gave.',
    fieldViolations: [{ field: 'pageToken', description: 'Unknown token.' }],
  });
const contactRefused = (reason: string, message: string, field: string) =>
  new ApiError({
    status: 'INVALID_ARGUMENT',
    reason,
    domain: SUPPORT_DOMAIN,
    message,
    fieldViolations: [{ field, reason, description: message }],
  });
const externalIdTaken = (ticketId: string) =>
  new ApiError({
    status: 'ALREADY_EXISTS',
    reason: 'EXTERNAL_ID_TAKEN',
    domain: SUPPORT_DOMAIN,
    message: 'A ticket of this company already has this externalId.',
    metadata: { ticketId },
  });

function encodeToken(value: readonly string[]): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function decodeToken(token: string, length: number): string[] {
  try {
    const parsed: unknown = JSON.parse(
      Buffer.from(token, 'base64url').toString('utf8'),
    );
    if (
      Array.isArray(parsed) &&
      parsed.length === length &&
      parsed.every((part) => typeof part === 'string')
    )
      return parsed;
  } catch {
    // Falls through to the refusal.
  }
  throw invalidToken();
}

export interface IntegrationRouteDeps {
  database: DatabaseManager;
  runtime: () => LifecycleRuntime;
  appName: string;
  authenticate: MiddlewareHandler;
  limits: () => SupportApiConfig;
  /** The File Repository uploads are stored through. */
  files: () => ServerFileRepositoryManager;
}

export function integrationRoutes(
  deps: IntegrationRouteDeps,
): Hono<IntegrationEnv> {
  const { database, limits } = deps;
  const root = (): DatabaseConnection => database.connection();
  const routes = new Hono<IntegrationEnv>();
  const failedKeys = new FailedKeyGuard(() => apiAccessKeyHashes(root()));

  /**
   * Failed keys are limited by address: the connection's, or the one a proxy named in `security.trustedProxies`
   * forwarded, never what a caller claims. Once an address is over its
   * quota, this process refuses it before authentication for the rest of the window, except with a key an
   * API access holds, so a valid key behind a shared proxy, first used or not, still reaches Better Auth.
   * A key issued in another process may be unknown here for up to a second, so such a refusal asks the
   * caller to retry after that second rather than at the window's end. A request from an address under its
   * quota costs nothing more than the lookup in memory.
   */
  const authenticate: MiddlewareHandler<IntegrationEnv> = async (c, next) => {
    const address = getClientAddress(c) ?? 'unknown';
    const blockedFor = failedKeys.blockedFor(address, Date.now());
    if (blockedFor !== null) {
      const key = c.req.header('x-api-key');
      if (!key) return rateLimited(c, 'auth', blockedFor);
      if (!(await failedKeys.isKnownKey(key, Date.now())))
        return rateLimited(
          c,
          'auth',
          Math.min(blockedFor, Math.ceil(failedKeys.refreshMs / 1000)),
        );
    }
    const response = await deps.authenticate(c, next);
    if (!response) return;
    // Better Auth answers malformed keys with 403 and unknown keys with 401.
    if (response.status === 403 && c.req.header('x-api-key')) {
      const body = (await response.clone().json()) as {
        error?: { reason?: string };
      };
      if (body.error?.reason !== 'INVALID_API_KEY') return response;
    } else if (response.status !== 401) {
      return response;
    }
    // One clock for the count and the hold, so a request crossing the minute cannot hold the next window.
    const now = Date.now();
    // A request authenticated alongside the one that got the address held needs no count of its own.
    const heldFor = failedKeys.blockedFor(address, now);
    if (heldFor !== null) return rateLimited(c, 'auth', heldFor);
    const decision = await take(
      root(),
      `ip:${address}`,
      'auth',
      limits().failedKeysPerMinute,
      now,
    );
    if (decision.allowed) return response;
    failedKeys.block(address, now);
    return rateLimited(c, 'auth', decision.retryAfter);
  };

  const serviceUserOf = (c: Context<IntegrationEnv>): string => {
    const auth = c.get('auth');
    if (!auth) throw new Error('The route runs without a session.');
    return auth.user.id;
  };

  /** What a request was trying to do, for the refusal log: the four things the API does. */
  const operationOf = (c: Context<IntegrationEnv>) => {
    if (c.req.method !== 'POST') return 'read';
    if (c.req.path.endsWith('/files')) return 'uploadFile';
    return c.req.path.endsWith('/messages') ? 'createMessage' : 'createTicket';
  };

  /**
   * Keeps a refusal of an access's request: the reason and the field, never what was sent. The newest
   * `REFUSALS_KEPT` are kept per access. Failing to keep one never changes what the caller is answered.
   */
  const noteRefusal = async (
    c: Context<IntegrationEnv>,
    clientId: string,
    status: number,
    reason: string,
    field: string | null,
  ): Promise<void> => {
    try {
      await root()
        .query.insertInto('supportApiRefusals')
        .values({
          id: randomUUID(),
          clientId,
          at: new Date(),
          operation: operationOf(c),
          status,
          reason: reason.slice(0, 64),
          field: field ? field.slice(0, 64) : null,
        })
        .execute();
      const kept = await root()
        .query.selectFrom('supportApiRefusals')
        .select('id')
        .where('clientId', '=', clientId)
        .orderBy('at', 'desc')
        .orderBy('id', 'desc')
        .limit(REFUSALS_KEPT)
        .execute();
      if (kept.length === REFUSALS_KEPT)
        await root()
          .query.deleteFrom('supportApiRefusals')
          .where('clientId', '=', clientId)
          .where(
            'id',
            'not in',
            kept.map((row) => str(row.id)),
          )
          .execute();
    } catch {
      // The log is a courtesy to the administrators; the request's own answer stands.
    }
  };

  /** The caller must be the service account of API access that stands, for a company that is active. */
  const clientsOnly: MiddlewareHandler<IntegrationEnv> = async (c, next) => {
    const client = await root()
      .query.selectFrom('supportApiClients')
      .selectAll()
      .where('serviceUserId', '=', serviceUserOf(c))
      .where('revokedAt', 'is', null)
      .executeTakeFirst();
    if (!client) throw denied();
    const operation = operationOf(c);
    const kind =
      operation === 'read'
        ? 'read'
        : operation === 'uploadFile'
          ? 'upload'
          : 'write';
    const clientId = str(client.id);
    const decision = await take(
      root(),
      clientId,
      kind,
      limits()[rateField[kind]],
    );
    if (!decision.allowed) {
      if (decision.firstRefusal)
        await noteRefusal(c, clientId, 429, 'RATE_LIMITED', null);
      return rateLimited(c, kind, decision.retryAfter);
    }
    const company = await root()
      .query.selectFrom('companies')
      .selectAll()
      .where('id', '=', str(client.companyId))
      .executeTakeFirst();
    if (company?.status !== 'active') {
      await noteRefusal(c, clientId, 403, 'API_ACCESS_DENIED', null);
      throw denied();
    }
    c.set('apiCaller', { client, company });
    await next();
    // What the route answered, once it has: a refusal is kept for the people who manage this access.
    const { status } = c.res;
    if (status < 400 || status >= 500) return;
    // Asking for what is not there is how a caller looks: not a failure worth showing.
    if (status === 404 && c.req.method === 'GET') return;
    let reason = '';
    let field: string | null = null;
    try {
      const body = (await c.res.clone().json()) as {
        error?: {
          reason?: unknown;
          fieldViolations?: readonly { field?: unknown }[];
        };
      };
      reason = str(body.error?.reason);
      field = str(body.error?.fieldViolations?.[0]?.field) || null;
    } catch {
      // Not the usual error body: the status alone is kept.
    }
    await noteRefusal(c, clientId, status, reason || 'UNKNOWN', field);
  };

  const companyTickets = (caller: ApiCaller) =>
    root()
      .query.selectFrom('tickets')
      .selectAll()
      .where('companyId', '=', str(caller.company.id))
      .where('source', '=', 'api');

  /** The ticket the URL names, when it is the caller's; 404 otherwise, whoever else's it may be. */
  const readTicket = async (c: Context<IntegrationEnv>, ticketId: string) => {
    const row = await companyTickets(c.get('apiCaller'))
      .where('id', '=', ticketId)
      .executeTakeFirst();
    if (!row) throw ticketNotFound();
    return row;
  };

  /** A file as the API answers it: what it is and where the same key reads it. */
  const apiFile = (
    file: Pick<FileView, 'id' | 'filename' | 'mimeType' | 'size'>,
  ) => ({
    id: file.id,
    filename: file.filename,
    mimeType: file.mimeType,
    size: file.size,
    url: `${(filesRuntime.current?.basePath ?? '').replace(/\/$/u, '')}/api/integration/files/${file.id}`,
  });

  const views = async (rows: readonly Row[]) => {
    if (!rows.length) return [];
    const [substatuses, contacts, files] = await Promise.all([
      root()
        .query.selectFrom('ticketSubstatuses')
        .select(['id', 'key'])
        .where('id', 'in', [
          ...new Set(rows.map((row) => str(row.substatusId))),
        ])
        .execute(),
      root()
        .query.selectFrom('contacts')
        .select(['id', 'name', 'email'])
        .where('id', 'in', [...new Set(rows.map((row) => str(row.contactId)))])
        .execute(),
      filesOf(
        root(),
        'ticket',
        rows.map((row) => str(row.id)),
      ),
    ]);
    const keys = new Map(substatuses.map((row) => [str(row.id), str(row.key)]));
    const people = new Map(contacts.map((row) => [str(row.id), row]));
    const now = new Date();
    return Promise.all(
      rows.map(async (row) => {
        const contact = people.get(str(row.contactId));
        const until =
          row.status === 'done'
            ? reopenUntil(
                row.completedAt,
                await reopenWithinDays(deps.runtime(), row),
              )
            : null;
        const merged = Boolean(row.mergedIntoId);
        const reopens = !merged && until !== null && now <= until;
        return {
          id: str(row.id),
          number: Number(row.number),
          externalId: row.externalId ? str(row.externalId) : null,
          title: str(row.title),
          description:
            row.description === null || row.description === undefined
              ? null
              : str(row.description),
          attachments: (files.get(str(row.id)) ?? []).map(apiFile),
          status: customerStatus(row.status, keys.get(str(row.substatusId))),
          contact: {
            id: str(row.contactId),
            name: str(contact?.name),
            email: contact?.email ? str(contact.email) : null,
          },
          canReply: reopens || (!merged && row.status !== 'done'),
          reopensOnReply: reopens,
          mergedIntoId: merged ? str(row.mergedIntoId) : null,
          createdAt: iso(row.createdAt),
          updatedAt: iso(row.updatedAt),
          lastActivityAt: iso(row.customerActivityAt ?? row.createdAt),
        };
      }),
    );
  };
  const view = async (row: Row) => (await views([row]))[0];

  const visibleEntries = (ticketId: string) =>
    root()
      .query.selectFrom('ticketEntries')
      .selectAll()
      .where('ticketId', '=', ticketId)
      .where('customerVisible', '=', true)
      .where('type', 'in', ['customerMessage', 'reply']);

  const messageViews = async (ticket: Row, rows: readonly Row[]) => {
    const [staff, customers, contact, files] = await Promise.all([
      userNames(
        root(),
        rows.filter((row) => row.type === 'reply').map((row) => row.actorId),
      ),
      customerContacts(
        root(),
        rows
          .filter((row) => row.actorType === 'customer')
          .map((row) => row.actorId),
      ),
      root()
        .query.selectFrom('contacts')
        .select('name')
        .where('id', '=', str(ticket.contactId))
        .executeTakeFirst(),
      filesOf(
        root(),
        'ticketEntry',
        rows.map((row) => str(row.id)),
      ),
    ]);
    return rows.map((row) => {
      const support = row.type === 'reply';
      return {
        id: str(row.id),
        at: iso(row.at),
        kind: support ? ('support' as const) : ('customer' as const),
        author: {
          name: support
            ? (staff.get(str(row.actorId))?.name ?? '')
            : (customers.get(str(row.actorId))?.name ?? str(contact?.name)),
        },
        byAgent: support && row.actorType === 'agent',
        content: str(row.content),
        attachments: (files.get(str(row.id)) ?? []).map(apiFile),
      };
    });
  };

  /**
   * The contact a new ticket is for, who must work at the caller's company. An address the company has no contact
   * for yet makes one when a name came with it: the key speaks for this company alone, so the person can only land
   * there, with no portal access and under the company's owner, as one made from an email is.
   */
  const contactOf = async (
    connection: DatabaseConnection,
    company: Row,
    input: { contactId?: string; contactEmail?: string; contactName?: string },
  ): Promise<Row> => {
    const companyId = str(company.id);
    const field = input.contactId ? 'contactId' : 'contactEmail';
    const email = input.contactEmail?.toLowerCase();
    let query = connection.query
      .selectFrom('contacts')
      .selectAll()
      .where('companyId', '=', companyId);
    query = input.contactId
      ? query.where('id', '=', input.contactId)
      : query.where((eb) => eb(eb.fn.lower('email'), '=', email!));
    const known = await query.limit(3).execute();
    const rows = known.filter((row) => Boolean(row.employed));
    if (rows.length > 1)
      throw contactRefused(
        'CONTACT_AMBIGUOUS',
        'Several contacts of the company have this address; use contactId.',
        field,
      );
    if (rows.length) return rows[0];
    // Someone who left is not written for, and not made a second time: a person at support decides which it is.
    if (known.length)
      throw contactRefused(
        'CONTACT_NOT_EMPLOYED',
        'The contact has left the company.',
        field,
      );
    if (!email || !input.contactName)
      throw contactRefused(
        'CONTACT_NOT_FOUND',
        email
          ? 'The company has no contact with this address; send contactName to create one.'
          : 'The company has no such contact.',
        field,
      );
    const now = new Date();
    const { record } = await connection.repository('contacts').createOne({
      values: {
        id: randomUUID(),
        name: input.contactName,
        companyId,
        email,
        phone: null,
        jobTitle: null,
        employed: true,
        primary: false,
        portalAccess: false,
        ownerId: str(company.ownerId),
        createdById: str(company.ownerId),
        createdAt: now,
        updatedAt: now,
      },
    });
    return record;
  };

  routes.get(
    '/integration/tickets',
    authenticate,
    clientsOnly,
    describeRoute({
      'x-agent-read-opt-out':
        'Channel and integration settings: administration only, closed to agent credentials.',
      tags,
      summary: 'List the company’s API tickets',
      operationId: 'listApiTickets',
      description:
        'Tickets of the key’s company that came in through the API, least recently changed first, so `updatedAfter` with the last `updatedAt` you saw polls for changes.',
      responses: {
        '200': listResponse(ApiTicket, CursorMeta),
        ...apiErrorResponses,
        '429': rateLimitResponse,
      },
    }),
    apiValidator('query', ListQuery),
    async (c) => {
      const { updatedAfter, externalId, pageSize, pageToken } =
        c.req.valid('query');
      let query = companyTickets(c.get('apiCaller'));
      if (updatedAfter)
        query = query.where('updatedAt', '>', new Date(updatedAfter));
      if (externalId) query = query.where('externalId', '=', externalId);
      if (pageToken) {
        const [at, id] = decodeToken(pageToken, 2);
        const after = new Date(at);
        if (Number.isNaN(after.getTime())) throw invalidToken();
        query = query.where((eb) =>
          eb.or([
            eb('updatedAt', '>', after),
            eb.and([eb('updatedAt', '=', after), eb('id', '>', id)]),
          ]),
        );
      }
      const rows = await query
        .orderBy('updatedAt', 'asc')
        .orderBy('id', 'asc')
        .limit(pageSize + 1)
        .execute();
      const page = rows.slice(0, pageSize);
      const last = page[page.length - 1];
      return c.json({
        data: await views(page),
        meta:
          rows.length > pageSize
            ? {
                nextPageToken: encodeToken([iso(last.updatedAt), str(last.id)]),
              }
            : {},
      });
    },
  );

  routes.post(
    '/integration/tickets',
    authenticate,
    clientsOnly,
    describeRoute({
      tags,
      summary: 'Create a ticket',
      operationId: 'createApiTicket',
      description:
        'A ticket for a contact of the key’s company; with `contactEmail` and `contactName`, someone the company has no contact for yet is added to it. Send an `Idempotency-Key`: repeating a request with the same key answers the first result. Service and SLA are chosen as for any new ticket.',
      responses: {
        '201': dataResponse(ApiTicket, 'The new ticket.'),
        ...apiErrorResponses,
        '429': rateLimitResponse,
        '400': apiErrorResponse(
          400,
          'The input is invalid, or the contact is unknown with no name to create one by, has left, or is ambiguous (`CONTACT_NOT_FOUND`, `CONTACT_NOT_EMPLOYED`, `CONTACT_AMBIGUOUS`).',
        ),
        '409': apiErrorResponse(
          409,
          'The company already has a ticket with this `externalId` (`EXTERNAL_ID_TAKEN`; `metadata.ticketId` names it), or the operation key was used for another request (`OPERATION_CONFLICT`).',
        ),
      },
    }),
    apiValidator('header', IdempotencyHeader),
    apiValidator('json', CreateTicketInput),
    async (c) => {
      const input = c.req.valid('json');
      const caller = c.get('apiCaller');
      const companyId = str(caller.company.id);
      const actorId = serviceUserOf(c);
      const existing = async (connection: DatabaseConnection) =>
        input.externalId
          ? connection.query
              .selectFrom('tickets')
              .select('id')
              .where('companyId', '=', companyId)
              .where('externalId', '=', input.externalId)
              .executeTakeFirst()
          : undefined;
      const create = () =>
        executeIdempotentMutation({
          connection: root(),
          key: c.req.valid('header')['idempotency-key'],
          principal: `${deps.appName}:${actorId}`,
          operation: 'integration/tickets/create',
          input,
          authorize: () => undefined,
          authorizeReplay: async () => undefined,
          execute: async (transaction) => {
            const taken = await existing(transaction);
            if (taken) throw externalIdTaken(str(taken.id));
            const contact = await contactOf(transaction, caller.company, input);
            const created = await createTicket(
              transaction,
              deps.runtime(),
              {
                title: input.title,
                description: input.description,
                companyId,
                contactId: str(contact.id),
                priority: (await readSetting(transaction, 'portalImpact'))
                  .values[input.impact ?? 'unsure'],
                tagIds: [],
                ownerId: null,
                source: 'api',
                externalId: input.externalId ?? null,
                impact: input.impact ?? null,
              },
              actorId,
            );
            // The key's own uploads become the ticket's; one that cannot be attached fails the whole request.
            await attachFiles(transaction, {
              fileIds: input.fileIds,
              ownerType: 'ticket',
              ownerId: created.id,
              actorId,
            });
            return created;
          },
        });
      let result;
      try {
        result = await create().catch(async (error: unknown) => {
          // Another request made the same new contact first. Nothing of this one was kept, so it starts over and
          // finds that contact.
          if (!isUniqueConstraintViolation(error) || (await existing(root())))
            throw error;
          return create();
        });
      } catch (error) {
        // Two requests racing past the check: the unique index stopped the second.
        if (!(error instanceof ApiError)) {
          const taken = await existing(root());
          if (taken) throw externalIdTaken(str(taken.id));
        }
        throw lifecycleApiError(error);
      }
      c.header('Idempotency-Replayed', String(result.replayed));
      return c.json(
        { data: await view(await readTicket(c, result.data.id)) },
        201,
      );
    },
  );

  routes.get(
    '/integration/tickets/:ticketId',
    authenticate,
    clientsOnly,
    describeRoute({
      'x-agent-read-opt-out':
        'Channel and integration settings: administration only, closed to agent credentials.',
      tags,
      summary: 'Get a ticket',
      operationId: 'getApiTicket',
      responses: {
        '200': dataResponse(ApiTicket),
        ...apiErrorResponses,
        '429': rateLimitResponse,
        '404': apiErrorResponse(404, 'Not there, or not this company’s.'),
      },
    }),
    apiValidator('param', TicketParams),
    async (c) =>
      c.json({
        data: await view(await readTicket(c, c.req.valid('param').ticketId)),
      }),
  );

  routes.get(
    '/integration/tickets/:ticketId/messages',
    authenticate,
    clientsOnly,
    describeRoute({
      'x-agent-read-opt-out':
        'Channel and integration settings: administration only, closed to agent credentials.',
      tags,
      summary: 'List a ticket’s conversation',
      operationId: 'listApiTicketMessages',
      description:
        'The customer’s messages and the support replies, oldest first, nothing internal. `afterId` with the last id you saw polls for new ones.',
      responses: {
        '200': listResponse(ApiMessage, CursorMeta),
        ...apiErrorResponses,
        '429': rateLimitResponse,
        '404': apiErrorResponse(404, 'Not there, or not this company’s.'),
      },
    }),
    apiValidator('param', TicketParams),
    apiValidator('query', MessagesQuery),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      const { afterId, pageSize, pageToken } = c.req.valid('query');
      const ticket = await readTicket(c, ticketId);
      const after = pageToken ? decodeToken(pageToken, 1)[0] : afterId;
      let query = visibleEntries(ticketId);
      if (after) query = query.where('id', '>', after);
      const rows = await query
        .orderBy('id', 'asc')
        .limit(pageSize + 1)
        .execute();
      const page = rows.slice(0, pageSize);
      return c.json({
        data: await messageViews(ticket, page),
        meta:
          rows.length > pageSize
            ? { nextPageToken: encodeToken([str(page[page.length - 1].id)]) }
            : {},
      });
    },
  );

  routes.post(
    '/integration/tickets/:ticketId/messages',
    authenticate,
    clientsOnly,
    describeRoute({
      tags,
      summary: 'Write as the customer',
      operationId: 'createApiTicketMessage',
      description:
        'A message from the ticket’s contact, as if they had written in the portal: on a paused ticket it resumes the ticket; on a finished one it reopens it within the reopen period.',
      responses: {
        '201': dataResponse(
          z.object({ message: ApiMessage, ticket: ApiTicket }),
          'The message, and the ticket as it now stands.',
        ),
        ...apiErrorResponses,
        '429': rateLimitResponse,
        '404': apiErrorResponse(404, 'Not there, or not this company’s.'),
        '409': apiErrorResponse(
          409,
          'The ticket can no longer be replied to (`STATE_CHANGED`), or it changed meanwhile (`RECORD_CHANGED`): try again.',
        ),
      },
    }),
    apiValidator('param', TicketParams),
    apiValidator('header', IdempotencyHeader),
    apiValidator('json', CreateMessageInput),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      const { content, fileIds } = c.req.valid('json');
      if (!content && !fileIds?.length)
        throw new ApiError({
          status: 'INVALID_ARGUMENT',
          reason: 'INVALID_INPUT',
          domain: SUPPORT_DOMAIN,
          message: 'Write something or send a file.',
          fieldViolations: [
            {
              field: 'content',
              description: 'Write something or send a file.',
            },
          ],
        });
      const key = c.req.valid('header')['idempotency-key'];
      const actorId = serviceUserOf(c);
      const ticket = await readTicket(c, ticketId);
      if (ticket.mergedIntoId)
        throw stateChanged('The ticket was merged into another.');
      const contact = await root()
        .query.selectFrom('contacts')
        .select('userId')
        .where('id', '=', str(ticket.contactId))
        .executeTakeFirst();
      const runtime = deps.runtime();
      const reopenDays = await reopenWithinDays(runtime, ticket);
      let result;
      try {
        result = await executeIdempotentMutation({
          connection: root(),
          key,
          principal: `${deps.appName}:${actorId}`,
          operation: `integration/tickets/${ticketId}/messages`,
          input: { content, fileIds },
          authorize: () => undefined,
          authorizeReplay: async () => undefined,
          execute: (transaction) =>
            recordCustomerMessage(transaction, runtime, {
              ticketId,
              reopenDays,
              actorId,
              authorId: contact?.userId ? str(contact.userId) : null,
              content: content || null,
              fileIds,
              // Uploaded by the key's service account, for the customer it writes as.
              filesUploadedById: actorId,
              requestKey: key,
              refusal: stateChanged,
              notFound: ticketNotFound,
            }),
        });
      } catch (error) {
        throw lifecycleApiError(error);
      }
      c.header('Idempotency-Replayed', String(result.replayed));
      const current = await readTicket(c, ticketId);
      const entry = await visibleEntries(ticketId)
        .where('id', '=', result.data.entryId)
        .executeTakeFirst();
      const [message] = await messageViews(current, entry ? [entry] : []);
      return c.json({ data: { message, ticket: await view(current) } }, 201);
    },
  );

  routes.post(
    '/integration/files',
    authenticate,
    clientsOnly,
    describeRoute({
      tags,
      summary: 'Upload a file',
      operationId: 'uploadApiFile',
      description:
        'A `multipart/form-data` body with the file in the field `file`. The answer’s `id` goes in `fileIds` of the ticket or message the file is for; an upload nothing names within 24 hours is deleted. The attachment settings’ limits apply: size, blocked types, and bytes that are what the name says. No `Idempotency-Key`: an upload repeated by mistake is simply never named.',
      responses: {
        '201': dataResponse(ApiFile, 'The stored file, not yet sent.'),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'No file was sent (`FILE_REQUIRED`), or the type is not accepted (`FILE_TYPE_BLOCKED`, `FILE_TYPE_MISMATCH`).',
        ),
        '413': apiErrorResponse(
          413,
          'The file is too large (`FILE_TOO_LARGE`).',
        ),
        '429': {
          ...rateLimitResponse,
          description:
            'Too many requests (`RATE_LIMITED`) or the unattached upload quota is full (`PENDING_UPLOADS_FULL`).',
        },
      },
    }),
    bodyLimit({
      maxSize: UPLOAD_BODY_CAP,
      onError: () => {
        throw uploadError('FILE_TOO_LARGE', 'The file is too large.');
      },
    }),
    async (c) => {
      const { pendingUploads: maxPending, pendingUploadMb } = limits();
      const maxBytes = pendingUploadMb * 1024 * 1024;
      const pending = await pendingUploads(root(), serviceUserOf(c));
      if (pending.count >= maxPending || pending.bytes >= maxBytes)
        throw pendingUploadsFull();
      const form: Record<string, unknown> = await c.req
        .parseBody()
        .catch(() => ({}));
      const file = form.file;
      if (!(file instanceof File) || !file.name)
        throw uploadError(
          'FILE_REQUIRED',
          'Send the file as the multipart field `file`.',
        );
      const policy = UPLOAD_POLICY;
      // Refused by its size before anything is stored; the rest is told from the stored bytes.
      if (file.size > policy.maxFileSizeMb * 1024 * 1024)
        throw uploadError(
          'FILE_TOO_LARGE',
          `A file can be at most ${policy.maxFileSizeMb} MB.`,
        );
      if (pending.bytes + file.size > maxBytes) throw pendingUploadsFull();
      const { record } = await deps
        .files()
        .repository(FILES_COLLECTION, {
          disk: FILES_DISK,
          accessPath: FILES_ACCESS_PATH,
          policy: {
            read: true,
            create: {
              scope: true,
              defaults: { uploadedById: serviceUserOf(c) },
            },
            update: false,
            delete: false,
          },
        })
        .uploadOne({ file });
      const stored = record as unknown as Row;
      const refusal = await uploadRefusal(stored, policy);
      if (refusal) {
        await deleteFiles(root(), [stored]);
        throw uploadError(refusal.reason, refusal.message);
      }
      // Counted again now it is stored: uploads sent together each saw the same room before.
      const after = await pendingUploads(root(), serviceUserOf(c));
      if (after.count > maxPending || after.bytes > maxBytes) {
        await deleteFiles(root(), [stored]);
        throw pendingUploadsFull();
      }
      // The type is the server's, from the extension, not what the caller said.
      const mimeType = servedMimeType(str(stored.ext));
      await root()
        .query.updateTable(FILES_COLLECTION)
        .set({ mimeType })
        .where('id', '=', str(stored.id))
        .execute();
      return c.json(
        {
          data: apiFile({
            id: str(stored.id),
            filename: str(stored.filename),
            mimeType,
            size: Number(stored.size),
          }),
        },
        201,
      );
    },
  );

  /**
   * Whether the key reaches a file: its own upload while it waits; afterwards one of a ticket it reaches, or of a
   * customer-visible message on one. A note's file, another company's and another channel's are not there.
   */
  const reachesFile = async (
    c: Context<IntegrationEnv>,
    file: Row,
  ): Promise<boolean> => {
    if (!file.ownerType) return str(file.uploadedById) === serviceUserOf(c);
    let ticketId = '';
    if (file.ownerType === 'ticket') ticketId = str(file.ownerId);
    else if (file.ownerType === 'ticketEntry') {
      const entry = await root()
        .query.selectFrom('ticketEntries')
        .select('ticketId')
        .where('id', '=', str(file.ownerId))
        .where('customerVisible', '=', true)
        .where('type', 'in', ['customerMessage', 'reply'])
        .executeTakeFirst();
      ticketId = str(entry?.ticketId);
    }
    if (!ticketId) return false;
    return Boolean(
      await companyTickets(c.get('apiCaller'))
        .where('id', '=', ticketId)
        .executeTakeFirst(),
    );
  };

  routes.get(
    '/integration/files/:fileId',
    authenticate,
    clientsOnly,
    describeRoute({
      'x-agent-read-opt-out':
        'Channel and integration settings: administration only, closed to agent credentials.',
      tags,
      summary: 'Download a file',
      operationId: 'downloadApiFile',
      description:
        'The bytes of a file of one of the key’s tickets or of its conversation, as an attachment. A file of an internal note, of another company or of a ticket from another channel answers 404.',
      responses: {
        '200': {
          description: 'The file.',
          content: {
            'application/octet-stream': {
              schema: { type: 'string', format: 'binary' },
            },
          },
        },
        ...apiErrorResponses,
        '404': apiErrorResponse(404, 'Not there, or not this company’s.'),
        '429': rateLimitResponse,
      },
    }),
    apiValidator('param', FileParams),
    async (c) => {
      const { fileId } = c.req.valid('param');
      if (!isFileId(fileId)) throw fileNotFound();
      const file = await root()
        .query.selectFrom(FILES_COLLECTION)
        .selectAll()
        .where('id', '=', fileId)
        .executeTakeFirst();
      const disk = filesRuntime.current?.disk();
      if (!file || !disk || !(await reachesFile(c, file))) throw fileNotFound();
      const stream = await disk.getStream(str(file.key));
      return new Response(Readable.toWeb(stream) as ReadableStream, {
        headers: {
          'content-type': servedMimeType(str(file.ext)),
          'content-length': String(Number(file.size)),
          // Always a download, never rendered where it is served from.
          'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(str(file.filename))}`,
          'x-content-type-options': 'nosniff',
          'content-security-policy': "default-src 'none'; sandbox",
          'cache-control': 'private, no-store',
        },
      });
    },
  );

  return routes;
}
