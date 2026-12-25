// What the approvals pages read of the approvals plugin's documents (`.agents/rules/approvals.md`): the plugin runs the
// approval and owns its tables, permissions and writes; this reads the support approval's documents for the list, a
// ticket's card and an approval's page, each with the facts of its ticket the plugin knows nothing about.

import type { DatabaseConnection } from '@nocobase/db';

import { SUPPORT_APPROVAL_KEY } from './approval-flow.js';
import { ticketNumberOfRefKey, ticketRefKey } from './approval-ref.js';
import {
  companyLogos,
  filesRuntime,
  type FileView,
  PREVIEWABLE,
  servedMimeType,
} from './files.js';
import { byIds, str, userNames, type Named } from './records.js';
import { parseJson, toDate } from './ticket-rows.js';
import {
  type CompanyRef,
  substatusesById,
  type SubstatusView,
} from './tickets.js';
import type { TicketState } from './values.js';

type Row = Record<string, unknown>;

/** The statuses of a document of the approvals plugin. */
export const APPROVAL_STATES = [
  'draft',
  'running',
  'returned',
  'approved',
  'rejected',
  'withdrawn',
  'terminated',
] as const;
export type ApprovalState = (typeof APPROVAL_STATES)[number];
export const APPROVAL_VIEWS = ['approver', 'mine', 'all'] as const;
export type ApprovalView = (typeof APPROVAL_VIEWS)[number];
export const APPROVAL_SORTS = ['updatedAt', 'number', 'status'] as const;
/** The items of the support approval (`approvals/support-request/model.json`). */
export const APPROVAL_ITEMS = [
  'refund',
  'discount',
  'extendService',
  'outOfScope',
  'other',
] as const;

const iso = (value: unknown): string | null =>
  toDate(value)?.toISOString() ?? null;
const text = (value: unknown): string | null =>
  value === null || value === undefined || value === '' ? null : str(value);

