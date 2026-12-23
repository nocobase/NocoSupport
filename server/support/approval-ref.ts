import type { DatabaseConnection } from '@nocobase/db';

/**
 * How an approvals plugin document names its ticket: `refKey` `ticket:<number>` (`server/support/approval-flow.ts`).
 * The number, not the id: the plugin shows a reference, and finds documents by it, only when it reads as
 * `<prefix>:<digits>`, and a ticket's id is not a number. Kept apart from the approval functions so the ticket modules
 * can read it without importing them.
 */
const TICKET_REF = /^ticket:([0-9]{1,15})$/u;

/** The `refKey` of a ticket's approvals, from the ticket's number. */
export function ticketRefKey(ticketNumber: number | string): string {
  return `ticket:${String(ticketNumber)}`;
}

/** The number of the ticket a `refKey` names, or null when it names none. */
export function ticketNumberOfRefKey(
  refKey: string | null | undefined,
): number | null {
  const match = refKey ? TICKET_REF.exec(refKey) : null;
  return match ? Number(match[1]) : null;
}

/** The `refKey` of each of these tickets' approvals, by ticket id; a ticket that is gone has none. */
export async function ticketRefKeys(
  connection: Pick<DatabaseConnection, 'query'>,
  ticketIds: readonly string[],
): Promise<Map<string, string>> {
  const refKeys = new Map<string, string>();
  if (ticketIds.length === 0) return refKeys;
  for (const row of await connection.query
    .selectFrom('tickets')
    .select(['id', 'number'])
    .where('id', 'in', [...ticketIds])
    .execute())
    refKeys.set(String(row.id), ticketRefKey(Number(row.number)));
  return refKeys;
}
