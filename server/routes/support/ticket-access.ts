import type { AuthorizationContext } from '@nocobase/app-plugin-authorization/server';
import { ApiError } from '@nocobase/app-server/router';
import type { DatabaseManager, RepositoryPolicy } from '@nocobase/db';
import {
  LifecycleError,
  lifecycleErrorFields,
  type AvailableTransition,
  type LifecycleRuntime,
} from '@nocobase/lifecycle';

import { TICKET_LIFECYCLE } from '../../lifecycles/tickets.js';
import { TICKETS_RESOURCE } from '../../support/resources.js';
import {
  authorizeAction,
  notFound,
  readsEverything,
  SUPPORT_DOMAIN,
} from './shared.js';

export type TicketAction = 'view' | 'create' | 'handle' | 'assign' | 'delete';

/** The caller's policy on `tickets` for one business action, or undefined when it is denied. */
export async function ticketPolicy(
  authz: AuthorizationContext,
  action: TicketAction,
): Promise<RepositoryPolicy | undefined> {
  const result = await authorizeAction(
    authz,
    { resource: TICKETS_RESOURCE, action },
    ['tickets'],
  );
  return result.policies?.tickets;
}

/** Whether `action` reaches this ticket under the caller's grants and their data scope. */
export async function reachesTicket(
  database: DatabaseManager,
  authz: AuthorizationContext,
  action: TicketAction,
  ticketId: string,
): Promise<boolean> {
  const policy = await ticketPolicy(authz, action);
  if (!policy) return false;
  return database
    .repository('tickets')
    .withPolicy(policy)
    .exists({ filter: { id: ticketId } });
}

/**
 * Whether `policy` reaches a ticket the caller has just read (or whose absence does not matter): no query when the
 * policy reaches every ticket.
 */
export async function reachesTicketWith(
  database: DatabaseManager,
  policy: RepositoryPolicy | undefined,
  ticketId: string,
): Promise<boolean> {
  if (!policy) return false;
  if (readsEverything(policy)) return true;
  return database
    .repository('tickets')
    .withPolicy(policy)
    .exists({ filter: { id: ticketId } });
}

export const ticketNotFound = (id: string): ApiError =>
  notFound('TICKET_NOT_FOUND', `Ticket ${id} was not found.`);

export function denied(reason: string, message: string): ApiError {
  return new ApiError({
    status: 'PERMISSION_DENIED',
    reason,
    domain: SUPPORT_DOMAIN,
    message,
  });
}

export { ticketMerged } from '../../support/tickets.js';

export const handleDenied = (): ApiError =>
  denied('TICKET_HANDLE_DENIED', 'Handling this ticket is not allowed.');

/** A lifecycle refusal as the standard error body; anything else as it is. */
export function lifecycleApiError(
  error: unknown,
  inputField?: string,
  continuation = false,
): unknown {
  if (!(error instanceof LifecycleError)) return error;
  const fields = lifecycleErrorFields(error, {
    ...(inputField ? { inputField } : {}),
    ...(continuation ? { continuation } : {}),
  });
  return fields ? new ApiError({ ...fields, domain: SUPPORT_DOMAIN }) : error;
}

/**
 * What the caller may do to a record's status now. The guards decide business rules; without `handle` on the record
 * every transition also carries a permission blocker, so the page and the fire route agree.
 */
export async function availableTransitionsOf(
  runtime: LifecycleRuntime,
  lifecycle: string,
  recordId: string,
  actorId: string,
  canHandle: boolean,
  deniedCode: string,
): Promise<AvailableTransition[]> {
  const available = await runtime.available(lifecycle, recordId, {
    id: actorId,
  });
  if (canHandle) return available;
  return available.map((transition) => ({
    ...transition,
    allowed: false,
    blockers: [
      ...transition.blockers,
      {
        source: 'guard',
        kind: 'permission',
        code: deniedCode,
        message: 'Only someone who handles this record can change its status.',
      },
    ],
  }));
}

/** What the caller may do to the ticket's status now. */
export function availableTransitions(
  runtime: LifecycleRuntime,
  ticketId: string,
  actorId: string,
  canHandle: boolean,
): Promise<AvailableTransition[]> {
  return availableTransitionsOf(
    runtime,
    TICKET_LIFECYCLE,
    ticketId,
    actorId,
    canHandle,
    'TICKET_HANDLE_DENIED',
  );
}

/** The ticket if `authz` may view it, as anything outside a request also has to ask. */
export async function viewableTicket(
  database: DatabaseManager,
  authz: AuthorizationContext,
  ticketId: string,
): Promise<Record<string, unknown> | null> {
  const policy = await ticketPolicy(authz, 'view');
  if (!policy) return null;
  const row = await database
    .connection()
    .repository('tickets')
    .withPolicy(policy)
    .findOne({ filter: { id: ticketId } });
  return row ?? null;
}

/** Whether `authz` may work on this ticket, for what writes to it outside a route. */
export function handleTicketAllowed(
  database: DatabaseManager,
  authz: AuthorizationContext,
  ticketId: string,
): Promise<boolean> {
  return reachesTicket(database, authz, 'handle', ticketId);
}
