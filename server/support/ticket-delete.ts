import { ApiError } from '@nocobase/app-server/router';
import type { DatabaseConnection } from '@nocobase/db';
import { parameterIdentity } from '@nocobase/lifecycle';

import { TICKET_LIFECYCLE } from '../lifecycles/tickets.js';
import { LIFECYCLE_PARAMETER_SCOPE } from '../providers/lifecycles.js';
import { leaveGroups } from './agent-runs.js';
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
  if (
    await connection
      .repository('tickets')
      .exists({ filter: { mergedIntoId: id } })
  )
    throw new ApiError({
      status: 'FAILED_PRECONDITION',
      reason: 'TICKET_HAS_MERGED_TICKETS',
      domain: 'support',
      message:
        'This ticket is the destination of a merge and must remain traceable.',
    });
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

  await query
    .deleteFrom('portalTicketReads')
    .where('ticketId', '=', id)
    .execute();
  await query
    .deleteFrom('supportAssistantSessions')
    .where('ticketId', '=', id)
    .execute();
  await query
    .deleteFrom('supportKnowledgeGaps')
    .where('ticketId', '=', id)
    .execute();
  // Out of its groups first, which says what each is left with; then whatever else was suggested on it.
  await leaveGroups(connection, id, now, actorId);
  await query
    .deleteFrom('supportAgentSuggestions')
    .where('ticketId', '=', id)
    .execute();
  // Only a maybeSame suggestion on another ticket uses its value as a ticket id.
  await connection.repository('supportAgentSuggestions').deleteMany({
    filter: { action: 'maybeSame', value: id },
  });
  await query
    .deleteFrom('supportTranslations')
    .where('ticketId', '=', id)
    .execute();
  await query
    .deleteFrom('supportTextTranslations')
    .where('ticketId', '=', id)
    .execute();
  await query
    .deleteFrom('supportAgentRuns')
    .where('ticketId', '=', id)
    .execute();

  for (const table of [
    'messagingThreads',
    'messagingInbound',
    'messagingOutbound',
  ])
    await connection.repository(table).deleteMany({
      filter: { subjectType: 'ticket', subjectId: id },
    });
  await connection.repository('supportFormRequests').updateMany({
    filter: { ticketId: id },
    values: { ticketId: null },
  });

  // Preserve deduplication tombstones after ticket deletion.
  await connection.repository('supportMailMessages').updateMany({
    filter: { ticketId: id },
    values: {
      ticketId: null,
      entryId: null,
      state: 'ignored',
      reason: 'MAIL_TICKET_DELETED',
    },
  });
  for (const table of [
    'supportMailDeliveries',
    'supportMailFollowers',
    'supportMailThreads',
  ])
    await connection.repository(table).deleteMany({ filter: { ticketId: id } });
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

  await connection.repository('tickets').deleteOne({ filter: { id } });
}
