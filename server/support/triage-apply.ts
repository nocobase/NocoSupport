import { randomUUID } from 'node:crypto';

import type { DatabaseConnection } from '@nocobase/db';

import {
  recordTriageProposals,
  triageProposals,
  type TriageProposal,
} from './agent-runs.js';
import { slaSchedule } from './sla.js';
import { slaRecordOf } from './ticket-rows.js';
import { appendEntry, slaPolicyFor, updateTicketIf } from './tickets.js';
import type { Priority } from './values.js';

const str = (value: unknown): string =>
  typeof value === 'string' ? value : '';

/**
 * Carries a triage's result out on its ticket, as the agent's own doing: the tags it proposes are added and the
 * priority set, each written on the timeline as the agent's change with the run behind it, and recorded as what the
 * agent did itself (`sent`), which a person taking it back turns into a rejection (`settleSuggestionsOnUpdate`).
 * Nothing waits for a person: triage has no level that only proposes.
 *
 * It sets only what `triageProposals` leaves: nothing the ticket has, nothing a person took back, and no priority
 * once a person has set one. A finished ticket is left as it is, and so is one somebody changed while the triage was
 * being written: its next triage judges it afresh. Returns whether anything was carried out.
 */
export async function applyTriage(
  connection: DatabaseConnection,
  run: {
    readonly id: string;
    readonly ticketId: string;
    readonly sourceEntryId?: string | null;
  },
  result: {
    readonly tagIds: readonly string[];
    readonly priority: string;
    readonly reason: string;
  },
  now: Date,
): Promise<boolean> {
  const proposals = await triageProposals(connection, run, result);
  if (!proposals?.length) return false;
  const { ticketId } = run;
  const row = await connection
    .repository('tickets')
    .findOne({ filter: { id: ticketId } });
  if (!row || row.status === 'done') return false;

  const values: Record<string, unknown> = { updatedAt: now };
  const priority = proposals.find(
    (item): item is TriageProposal & { action: 'setPriority' } =>
      item.action === 'setPriority',
  );
  if (priority) {
    // The priority drives the SLA: its policy and schedule move with it, as when a person changes it.
    const service = await connection
      .repository('services')
      .findOne({ filter: { id: str(row.serviceId) } });
    if (!service) return false;
    const policy = slaPolicyFor(service, priority.value as Priority);
    Object.assign(values, {
      priority: priority.value,
      slaPolicy: policy,
      ...slaSchedule(policy, slaRecordOf(row)),
    });
  }
  if (
    !(await updateTicketIf(
      connection,
      ticketId,
      Number(row.lifecycleVersion),
      values,
    ))
  )
    return false;

  const added = proposals
    .filter((item) => item.action === 'addTag')
    .map((item) => item.value);
  const activity = {
    ticketId,
    at: now,
    type: 'activity',
    actorType: 'agent',
    actorId: null,
    agentRunId: run.id,
  } as const;
  if (added.length) {
    const before = (
      await connection.query
        .selectFrom('ticketTags')
        .select('tagId')
        .where('ticketId', '=', ticketId)
        .execute()
    ).map((tag) => str(tag.tagId));
    for (const tagId of added)
      await connection.query
        .insertInto('ticketTags')
        .values({ id: randomUUID(), ticketId, tagId, createdAt: now })
        .execute();
    await appendEntry(connection, {
      ...activity,
      action: 'tagsChanged',
      changes: [{ field: 'tagIds', from: before, to: [...before, ...added] }],
    });
  }
  if (priority)
    await appendEntry(connection, {
      ...activity,
      action: 'priorityChanged',
      changes: [
        { field: 'priority', from: str(row.priority), to: priority.value },
      ],
    });
  await recordTriageProposals(connection, run, proposals, result.reason, now);
  return true;
}
