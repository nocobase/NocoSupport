import type { AuthorizationContext } from '@nocobase/app-plugin-authorization/server';
import { ApiError } from '@nocobase/app-server/router';
import type { DatabaseConnection, DatabaseManager } from '@nocobase/db';

import { SUPPORT_DOMAIN } from '../routes/support/shared.js';
import { reachesTicket } from '../routes/support/ticket-access.js';
import { ticketNumberOfRefKey } from './approval-ref.js';
import { appendEntry } from './tickets.js';

/**
 * Support's business approval is the approvals plugin's (`@nocobase/app-plugin-approvals`), delivered from
 * `approvals/support-request/`. Each document belongs to one ticket, named by its `refKey` (`ticket:<number>`), which the
 * ticket page sets when it starts one. The package's hooks call the two functions below, registered by
 * `server/providers/approvals.ts`, inside the approval's transaction (`.agents/rules/approvals.md`).
 */
export const SUPPORT_APPROVAL_KEY = 'support-request';

export { ticketNumberOfRefKey, ticketRefKey } from './approval-ref.js';

export interface ApprovalTicket {
  readonly id: string;
  readonly number: number;
  readonly title: string;
  /** A merged ticket is read only: no approval starts on it (`TICKET_MERGED` before the plugin). */
  readonly merged: boolean;
}

/**
 * The ticket an approval is started on: its number and title, which the document keeps as read-only fields, and
 * whether it was merged. Null when the `refKey` names no ticket or the ticket is gone. It reads on the approval's own
 * connection and checks no grant: on SQLite the approval's transaction holds the only connection, which the grant
 * reads would wait for. Who may name the ticket is checked before the transaction, by `assertApprovalTicket`.
 */
export async function approvalTicket(
  connection: Pick<DatabaseConnection, 'repository'>,
  refKey: string | null,
): Promise<ApprovalTicket | null> {
  const ticketNumber = ticketNumberOfRefKey(refKey);
  if (ticketNumber === null) return null;
  const row = await connection
    .repository('tickets')
    .findOne({ filter: { number: ticketNumber } });
  if (!row) return null;
  const { id, title } = row;
  return {
    id: typeof id === 'string' || typeof id === 'number' ? String(id) : '',
    number: ticketNumber,
    title: typeof title === 'string' ? title : '',
    merged: Boolean(row.mergedIntoId),
  };
}

/**
 * Before a business approval is created, outside its transaction (`server/overrides/@nocobase/app-plugin-approvals/
 * routes/center/create-document.ts`): its `refKey` names a ticket the creator may handle and that was not merged:
 * the approval is work on the ticket, which makes them one of its participants. The
 * plugin's start page sets no `refKey`; the `beforeStart` hook refuses such a document when it is submitted.
 */
export async function assertApprovalTicket(
  database: DatabaseManager,
  authz: AuthorizationContext,
  refKey: string | undefined,
): Promise<void> {
  if (refKey === undefined) return;
  const ticket = await approvalTicket(database, refKey);
  if (!ticket || !(await reachesTicket(database, authz, 'handle', ticket.id)))
    throw new ApiError({
      status: 'NOT_FOUND',
      reason: 'TICKET_NOT_FOUND',
      domain: SUPPORT_DOMAIN,
      message: 'The approval names no ticket you may handle.',
    });
  if (ticket.merged)
    throw new ApiError({
      status: 'FAILED_PRECONDITION',
      reason: 'TICKET_MERGED',
      domain: SUPPORT_DOMAIN,
      message: 'The ticket was merged into another; start the approval there.',
    });
}

/** What happened to an approval, as its ticket's timeline says it. */
export const APPROVAL_EVENTS = {
  submitted: 'approvalSubmitted',
  approved: 'approvalApproved',
  rejected: 'approvalRejected',
  withdrawn: 'approvalWithdrawn',
  terminated: 'approvalWithdrawn',
} as const;
export type ApprovalEvent = keyof typeof APPROVAL_EVENTS;

export interface ApprovalRecordInput {
  readonly refKey: string | null;
  readonly event: ApprovalEvent;
  readonly documentId: string;
  readonly item: string | null;
  readonly amount: number | string | null;
  readonly comment: string | null;
  /** Who acted; null for the system. */
  readonly actorId: string | null;
  readonly at: Date;
}

/**
 * Writes what happened to an approval on its ticket's timeline, which also makes whoever acted a participant and moves
 * the ticket up its lists (`appendEntry`). The entry keeps the approval's number, item and amount as text, readable
 * after any later change; a decision keeps its comment, which a draft reply reads (`draft-settled.ts`).
 */
