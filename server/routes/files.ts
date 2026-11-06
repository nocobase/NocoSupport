import { authenticationToken } from '@nocobase/app-plugin-authentication';
import {
  authorizationToken,
  type AuthorizationContext,
} from '@nocobase/app-plugin-authorization/server';
import { defineFileRepositoryApiRoutes } from '@nocobase/app-plugin-file/server';
import type { Application } from '@nocobase/app-server/application';
import {
  ApiError,
  apiErrorResponse,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  defineApiRoutes,
  defineRootRoutes,
  describeRoute,
  emptyResponse,
  executeIdempotentMutation,
  listResponse,
  type AppRouteContribution,
} from '@nocobase/app-server/router';
import {
  databaseManagerToken,
  type DatabaseConnection,
  type DatabaseManager,
  type Expression,
  type ExpressionBuilder,
  type SqlBool,
} from '@nocobase/db';
import type { FilterBuilder } from '@nocobase/repository-input';
import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { z } from 'zod';

import {
  attachFiles,
  companyLogos,
  deleteFiles,
  fileView,
  FILES_ACCESS_PATH,
  FILES_COLLECTION,
  FILES_DISK,
  FILES_EXPOSURE,
  filesOf,
  LOGO_EXTENSIONS,
  LOGO_MAX_SIZE,
  PREVIEWABLE,
  servedMimeType,
  uploadRefusal,
  UNATTACHED_RETENTION_HOURS,
} from '../support/files.js';
import { userNames } from '../support/tickets.js';
import {
  portalAdmitted,
  portalContactOf,
  portalSeesTicket,
} from '../support/portal.js';
import { FILES_SETTINGS } from '../support/resources.js';
import { portalEnabled, readSetting } from '../support/settings.js';
import { openableApproval } from './support/approval-access.js';
import { CompanyLogo, SetCompanyLogoInput } from './support/schemas.js';
import {
  authorizeAction,
  notFound,
  requireAction,
  requireSettings,
  str,
  SUPPORT_DOMAIN,
  userIdOf,
  type SupportEnv,
} from './support/shared.js';
import { reachesTask } from './support/task-access.js';
import { reachesTicket } from './support/ticket-access.js';

// Attachments' routes. The File Repository (`@nocobase/app-plugin-file`) serves the `supportFiles` exposure: uploads
// (`POST /api/supportFiles/uploadOne`, `uploadMany`), the caller's own unattached uploads (`findMany`, `findOne`,
// `deleteOne`) and the bytes (`GET <base>/uploads/support/<id>.<ext>`). Its routes carry no authentication: the
// guards below, mounted first on the same paths, sign the caller in, apply the upload policy and, for the bytes,
// authorize through the record the file is attached to. Content is always an attachment with `nosniff` and a
// sandboxing Content-Security-Policy (the plugin's own headers), so active content is never rendered inline.

type Row = Record<string, unknown>;
type Principal = { readonly userId: string };

/** The largest multipart body any policy may allow; the policy itself is checked on every request. */
const BODY_CAP = 101 * 1024 * 1024;
const MB = 1024 * 1024;

const FILE_READ_FIELDS = [
  'id',
  'filename',
  'ext',
  'mimeType',
  'size',
  'createdAt',
  'updatedAt',
];

/** The caller's own uploads not attached to anything yet. */
const ownUnattached = (principal: Principal) => (f: FilterBuilder) =>
  f.and([
    f.string('uploadedById').eq(principal.userId),
    f.string('ownerType').empty(),
  ]);

export const fileRepositoryRoutes: ReturnType<
  typeof defineFileRepositoryApiRoutes
> = defineFileRepositoryApiRoutes<Principal>({
  principal: (c) => {
    const auth = (c as Context<SupportEnv>).get('auth');
    // No session: the plugin refuses with PRINCIPAL_REQUIRED (the guard has answered 401 before).
    return auth ? { userId: auth.user.id } : (undefined as never);
  },
  repositories: [
    {
      name: FILES_EXPOSURE,
      collection: FILES_COLLECTION,
      disk: FILES_DISK,
      accessPath: FILES_ACCESS_PATH,
      accessMode: 'stream',
      policy: (principal) => ({
        read: { scope: ownUnattached(principal), fields: FILE_READ_FIELDS },
        create: { scope: true, defaults: { uploadedById: principal.userId } },
        update: false,
        delete: { scope: ownUnattached(principal) },
      }),
      actions: {
        findMany: { maxLimit: 100 },
        findOne: {},
        deleteOne: {},
        uploadOne: { maxSize: BODY_CAP },
        uploadMany: { maxSize: BODY_CAP },
      },
    },
  ],
});

