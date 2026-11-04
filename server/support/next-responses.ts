// The rounds of a ticket's next response target that have ended. The round running now lives on the ticket itself.

import { randomUUID } from 'node:crypto';

import type { DatabaseConnection } from '@nocobase/db';

import { type NextResponseRounds, slaSchedule } from './sla.js';
import { slaPolicyOfRow, slaRecordOf, toDate } from './ticket-rows.js';

/**
 * Ends the round a ticket has running, if any, as it stood in `row` before the change that ends it: a reply, or
 * completion, which counts a response still owed as given. Writes nothing when no target holds it.
 */
export async function recordEndedNextResponse(
  connection: DatabaseConnection,
  row: Record<string, unknown>,
  now: Date,
): Promise<void> {
  const record = slaRecordOf(row);
  if (!record.nextResponseStartedAt) return;
  const { nextResponseDueAt: due } = slaSchedule(slaPolicyOfRow(row), record);
  if (!due) return;
  await connection.query
    .insertInto('ticketNextResponses')
    .values({
      id: randomUUID(),
      ticketId: String(row.id),
      startedAt: record.nextResponseStartedAt,
      dueAt: due,
      endedAt: now,
      late: now > due,
    })
    .execute();
}

/** How the ended rounds of a ticket went; null when none has ended. */
export async function nextResponseRoundsOf(
  connection: DatabaseConnection,
  ticketId: string,
): Promise<NextResponseRounds | null> {
  const rows = await connection.query
    .selectFrom('ticketNextResponses')
    .select(['endedAt', 'late'])
    .where('ticketId', '=', ticketId)
    .execute();
  let lastAt: Date | null = null;
  let late = 0;
  for (const row of rows) {
    if (row.late) late += 1;
    const at = toDate(row.endedAt);
    if (at && (!lastAt || at > lastAt)) lastAt = at;
  }
  return lastAt ? { total: rows.length, late, lastAt } : null;
}