export async function recordApprovalOnTicket(
  connection: DatabaseConnection,
  input: ApprovalRecordInput,
): Promise<boolean> {
  const ticketNumber = ticketNumberOfRefKey(input.refKey);
  if (ticketNumber === null) return false;
  const ticket = await connection.query
    .selectFrom('tickets')
    .select('id')
    .where('number', '=', ticketNumber)
    .executeTakeFirst();
  if (!ticket) return false;
  const ticketId = String(ticket.id);
  const amount =
    input.amount === null || input.amount === '' ? null : Number(input.amount);
  await appendEntry(connection, {
    ticketId,
    at: input.at,
    type: 'activity',
    actorType: input.actorId ? 'person' : 'system',
    actorId: input.actorId,
    action: APPROVAL_EVENTS[input.event],
    changes: [
      { field: 'approvalId', from: null, to: input.documentId },
      { field: 'approvalNumber', from: null, to: input.documentId },
      { field: 'approvalItemKey', from: null, to: input.item },
      {
        field: 'amount',
        from: null,
        to: amount === null || Number.isNaN(amount) ? null : amount.toFixed(2),
      },
      ...(input.event === 'approved' || input.event === 'rejected'
        ? [{ field: 'comment', from: null, to: input.comment }]
        : []),
    ],
  });
  await connection.query
    .updateTable('tickets')
    .set({ updatedAt: input.at })
    .where('id', '=', ticketId)
    .execute();
  return true;
}

/** What opening the approval needs of the plugin's definitions service (`approvalDefinitionsServiceToken`). */
export interface SupportApprovalDefinitions {
  flow(
    key: string,
  ): Promise<{ readonly currentVersionId: string | number | null } | undefined>;
  activate(key: string, versionId: string | number): Promise<void>;
}

/**
 * Opens the business approval for submissions the first time the application starts with it, as the approvals plugin
 * imports it closed (`approvals/support-request/`). The plugin keeps a settings row per approval whose revision is 0
 * until submissions are opened or closed for the first time, by anyone; so this acts only while that revision is 0,
 * and never reopens an approval an administrator has closed. Activating the current version also opens submissions.
 * Answers whether it opened them.
 */
export async function openSupportApprovalOnce(
  connection: DatabaseConnection,
  definitions: SupportApprovalDefinitions,
  key: string = SUPPORT_APPROVAL_KEY,
): Promise<boolean> {
  const flow = await definitions.flow(key);
  if (!flow?.currentVersionId) return false;
  const settings = await connection
    .repository('approvalFlowSettings')
    .findOne({ filter: { key } });
  if (settings && (settings.enabled || Number(settings.revision) !== 0)) {
    return false;
  }
  await definitions.activate(key, flow.currentVersionId);
  return true;
}

/** What using a newer import needs of the plugin's management service (`approvalManagementToken`). */
export interface SupportApprovalManagement {
  versions(
    key: string,
    page: number,
    pageSize: number,
  ): Promise<{
    readonly data: readonly {
      readonly no: number;
      readonly revision: number;
      readonly source: string;
      readonly state: string;
      readonly current: boolean;
    }[];
  }>;
  activate(
    actor: { readonly id: string; readonly canCode: boolean },
    key: string,
    no: number,
    expectedRevision: number,
    enableFlow?: boolean,
  ): Promise<unknown>;
}

/**
 * Uses the newest version the plugin imported from `approvals/support-request/` at startup, when it is newer than the
 * one in use: the repository's files are what this application ships, so a deploy that changes them changes the
 * approval, where the plugin would leave the import waiting for an administrator. It never opens or closes
 * submissions (`enableFlow` false), so an approval an administrator closed stays closed. Answers the version number it
 * used, or null.
 */
export async function activateNewestSupportApprovalImport(
  management: SupportApprovalManagement,
  key: string = SUPPORT_APPROVAL_KEY,
): Promise<number | null> {
  const { data } = await management.versions(key, 1, 100);
  const inUse = data.find((version) => version.current)?.no ?? 0;
  const newest = data
    .filter(
      (version) =>
        version.source === 'import' &&
        version.state === 'pendingActivation' &&
        version.no > inUse,
    )
    .sort((a, b) => b.no - a.no)[0];
  if (!newest) return null;
  await management.activate(
    { id: 'system', canCode: false },
    key,
    newest.no,
    newest.revision,
    false,
  );
  return newest.no;
}
