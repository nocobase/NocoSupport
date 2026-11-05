import type { DatabaseConnection } from '@nocobase/db';
import { parameterIdentity } from '@nocobase/lifecycle';

import { TICKET_LIFECYCLE } from '../lifecycles/tickets.js';
import { LIFECYCLE_PARAMETER_SCOPE } from '../providers/lifecycles.js';
import { detachFiles } from './files.js';
import { unlinkTask } from './tasks.js';

type Row = Record<string, unknown>;

/**
 * Deletes a ticket and all that only makes sense with it, in the caller's transaction. Linked tasks stay, each saying on
 * its own timeline that it was unlinked. The files go back to their uploaders, to expire. The caller has already refused
 * a ticket with approvals, which are records of a decision and cannot lose their ticket.
 */
export async function deleteTicket(
  connection: DatabaseConnection,
  ticket: Row,
  actorId: string,
): Promise<void> {
  const id = String(ticket.id);
  const { query } = connection;
  const now = new Date();

  const links = await query
    .selectFrom('ticketTaskLinks')
    .innerJoin('tasks', 'tasks.id', 'ticketTaskLinks.taskId')
    .selectAll('tasks')
    .where('ticketTaskLinks.ticketId', '=', id)
    .execute();
  for (const task of links)
    await unlinkTask(connection, ticket, task, actorId, now);

  const entries = await query
    .selectFrom('ticketEntries')
    .select('id')
    .where('ticketId', '=', id)
    .execute();
  for (const entry of entries)
    await detachFiles(connection, 'ticketEntry', String(entry.id), []);
  await detachFiles(connection, 'ticket', id, []);

  for (const table of [
    'ticketEntries',
    'ticketNextResponses',
    'ticketTags',
    'ticketParticipants',
  ] as const)
    await query.deleteFrom(table).where('ticketId', '=', id).execute();

  for (const table of ['lifecycleEffectRuns', 'lifecycleTransitions'] as const)
    await query
      .deleteFrom(table)
      .where('lifecycle', '=', TICKET_LIFECYCLE)
      .where('recordId', '=', id)
      .execute();
  const key = parameterIdentity(
    LIFECYCLE_PARAMETER_SCOPE,
    TICKET_LIFECYCLE,
    id,
  );
  await query
    .deleteFrom('lifecycleParameterUsages')
    .where('recordKey', '=', key)
    .execute();
  await query
    .deleteFrom('lifecycleParameterSnapshots')
    .where('id', '=', key)
    .execute();

  await query.deleteFrom('tickets').where('id', '=', id).execute();
}