export interface ApprovalSummaryView {
  readonly id: string;
  readonly number: number;
  readonly status: ApprovalState;
  /** Returned because its applicant withdrew it, not because an approver sent it back. */
  readonly withdrawnToRevise: boolean;
  /** The item's key; null on a draft that has none yet. */
  readonly item: string | null;
  readonly ticket: {
    readonly id: string;
    readonly number: number;
    readonly title: string;
    readonly owner: Named | null;
    readonly company: CompanyRef | null;
  } | null;
  /** Two decimals as text. */
  readonly amount: string | null;
  readonly applicant: Named | null;
  /** Who decided it; while it runs, everyone it waits on, any of whom may decide. */
  readonly approvers: readonly Named[];
  readonly submittedAt: string | null;
  readonly decidedAt: string | null;
  readonly statusChangedAt: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ApprovalListQuery {
  readonly view: ApprovalView;
  readonly status?: ApprovalState;
  readonly item?: string;
  readonly q?: string;
  readonly page: number;
  readonly pageSize: number;
  readonly sort: (typeof APPROVAL_SORTS)[number];
  readonly order: 'asc' | 'desc';
}

function listed(
  connection: DatabaseConnection,
  userId: string,
  { view, status, item, q }: ApprovalListQuery,
) {
  let query = connection.query
    .selectFrom('approvalFlowDocuments as document')
    .where('document.approvalKey', '=', SUPPORT_APPROVAL_KEY);
  if (view === 'mine') query = query.where('document.applicantId', '=', userId);
  // A draft is its applicant's alone, as the plugin has it.
  else
    query = query.where((eb) =>
      eb.or([
        eb('document.status', '!=', 'draft'),
        eb('document.applicantId', '=', userId),
      ]),
    );
  // On someone's list by a task: one they are to decide, or one they acted on; never a copy.
  if (view === 'approver')
    query = query.where((eb) =>
      eb.exists(
        eb
          .selectFrom('approvalFlowTasks as task')
          .select('task.id')
          .whereRef('task.runId', '=', 'document.runId')
          .where('task.assigneeId', '=', userId)
          .where('task.kind', '!=', 'cc')
          .where((own) =>
            own.or([
              own('task.status', 'in', ['pending', 'waiting']),
              own('task.actedAt', 'is not', null),
            ]),
          ),
      ),
    );
  if (status) query = query.where('document.status', '=', status);
  // The values are one JSON text, written without spaces.
  if (item) query = query.where('document.data', 'like', `%"item":"${item}"%`);
  const words = q?.trim();
  if (words) {
    const approval = /^(?:A-?)?(\d{1,9})$/iu.exec(words);
    const ticket = /^#?(\d{1,9})$/u.exec(words);
    query = query.where((eb) =>
      eb.or([
        // Lower-cased on both sides: LIKE ignores case on SQLite and MySQL but not on PostgreSQL.
        eb.fn.escapedLike(
          eb.fn.lower('document.title'),
          eb.val(`%${words.toLowerCase().replace(/[!%_]/gu, '!$&')}%`),
        ),
        ...(approval ? [eb('document.id', '=', Number(approval[1]))] : []),
        ...(ticket
          ? [eb('document.refKey', '=', ticketRefKey(Number(ticket[1])))]
          : []),
      ]),
    );
  }
  return query;
}

/**
 * The first `limit` ids by when each last moved: its last step, or for a draft, which has had none, its last save. The
 * plugin keeps the two in different columns, so each kind is read in order and the two are merged.
 */
async function lastMoved(
  connection: DatabaseConnection,
  userId: string,
  query: ApprovalListQuery,
  limit: number,
): Promise<string[]> {
  const read = async (column: 'statusChangedAt' | 'updatedAt') => {
    const rows = await listed(connection, userId, query)
      .select(['document.id', `document.${column}`])
      .where(
        'document.statusChangedAt',
        column === 'updatedAt' ? 'is' : 'is not',
        null,
      )
      .orderBy(`document.${column}`, query.order)
      .orderBy('document.id', query.order)
      .limit(limit)
      .execute();
    return rows.map((row) => ({
      id: str(row.id),
      at: iso(row[column]) ?? '',
    }));
  };
  const [moved, drafts] = await Promise.all([
    read('statusChangedAt'),
    read('updatedAt'),
  ]);
  const sign = query.order === 'asc' ? 1 : -1;
  return [...moved, ...drafts]
    .sort(
      (a, b) =>
        sign * (a.at.localeCompare(b.at) || Number(a.id) - Number(b.id)),
    )
    .slice(0, limit)
    .map((row) => row.id);
}

/** A page of the support approval's documents, and how many there are. */
export async function listApprovals(
  connection: DatabaseConnection,
  userId: string,
  query: ApprovalListQuery,
  countOnly = false,
): Promise<{ data: ApprovalSummaryView[]; total: number }> {
  const counted = await listed(connection, userId, query)
    .select((eb) => [eb.fn.countAll().as('total')])
    .executeTakeFirst();
  const total = Number(counted?.total ?? 0);
  if (countOnly || total === 0) return { data: [], total };
  const { order, page, pageSize } = query;
  const start = (page - 1) * pageSize;
  let ids: string[];
  if (query.sort === 'updatedAt') {
    ids = (await lastMoved(connection, userId, query, start + pageSize)).slice(
      start,
    );
  } else {
    const rows = await listed(connection, userId, query)
      .select('document.id')
      .orderBy(
        query.sort === 'status' ? 'document.status' : 'document.id',
        order,
      )
      .orderBy('document.id', query.sort === 'status' ? 'desc' : order)
      .limit(pageSize)
      .offset(start)
      .execute();
    ids = rows.map((row) => str(row.id));
  }
  return {
    data: (await approvalRecords(connection, ids)).map(
      (record) => record.summary,
    ),
    total,
  };
}

/** One approval as its rows say: its summary, and what only its page or a ticket's card shows. */
export interface ApprovalRecord {
  readonly summary: ApprovalSummaryView;
  readonly description: string | null;
  readonly decisionComment: string | null;
  readonly ticketStatus: {
    readonly status: TicketState;
    readonly substatus: SubstatusView | null;
    readonly updatedAt: string;
  } | null;
}

/** The approvals with these ids, in their order; one that is gone is left out. Checks no permission. */
export async function approvalRecords(
  connection: DatabaseConnection,
  ids: readonly string[],
): Promise<ApprovalRecord[]> {
  if (!ids.length) return [];
  const documents = await connection.query
    .selectFrom('approvalFlowDocuments')
    .selectAll()
    .where('id', 'in', ids.map(Number))
    .execute();
  const runIds = documents.flatMap((row) =>
    row.runId === null || row.runId === undefined ? [] : [Number(row.runId)],
  );
  const numbers = documents.flatMap((row) => {
    const number = ticketNumberOfRefKey(text(row.refKey));
    return number === null ? [] : [number];
  });
  const [runRows, taskRows, ticketRows] = await Promise.all([
    runIds.length
      ? connection.query
          .selectFrom('approvalFlowRuns')
          .select(['id', 'startedAt', 'endedAt', 'revisionCause'])
          .where('id', 'in', runIds)
          .execute()
      : [],
    runIds.length
      ? connection.query
          .selectFrom('approvalFlowTasks')
          .select(['id', 'runId', 'assigneeId', 'status', 'comment', 'actedAt'])
          .where('runId', 'in', runIds)
          .where('kind', '!=', 'cc')
          .orderBy('id', 'asc')
          .execute()
      : [],
    numbers.length
      ? connection.query
          .selectFrom('tickets')
          .select([
            'id',
            'number',
            'title',
            'ownerId',
            'companyId',
            'status',
            'substatusId',
            'updatedAt',
          ])
          .where('number', 'in', numbers)
          .execute()
      : [],
  ]);
  const runs = new Map<string, Row>(runRows.map((row) => [str(row.id), row]));
  const tasks = new Map<string, Row[]>();
  for (const task of taskRows as Row[]) {
    const list = tasks.get(str(task.runId)) ?? [];
    list.push(task);
    tasks.set(str(task.runId), list);
  }
  const tickets = new Map<number, Row>(
    ticketRows.map((row) => [Number(row.number), row]),
  );
  const [people, companies, substatuses] = await Promise.all([
    userNames(connection, [
      ...documents.map((row) => row.applicantId),
      ...taskRows.map((row) => row.assigneeId),
      ...ticketRows.map((row) => row.ownerId),
    ]),
    byIds(
      connection,
      'companies',
      ['id', 'name', 'shortName', 'logoFileId'],
      ticketRows.map((row) => row.companyId),
    ),
    substatusesById(
      connection,
      ticketRows.map((row) => row.substatusId),
    ),
  ]);
  const logos = await companyLogos(connection, [...companies.values()]);
  const byId = new Map<string, ApprovalRecord>();
  for (const row of documents as Row[]) {
    const values = parseJson<Row>(row.data) ?? {};
    const status = str(row.status) as ApprovalState;
    const run = runs.get(str(row.runId));
    const own = tasks.get(str(row.runId)) ?? [];
    const acted = own.filter((task) => task.actedAt).at(-1);
    const waiting = own.filter((task) => task.status === 'pending');
    const decided = status === 'approved' || status === 'rejected';
    const withdrawnToRevise =
      status === 'returned' && run?.revisionCause === 'withdraw';
    const ticketNumber = ticketNumberOfRefKey(text(row.refKey));
    const ticket =
      ticketNumber === null ? undefined : tickets.get(ticketNumber);
    const company = ticket ? companies.get(str(ticket.companyId)) : undefined;
    const createdAt = iso(row.createdAt) ?? '';
    const updatedAt = iso(row.updatedAt) ?? createdAt;
    const statusChangedAt = iso(row.statusChangedAt) ?? createdAt;
    const amount = values.amount;
    byId.set(str(row.id), {
      summary: {
        id: str(row.id),
        number: Number(row.id),
        status,
        withdrawnToRevise,
        item: text(values.item),
        ticket: ticket
          ? {
              id: str(ticket.id),
              number: Number(ticket.number),
              title: str(ticket.title),
              owner: people.get(str(ticket.ownerId)) ?? null,
              company: company
                ? {
                    id: str(company.id),
                    name: str(company.name),
                    shortName: text(company.shortName),
                    logo: logos.get(str(company.id)) ?? null,
                  }
                : null,
            }
          : null,
        amount:
          text(amount) === null || Number.isNaN(Number(amount))
            ? null
            : Number(amount).toFixed(2),
        applicant: people.get(str(row.applicantId)) ?? null,
        approvers: (status === 'running' ? waiting : acted ? [acted] : [])
          .map((task) => people.get(str(task.assigneeId)))
          .filter((person): person is Named => person !== undefined),
        submittedAt: iso(run?.startedAt),
        decidedAt: decided ? (iso(run?.endedAt) ?? statusChangedAt) : null,
        statusChangedAt,
        createdAt,
        updatedAt: statusChangedAt > updatedAt ? statusChangedAt : updatedAt,
      },
      description: text(values.description),
      decisionComment:
        decided || (status === 'returned' && !withdrawnToRevise)
          ? text(acted?.comment)
          : null,
      ticketStatus: ticket
        ? {
            status: str(ticket.status) as TicketState,
            substatus: substatuses.get(str(ticket.substatusId)) ?? null,
            updatedAt: iso(ticket.updatedAt) ?? '',
          }
        : null,
    });
  }
  return ids.flatMap((id) => byId.get(id) ?? []);
}

/** The plugin's reference to one of a document's files, as its values hold it. */
interface AttachmentReference {
  readonly fileId: string;
  readonly filename: string;
  readonly mimeType: string;
  readonly size: number;
}

/** A document's files as every record's files are answered; the plugin serves their bytes to who may see the document. */
export function approvalFiles(
  documentId: string,
  attachments: unknown,
  at: string,
): FileView[] {
  if (!Array.isArray(attachments)) return [];
  const base = (filesRuntime.current?.basePath ?? '').replace(/\/$/u, '');
  return (attachments as AttachmentReference[]).map((file) => {
    const dot = file.filename.lastIndexOf('.');
    const ext = dot > 0 ? file.filename.slice(dot + 1).toLowerCase() : '';
    return {
      id: file.fileId,
      filename: file.filename,
      ext,
      mimeType: servedMimeType(ext),
      size: Number(file.size),
      createdAt: at,
      updatedAt: at,
      contentUrl: `${base}/api/approvalFlows/documents/${encodeURIComponent(documentId)}/files/${encodeURIComponent(file.fileId)}`,
      inline: ext in PREVIEWABLE,
    };
  });
}

/**
 * `viewer` as they may read one document: a draft is its applicant's alone, so on another person's the plugin is told
 * they hold none of its permissions over all documents, and refuses them as anyone who takes no part.
 */
export async function draftReader<
  T extends { id: string; canView?: boolean; canManage?: boolean },
>(connection: DatabaseConnection, documentId: string, viewer: T): Promise<T> {
  if (!viewer.canView && !viewer.canManage) return viewer;
  const document = await connection.query
    .selectFrom('approvalFlowDocuments')
    .select(['status', 'applicantId'])
    .where('id', '=', Number(documentId))
    .executeTakeFirst();
  return document?.status === 'draft' && document.applicantId !== viewer.id
    ? { ...viewer, canView: false, canManage: false }
    : viewer;
}

/** The ids of a ticket's approvals, the newest first: everyone's submitted ones, and the reader's own drafts. */
export async function ticketApprovalIds(
  connection: DatabaseConnection,
  ticketNumber: number,
  userId: string,
): Promise<string[]> {
  const rows = await connection.query
    .selectFrom('approvalFlowDocuments')
    .select('id')
    .where('approvalKey', '=', SUPPORT_APPROVAL_KEY)
    .where('refKey', '=', ticketRefKey(ticketNumber))
    .where((eb) =>
      eb.or([eb('status', '!=', 'draft'), eb('applicantId', '=', userId)]),
    )
    .orderBy('id', 'desc')
    .execute();
  return rows.map((row) => str(row.id));
}