/**
 * An upload the policy refuses: never worth retrying as it is (`metadata.retryable: false`). Too large answers 413,
 * the rest 400.
 */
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

/** The records an upload answered, from its body. */
async function uploadedIds(response: Response): Promise<string[]> {
  const body = (await response.clone().json()) as {
    data?: { record?: Row; records?: Row[] };
  };
  const records =
    body.data?.records ?? (body.data?.record ? [body.data.record] : []);
  return records.map((record) => str(record.id)).filter(Boolean);
}

/** Who may read a file: its uploader while it waits; afterwards whoever may see what it is attached to. */
export async function mayReadFile(
  connection: DatabaseConnection,
  database: DatabaseManager,
  authz: AuthorizationContext,
  userId: string,
  file: Row,
): Promise<boolean> {
  if (!file.ownerType) return str(file.uploadedById) === userId;
  const ownerType = str(file.ownerType);
  const ownerId = str(file.ownerId);
  const ticketOf = async (): Promise<{
    ticket: Row;
    visible: boolean;
  } | null> => {
    if (ownerType === 'ticket') {
      const ticket = await connection.query
        .selectFrom('tickets')
        .selectAll()
        .where('id', '=', ownerId)
        .executeTakeFirst();
      return ticket ? { ticket, visible: true } : null;
    }
    if (ownerType === 'ticketEntry') {
      const entry = await connection.query
        .selectFrom('ticketEntries')
        .select(['ticketId', 'customerVisible'])
        .where('id', '=', ownerId)
        .executeTakeFirst();
      if (!entry) return null;
      const ticket = await connection.query
        .selectFrom('tickets')
        .selectAll()
        .where('id', '=', str(entry.ticketId))
        .executeTakeFirst();
      return ticket
        ? { ticket, visible: Boolean(entry.customerVisible) }
        : null;
    }
    return null;
  };

  // A customer: only files on tickets they see in the portal, and never an internal note's.
  const portal = await portalContactOf(connection, userId);
  if (portal) {
    if (!portalAdmitted(portal) || !(await portalEnabled(connection)))
      return false;
    const found = await ticketOf();
    return Boolean(found?.visible && portalSeesTicket(portal, found.ticket));
  }

  switch (ownerType) {
    case 'ticket':
    case 'ticketEntry': {
      const found = await ticketOf();
      return found
        ? reachesTicket(database, authz, 'view', str(found.ticket.id))
        : false;
    }
    case 'task':
      return reachesTask(database, authz, 'view', ownerId);
    case 'taskEntry': {
      const entry = await connection.query
        .selectFrom('taskEntries')
        .select('taskId')
        .where('id', '=', ownerId)
        .executeTakeFirst();
      return entry
        ? reachesTask(database, authz, 'view', str(entry.taskId))
        : false;
    }
    case 'approval':
      return Boolean(await openableApproval(database, authz, userId, ownerId));
    // A company's attachments and its logo: whoever may view the company.
    case 'company':
    case 'companyLogo': {
      const result = await authorizeAction(
        authz,
        { resource: 'support.companies', action: 'view' },
        ['companies'],
      );
      return result.policies
        ? database
            .repository('companies')
            .withPolicy(result.policies.companies)
            .exists({ filter: { id: ownerId } })
        : false;
    }
    default:
      return false;
  }
}

const StorageView = z
  .object({
    disk: z
      .string()
      .meta({ description: 'The Drive disk’s name; never its configuration.' }),
    files: z.number().int(),
    bytes: z.number().int(),
    unattachedFiles: z.number().int(),
    unattachedBytes: z.number().int(),
  })
  .meta({ ref: 'SupportAttachmentStorage' });

const FileView = z
  .object({
    id: z.string(),
    filename: z.string(),
    ext: z.string(),
    mimeType: z.string(),
    size: z.number().int(),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
    contentUrl: z.string(),
    inline: z.boolean(),
  })
  .meta({ ref: 'SupportAttachedFile' });

const OWNER_FILTERS = [
  'ticket',
  'task',
  'approval',
  'company',
  'unattached',
] as const;
const OwnerKind = z.enum(['ticket', 'task', 'approval', 'company']);
/** A file as administration sees it: metadata only, nothing that opens or locates its bytes. */
const AdminRow = z
  .object({
    id: z.string(),
    filename: z.string(),
    ext: z.string(),
    mimeType: z.string(),
    size: z.number().int(),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
    owner: z
      .object({
        type: OwnerKind,
        id: z.string(),
        label: z.string().nullable().meta({
          description: 'Null when the caller may not see that record.',
        }),
      })
      .nullable()
      .meta({ description: 'Null while unattached.' }),
    uploadedBy: z.object({ id: z.string(), name: z.string() }).nullable(),
  })
  .meta({ ref: 'SupportAttachmentRow' });

