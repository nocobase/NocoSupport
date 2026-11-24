import { ApiError } from '@nocobase/app-server/router';
import type { DatabaseConnection } from '@nocobase/db';
import { parameterIdentity } from '@nocobase/lifecycle';

import { TICKET_LIFECYCLE } from '../lifecycles/tickets.js';
import { LIFECYCLE_PARAMETER_SCOPE } from '../providers/lifecycles.js';
import { IN_GROUP, queueGroupBrief } from './agent-runs.js';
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
  await query
    .deleteFrom('supportReplyReviews')
    .where('ticketId', '=', id)
    .execute();
  // The groups it stands in, read before its places go: each is one ticket fewer once they have.
  const stoodIn = await query
    .selectFrom('supportAgentSuggestions')
    .select('value')
    .where('action', '=', 'linkTask')
    .where('ticketId', '=', id)
    .where('status', 'in', [...IN_GROUP])
    .execute();
  await query
    .deleteFrom('supportAgentSuggestions')
    .where('ticketId', '=', id)
    .execute();
  for (const groupId of new Set(stoodIn.map((row) => String(row.value)))) {
    const rest = await query
      .selectFrom('supportAgentSuggestions')
      .select(['id', 'status'])
      .where('action', '=', 'linkTask')
      .where('value', '=', groupId)
      .execute();
    const standing = rest.filter((row) => row.status !== 'rejected');
    // One ticket left and nothing a person said of the group: it is no group, as when a look takes its ticket out.
    if (standing.length <= 1 && standing.length === rest.length) {
      await query
        .deleteFrom('supportAgentSuggestions')
        .where('action', '=', 'linkTask')
        .where('value', '=', groupId)
        .execute();
      await query
        .deleteFrom('supportAgentGroups')
        .where('id', '=', groupId)
        .execute();
    }
    // The others stay together: what they share is written again, which is also when the group last changed.
    else await queueGroupBrief(connection, groupId, now, actorId);
  }
  await query
    .deleteFrom('supportTranslations')
    .where('ticketId', '=', id)
    .execute();
  await query
    .deleteFrom('supportAgentRuns')
    .where('ticketId', '=', id)
    .execute();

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

  await query.deleteFrom('tickets').where('id', '=', id).execute();
}