const AdminQuery = z.object({
  q: z
    .string()
    .trim()
    .max(255)
    .optional()
    .meta({ description: 'Words of the filename.' }),
  owner: z.enum(OWNER_FILTERS).optional(),
  sort: z.enum(['createdAt', 'size']).default('createdAt'),
  order: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

const UploadPolicyView = z
  .object({
    maxFileSize: z.number().int().meta({ description: 'Bytes.' }),
    maxFiles: z.number().int().meta({
      description: 'Per entry, per form, per company upload batch.',
    }),
    blockedExtensions: z.array(z.string()),
    unattachedRetentionHours: z.number().int(),
  })
  .meta({ ref: 'SupportUploadPolicy' });

const CompanyParams = z.object({ companyId: z.string().min(1).max(64) });
const CompanyFileParams = CompanyParams.extend({
  fileId: z.string().min(1).max(64),
});
const FileParams = z.object({ fileId: z.string().min(1).max(64) });
const AttachInput = z.strictObject({
  fileIds: z.array(z.string().min(1).max(64)).min(1).max(50),
});
const IdempotencyHeader = z.object({
  'idempotency-key': z.string().min(1).max(200),
});

/** Where a file is shown: the record it was attached to, as the admin list names it. */
async function ownersOf(
  connection: DatabaseConnection,
  rows: readonly Row[],
): Promise<Map<string, z.infer<typeof AdminRow>['owner']>> {
  const result = new Map<string, z.infer<typeof AdminRow>['owner']>();
  const idsOf = (type: string) => [
    ...new Set(
      rows
        .filter((row) => row.ownerType === type)
        .map((row) => str(row.ownerId)),
    ),
  ];
  const select = async (table: string, columns: string[], ids: string[]) =>
    ids.length
      ? connection.query
          .selectFrom(table)
          .select(columns)
          .where('id', 'in', ids)
          .execute()
      : [];
  const ticketEntries = await select(
    'ticketEntries',
    ['id', 'ticketId'],
    idsOf('ticketEntry'),
  );
  const taskEntries = await select(
    'taskEntries',
    ['id', 'taskId'],
    idsOf('taskEntry'),
  );
  const tickets = await select(
    'tickets',
    ['id', 'number'],
    [...idsOf('ticket'), ...ticketEntries.map((row) => str(row.ticketId))],
  );
  const tasks = await select(
    'tasks',
    ['id', 'title'],
    [...idsOf('task'), ...taskEntries.map((row) => str(row.taskId))],
  );
  const approvals = await select(
    'approvals',
    ['id', 'number'],
    idsOf('approval'),
  );
  const companies = await select(
    'companies',
    ['id', 'name'],
    [...idsOf('company'), ...idsOf('companyLogo')],
  );
  const by = (list: Row[]) => new Map(list.map((row) => [str(row.id), row]));
  const [t, k, a, co, te, ke] = [
    by(tickets),
    by(tasks),
    by(approvals),
    by(companies),
    by(ticketEntries),
    by(taskEntries),
  ];
  for (const row of rows) {
    const id = str(row.ownerId);
    let owner: z.infer<typeof AdminRow>['owner'] = null;
    switch (row.ownerType) {
      case 'ticket':
        owner = {
          type: 'ticket',
          id,
          label: `#${str(t.get(id)?.number)}`,
        };
        break;
      case 'ticketEntry': {
        const ticketId = str(te.get(id)?.ticketId);
        owner = {
          type: 'ticket',
          id: ticketId,
          label: `#${str(t.get(ticketId)?.number)}`,
        };
        break;
      }
      case 'task':
        owner = {
          type: 'task',
          id,
          label: str(k.get(id)?.title),
        };
        break;
      case 'taskEntry': {
        const taskId = str(ke.get(id)?.taskId);
        owner = {
          type: 'task',
          id: taskId,
          label: str(k.get(taskId)?.title),
        };
        break;
      }
      case 'approval':
        owner = {
          type: 'approval',
          id,
          label: `AP-${str(a.get(id)?.number)}`,
        };
        break;
      // The logo is listed under its company, as an entry's file is under its ticket.
      case 'company':
      case 'companyLogo':
        owner = {
          type: 'company',
          id,
          label: str(co.get(id)?.name),
        };
        break;
    }
    result.set(str(row.id), owner);
  }
  return result;
}

/** The guards and the support feature's own file endpoints; mounted ahead of the File Repository's routes. */
export const fileGuardRoutes: AppRouteContribution<Application> =
  defineApiRoutes((app) => {
    const database = app.container.resolve(databaseManagerToken);
    const authenticate = app.container.resolve(authenticationToken).required();
    const authorization = app.container
      .resolve(authorizationToken)
      .middleware();
    const root = () => database.connection();
    const router = new Hono<SupportEnv>();
    const tags = ['Attachments'];

    /** The policy on the request before the body is read, and on what was stored once it was. */
    const uploadGuard =
      (many: boolean): MiddlewareHandler<SupportEnv> =>
      async (c, next) => {
        const policy = (await readSetting(root(), 'uploads')).values;
        const declared = Number(c.req.header('content-length') ?? 0);
        const allowed =
          policy.maxFileSizeMb * MB * (many ? policy.maxFiles : 1) + MB;
        if (declared > allowed)
          throw uploadError(
            'FILE_TOO_LARGE',
            `A file can be at most ${policy.maxFileSizeMb} MB.`,
          );
        await next();
        if (c.res.status !== 201) return;
        const ids = await uploadedIds(c.res);
        const rows = ids.length
          ? await root()
              .query.selectFrom(FILES_COLLECTION)
              .selectAll()
              .where('id', 'in', ids)
              .execute()
          : [];
        let refusal: { reason: string; message: string } | null =
          rows.length > policy.maxFiles
            ? {
                reason: 'TOO_MANY_ATTACHMENTS',
                message: `At most ${policy.maxFiles} files can be uploaded at once.`,
              }
            : null;
        for (const row of rows) {
          if (refusal) break;
          refusal = await uploadRefusal(row, policy);
        }
        if (refusal) {
          // Nothing of a refused request is kept.
          await deleteFiles(root(), rows);
          throw uploadError(refusal.reason, refusal.message);
        }
        // The type is the server's, from the extension, not what the browser said.
        for (const row of rows)
          await root()
            .query.updateTable(FILES_COLLECTION)
            .set({ mimeType: servedMimeType(str(row.ext)) })
            .where('id', '=', str(row.id))
            .execute();
        const body = (await c.res.clone().json()) as {
          data: Record<string, unknown>;
        };
        const retype = (record: Row) => ({
          ...record,
          mimeType: servedMimeType(str(record.ext)),
          inline: str(record.ext).toLowerCase() in PREVIEWABLE,
        });
        const data = body.data;
        c.res = Response.json(
          {
            ...body,
            data: Array.isArray(data.records)
              ? { ...data, records: (data.records as Row[]).map(retype) }
              : data.record
                ? { ...data, record: retype(data.record as Row) }
                : data,
          },
          { status: 201 },
        );
      };

    for (const action of ['uploadOne', 'uploadMany'] as const)
      router.post(
        `/${FILES_EXPOSURE}/${action}`,
        authenticate,
        authorization,
        uploadGuard(action === 'uploadMany'),
      );
    for (const action of ['findMany', 'findOne', 'deleteOne'] as const)
      router.post(`/${FILES_EXPOSURE}/${action}`, authenticate, authorization);

    // The upload policy, for every uploader: staff and customers.
    const policyView = async () => {
      const policy = (await readSetting(root(), 'uploads')).values;
      return {
        maxFileSize: policy.maxFileSizeMb * MB,
        maxFiles: policy.maxFiles,
        blockedExtensions: policy.blockedExtensions,
        unattachedRetentionHours: UNATTACHED_RETENTION_HOURS,
      };
    };
    for (const path of ['/uploadPolicy', '/portal/uploadPolicy'])
      router.get(
        path,
        authenticate,
        describeRoute({
          tags,
          summary: 'The upload policy',
          operationId:
            path === '/uploadPolicy'
              ? 'getUploadPolicy'
              : 'getPortalUploadPolicy',
          description:
            'Any signed-in person (staff or a portal customer). What an upload may be; the server checks it again on every upload and attachment.',
          responses: {
            '200': dataResponse(UploadPolicyView),
            ...apiErrorResponses,
          },
        }),
        async (c) => c.json({ data: await policyView() }),
      );

    const filesRead = requireSettings(FILES_SETTINGS, 'read');
    const filesUpdate = requireSettings(FILES_SETTINGS, 'update');
    const filesDescription = (action: 'read' | 'update') =>
      `Requires the \`${FILES_SETTINGS}\` settings item's \`${action}\`.`;

    router.get(
      '/attachments/storage',
      authenticate,
      authorization,
      filesRead,
      describeRoute({
        tags,
        summary: 'The attachments storage status',
        operationId: 'getAttachmentStorage',
        description: `${filesDescription('read')} The disk files are kept on (its name only), how many files and bytes it holds, and the uploads waiting to be attached.`,
        responses: { '200': dataResponse(StorageView), ...apiErrorResponses },
      }),
      async (c) => {
        const rows = await root()
          .query.selectFrom(FILES_COLLECTION)
          .select((eb) => [
            'ownerType',
            eb.fn.countAll<number>().as('count'),
            eb.fn.sum<number>('size').as('bytes'),
          ])
          .groupBy('ownerType')
          .execute();
        const data = {
          disk: FILES_DISK,
          files: 0,
          bytes: 0,
          unattachedFiles: 0,
          unattachedBytes: 0,
        };
        for (const row of rows) {
          const count = Number(row.count);
          const bytes = Number(row.bytes ?? 0);
          data.files += count;
          data.bytes += bytes;
          if (!row.ownerType) {
            data.unattachedFiles += count;
            data.unattachedBytes += bytes;
          }
        }
        return c.json({ data });
      },
    );

    router.get(
      '/attachments',
      authenticate,
      authorization,
      filesRead,
      describeRoute({
        tags,
        summary: 'List every file',
        operationId: 'listAttachments',
        description: `${filesDescription('read')} Every stored file's metadata only — no content URL — with the record it belongs to (null while unattached; its \`label\` only when the caller may see that record) and who uploaded it; \`owner\` filters by kind or \`unattached\`. It grants no access to the bytes, which keep the owning record's rules (an unattached upload: its uploader only).`,
        responses: { '200': listResponse(AdminRow), ...apiErrorResponses },
      }),
      apiValidator('query', AdminQuery),
      async (c) => {
        const query = c.req.valid('query');
        const kinds: Record<string, string[]> = {
          ticket: ['ticket', 'ticketEntry'],
          task: ['task', 'taskEntry'],
          approval: ['approval'],
          // A company's logo is the company's file too.
          company: ['company', 'companyLogo'],
        };
        const where = (eb: ExpressionBuilder): Expression<SqlBool> => {
          const conditions: Expression<SqlBool>[] = [];
          if (query.owner === 'unattached')
            conditions.push(eb('ownerType', 'is', null));
          else if (query.owner)
            conditions.push(eb('ownerType', 'in', kinds[query.owner]));
          if (query.q) conditions.push(eb('filename', 'like', `%${query.q}%`));
          return eb.and(conditions);
        };
        const counted = await root()
          .query.selectFrom(FILES_COLLECTION)
          .select((eb) => [eb.fn.countAll<number>().as('count')])
          .where(where)
          .executeTakeFirst();
        const rows: Row[] = await root()
          .query.selectFrom(FILES_COLLECTION)
          .selectAll()
          .where(where)
          .orderBy(query.sort, query.order)
          .orderBy('id', 'asc')
          .limit(query.pageSize)
          .offset((query.page - 1) * query.pageSize)
          .execute();
        const [owners, people] = await Promise.all([
          ownersOf(root(), rows),
          userNames(
            root(),
            rows.map((row) => row.uploadedById),
          ),
        ]);
        const total = Number(counted?.count ?? 0);
        // Metadata only: the owner is named when the caller may see it; the bytes stay with the owner's own rules.
        const me = userIdOf(c);
        const sees = await Promise.all(
          rows.map((row) =>
            row.ownerType
              ? mayReadFile(root(), database, c.get('authz'), me, row)
              : Promise.resolve(false),
          ),
        );
        return c.json({
          data: rows.map((row, index) => {
            const owner = owners.get(str(row.id)) ?? null;
            // Metadata only: no content URL, no preview hint.
            const {
              contentUrl: _url,
              inline: _inline,
              ...metadata
            } = fileView(row);
            return {
              ...metadata,
              owner: owner && !sees[index] ? { ...owner, label: null } : owner,
              uploadedBy: people.get(str(row.uploadedById)) ?? null,
            };
          }),
          meta: {
            page: query.page,
            pageSize: query.pageSize,
            total,
            count: total,
          },
        });
      },
    );

    router.delete(
      '/attachments/:fileId',
      authenticate,
      authorization,
      filesUpdate,
      describeRoute({
        tags,
        summary: 'Delete an unattached file',
        operationId: 'deleteAttachment',
        description: `${filesDescription('update')} Only a file not attached to anything (an attached one answers 409 \`ATTACHMENT_IN_USE\`); deleted for good.`,
        responses: {
          '204': emptyResponse('The file was deleted.'),
          ...apiErrorResponses,
          '404': apiErrorResponse(
            404,
            'No such file (`ATTACHMENT_NOT_FOUND`).',
          ),
          '409': apiErrorResponse(
            409,
            'The file is attached (`ATTACHMENT_IN_USE`).',
          ),
        },
      }),
      apiValidator('param', FileParams),
      async (c) => {
        const { fileId } = c.req.valid('param');
        const row = await root()
          .query.selectFrom(FILES_COLLECTION)
          .select(['id', 'key', 'ownerType'])
          .where('id', '=', fileId)
          .executeTakeFirst();
        if (!row)
          throw notFound(
            'ATTACHMENT_NOT_FOUND',
            `File ${fileId} was not found.`,
          );
        if (row.ownerType)
          throw new ApiError({
            status: 'ABORTED',
            reason: 'ATTACHMENT_IN_USE',
            domain: SUPPORT_DOMAIN,
            message: 'The file is attached to a record.',
          });
        await deleteFiles(root(), [row]);
        return c.body(null, 204);
      },
    );

    // A company's files: read with the company's `view`, added and removed with its `edit`. Staff only.
    const reachesCompany = async (
      c: Context<SupportEnv>,
      action: 'view' | 'edit',
      companyId: string,
    ) => {
      const result = await authorizeAction(
        c.get('authz'),
        { resource: 'support.companies', action },
        ['companies'],
      );
      return result.policies
        ? database
            .repository('companies')
            .withPolicy(result.policies.companies)
            .exists({ filter: { id: companyId } })
        : false;
    };
    const companyIn =
      (action: 'view' | 'edit'): MiddlewareHandler<SupportEnv> =>
      async (c, next) => {
        const companyId = c.req.param('companyId') ?? '';
        if (!(await reachesCompany(c, action, companyId)))
          throw notFound(
            'COMPANY_NOT_FOUND',
            `Company ${companyId} was not found.`,
          );
        return next();
      };
    const companyTags = ['Companies'];

    router.get(
      '/companies/:companyId/files',
      authenticate,
      authorization,
      requireAction({ resource: 'support.companies', action: 'view' }, [
        'companies',
      ]),
      companyIn('view'),
      describeRoute({
        tags: companyTags,
        summary: 'List a company’s files',
        operationId: 'listCompanyFiles',
        description:
          'Requires `support.companies` `view` on the company. `can.update` says whether the caller may add and delete them (`edit`).',
        responses: {
          '200': dataResponse(
            z.object({
              files: FileView.array(),
              can: z.object({ update: z.boolean() }),
            }),
          ),
          ...apiErrorResponses,
          '404': apiErrorResponse(
            404,
            'The company does not exist (`COMPANY_NOT_FOUND`).',
          ),
        },
      }),
      apiValidator('param', CompanyParams),
      async (c) => {
        const { companyId } = c.req.valid('param');
        return c.json({
          data: {
            files:
              (await filesOf(root(), 'company', [companyId])).get(companyId) ??
              [],
            can: { update: await reachesCompany(c, 'edit', companyId) },
          },
        });
      },
    );

    router.post(
      '/companies/:companyId/files',
      authenticate,
      authorization,
      requireAction({ resource: 'support.companies', action: 'edit' }, [
        'companies',
      ]),
      companyIn('edit'),
      describeRoute({
        tags: companyTags,
        summary: 'Attach files to a company',
        operationId: 'attachCompanyFiles',
        description:
          'Requires `support.companies` `edit` on the company. Attaches the caller’s own unattached uploads and answers them. Send an `Idempotency-Key`.',
        responses: {
          '201': dataResponse(FileView.array()),
          ...apiErrorResponses,
          '400': apiErrorResponse(
            400,
            'A file cannot be attached (`FILE_NOT_ATTACHABLE`, `metadata.fileIds`), or the company would hold too many (`TOO_MANY_ATTACHMENTS`).',
          ),
        },
      }),
      apiValidator('param', CompanyParams),
      apiValidator('header', IdempotencyHeader),
      apiValidator('json', AttachInput),
      async (c) => {
        const { companyId } = c.req.valid('param');
        const { fileIds } = c.req.valid('json');
        const me = userIdOf(c);
        await executeIdempotentMutation({
          connection: root(),
          key: c.req.valid('header')['idempotency-key'],
          principal: `${app.appName}:${me}`,
          operation: `companies/${companyId}/files`,
          input: { fileIds },
          authorize: () => undefined,
          authorizeReplay: async () => undefined,
          execute: async (connection) => ({
            attached: await attachFiles(connection, {
              fileIds,
              ownerType: 'company',
              ownerId: companyId,
              actorId: me,
              // `maxFiles` limits each batch here, not the company's running total.
              countHeld: false,
            }),
          }),
        });
        const added = new Set(fileIds);
        const files =
          (await filesOf(root(), 'company', [companyId])).get(companyId) ?? [];
        return c.json(
          { data: files.filter((file) => added.has(file.id)) },
          201,
        );
      },
    );

    router.delete(
      '/companies/:companyId/files/:fileId',
      authenticate,
      authorization,
      requireAction({ resource: 'support.companies', action: 'edit' }, [
        'companies',
      ]),
      companyIn('edit'),
      describeRoute({
        tags: companyTags,
        summary: 'Delete a company’s file',
        operationId: 'deleteCompanyFile',
        description:
          'Requires `support.companies` `edit` on the company. Deletes the file for good.',
        responses: {
          '204': emptyResponse('The file was deleted.'),
          ...apiErrorResponses,
          '404': apiErrorResponse(
            404,
            'No such file of this company (`ATTACHMENT_NOT_FOUND`).',
          ),
        },
      }),
      apiValidator('param', CompanyFileParams),
      async (c) => {
        const { companyId, fileId } = c.req.valid('param');
        const rows = await root()
          .query.selectFrom(FILES_COLLECTION)
          .select(['id', 'key'])
          .where('id', '=', fileId)
          .where('ownerType', '=', 'company')
          .where('ownerId', '=', companyId)
          .execute();
        if (!rows.length)
          throw notFound(
            'ATTACHMENT_NOT_FOUND',
            `File ${fileId} was not found.`,
          );
        await deleteFiles(root(), rows);
        return c.body(null, 204);
      },
    );

    // A company's logo: one uploaded image, a file of its own owner type (`companyLogo`) that the Attachments tab
    // never lists, named by `companies.logoFileId`. Read with the company (its detail and list answer `logo`; the
    // bytes with its `view`), set and removed with its `edit`. Replacing or removing it deletes the old file, after
    // the change has committed.
    const logoError = (reason: string, message: string) =>
      new ApiError({
        status: 'INVALID_ARGUMENT',
        reason,
        domain: SUPPORT_DOMAIN,
        message,
        fieldViolations: [{ field: 'fileId', reason, description: message }],
        metadata: { retryable: false },
      });
    const logosOf = async (companyId: string) => {
      const company = await root()
        .query.selectFrom('companies')
        .select(['id', 'logoFileId'])
        .where('id', '=', companyId)
        .executeTakeFirst();
      return company
        ? ((await companyLogos(root(), [company])).get(companyId) ?? null)
        : null;
    };

    router.put(
      '/companies/:companyId/logo',
      authenticate,
      authorization,
      requireAction({ resource: 'support.companies', action: 'edit' }, [
        'companies',
      ]),
      companyIn('edit'),
      describeRoute({
        tags: companyTags,
        summary: 'Set a company’s logo',
        operationId: 'setCompanyLogo',
        description:
          'Requires `support.companies` `edit` on the company. Makes the caller’s own unattached upload the logo and deletes the previous one. Send an `Idempotency-Key`.',
        responses: {
          '200': dataResponse(CompanyLogo, 'The company’s logo.'),
          ...apiErrorResponses,
          '400': apiErrorResponse(
            400,
            'The file is not a PNG, JPEG, WebP or GIF image (`LOGO_NOT_IMAGE`), is larger than 2 MB (`LOGO_TOO_LARGE`), or cannot be attached (`FILE_NOT_ATTACHABLE`).',
          ),
          '404': apiErrorResponse(
            404,
            'The company does not exist (`COMPANY_NOT_FOUND`).',
          ),
        },
      }),
      apiValidator('param', CompanyParams),
      apiValidator('header', IdempotencyHeader),
      apiValidator('json', SetCompanyLogoInput),
      async (c) => {
        const { companyId } = c.req.valid('param');
        const { fileId } = c.req.valid('json');
        const me = userIdOf(c);
        const { data, replayed } = await executeIdempotentMutation({
          connection: root(),
          key: c.req.valid('header')['idempotency-key'],
          principal: `${app.appName}:${me}`,
          operation: `companies/${companyId}/logo`,
          input: { fileId },
          authorize: () => undefined,
          authorizeReplay: async () => undefined,
          execute: async (connection) => {
            const file = await connection.query
              .selectFrom(FILES_COLLECTION)
              .select(['id', 'ext', 'size', 'uploadedById', 'ownerType'])
              .where('id', '=', fileId)
              .executeTakeFirst();
            // Only the caller's own waiting upload is described; anything else is refused as not attachable below.
            if (file && str(file.uploadedById) === me && !file.ownerType) {
              if (!LOGO_EXTENSIONS.includes(str(file.ext).toLowerCase()))
                throw logoError(
                  'LOGO_NOT_IMAGE',
                  'A logo is a PNG, JPEG, WebP or GIF image.',
                );
              if (Number(file.size) > LOGO_MAX_SIZE)
                throw logoError(
                  'LOGO_TOO_LARGE',
                  `A logo can be at most ${LOGO_MAX_SIZE / MB} MB.`,
                );
            }
            const previous = await connection.query
              .selectFrom(FILES_COLLECTION)
              .select(['id', 'key'])
              .where('ownerType', '=', 'companyLogo')
              .where('ownerId', '=', companyId)
              .execute();
            await attachFiles(connection, {
              fileIds: [fileId],
              ownerType: 'companyLogo',
              ownerId: companyId,
              actorId: me,
              countHeld: false,
            });
            await connection.query
              .updateTable('companies')
              .set({ logoFileId: fileId })
              .where('id', '=', companyId)
              .execute();
            return { previous };
          },
        });
        if (!replayed) await deleteFiles(root(), data.previous);
        const logo = await logosOf(companyId);
        if (!logo)
          throw notFound(
            'COMPANY_NOT_FOUND',
            `Company ${companyId} was not found.`,
          );
        return c.json({ data: logo });
      },
    );

    router.delete(
      '/companies/:companyId/logo',
      authenticate,
      authorization,
      requireAction({ resource: 'support.companies', action: 'edit' }, [
        'companies',
      ]),
      companyIn('edit'),
      describeRoute({
        tags: companyTags,
        summary: 'Remove a company’s logo',
        operationId: 'removeCompanyLogo',
        description:
          'Requires `support.companies` `edit` on the company. Deletes the logo for good; a company without one answers the same.',
        responses: {
          '204': emptyResponse('The company has no logo.'),
          ...apiErrorResponses,
          '404': apiErrorResponse(
            404,
            'The company does not exist (`COMPANY_NOT_FOUND`).',
          ),
        },
      }),
      apiValidator('param', CompanyParams),
      async (c) => {
        const { companyId } = c.req.valid('param');
        const previous = await database.transaction(async (connection) => {
          await connection.query
            .updateTable('companies')
            .set({ logoFileId: null })
            .where('id', '=', companyId)
            .execute();
          return connection.query
            .selectFrom(FILES_COLLECTION)
            .select(['id', 'key'])
            .where('ownerType', '=', 'companyLogo')
            .where('ownerId', '=', companyId)
            .execute();
        });
        await deleteFiles(root(), previous);
        return c.body(null, 204);
      },
    );

    // Mounted last: `route()` takes the routes the sub-router has when it is called.
    return new Hono().route('/', router);
  });

/** Signs the caller in and authorizes the bytes through the file's record; 404 for anyone else. */
export const fileContentGuardRoutes: AppRouteContribution<Application> =
  defineRootRoutes((app) => {
    const database = app.container.resolve(databaseManagerToken);
    const authenticate = app.container.resolve(authenticationToken).required();
    const authorization = app.container
      .resolve(authorizationToken)
      .middleware();
    const router = new Hono<SupportEnv>();
    router.get(
      `${FILES_ACCESS_PATH}/:file`,
      authenticate,
      authorization,
      async (c, next) => {
        const match = /^([0-9a-f-]{36})(?:\.[a-z0-9]{1,32})?$/.exec(
          c.req.param('file') ?? '',
        );
        if (!match) return c.notFound();
        const connection = database.connection();
        const file = await connection.query
          .selectFrom(FILES_COLLECTION)
          .selectAll()
          .where('id', '=', match[1])
          .executeTakeFirst();
        if (
          !file ||
          !(await mayReadFile(
            connection,
            database,
            c.get('authz'),
            userIdOf(c),
            file,
          ))
        )
          return c.notFound();
        return next();
      },
    );
    // Mounted last: `route()` takes the routes the sub-router has when it is called.
    return new Hono().route('/', router);
  });
