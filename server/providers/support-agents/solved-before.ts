// How tickets reporting the same problem were answered: what a draft is shown besides the knowledge base, so a reply
// that settled the problem for one customer is there to draw on for the next. The same problem is what grouping found
// (the groups a ticket stands in, as its card shows them); a ticket counts once it is done, and what is shown of it is
// the team's last reply to its customer. Read as whoever asked for the draft, under their own grants.

import type { AuthorizationContext } from '@nocobase/app-plugin-authorization/server';
import type { DatabaseConnection } from '@nocobase/db';

import { ticketPolicy } from '../../routes/support/ticket-access.js';
import { IN_GROUP, type AgentAction } from '../../support/agent-runs.js';

/** How many solved tickets a draft is shown, the latest first. */
const MOST_SOLVED = 3;

/** How much of each one's reply it is shown. */
const REPLY_CHARACTERS = 1500;

export interface SolvedTicket {
  readonly id: string;
  readonly number: number;
  /** The team's last reply on it, cut to a length. */
  readonly reply: string;
}

const str = (value: unknown): string =>
  typeof value === 'string' ? value : '';

/**
 * The done tickets that stand in a group with this one and that the reader may see, each with the last reply its
 * customer was sent, latest ticket first. None without a reader, a group, or such a ticket.
 */
export async function solvedBefore(
  connection: DatabaseConnection,
  ticketId: string,
  authz: AuthorizationContext | null,
): Promise<readonly SolvedTicket[]> {
  if (!authz) return [];
  const groups = await connection.query
    .selectFrom('supportAgentSuggestions')
    .select('value')
    .where('ticketId', '=', ticketId)
    .where('action', '=', 'linkTask' satisfies AgentAction)
    .where('status', 'in', [...IN_GROUP])
    .execute();
  if (!groups.length) return [];
  const members = await connection.query
    .selectFrom('supportAgentSuggestions')
    .select('ticketId')
    .where('action', '=', 'linkTask' satisfies AgentAction)
    .where('status', 'in', [...IN_GROUP])
    .where('ticketId', '!=', ticketId)
    .where(
      'value',
      'in',
      groups.map((group) => str(group.value)),
    )
    .execute();
  const ids = [...new Set(members.map((member) => str(member.ticketId)))];
  const policy = await ticketPolicy(authz, 'view');
  if (!ids.length || !policy) return [];
  const seen = (await connection
    .repository('tickets')
    .withPolicy(policy)
    .findMany({
      filter: (f) =>
        f.and([
          f.or(ids.map((id) => f.string('id').eq(id))),
          f.string('status').eq('done'),
        ]),
      sort: (sort) => sort.field('number').desc(),
    })) as readonly Record<string, unknown>[];
  const solved: SolvedTicket[] = [];
  for (const ticket of seen) {
    if (solved.length >= MOST_SOLVED) break;
    const reply = await connection.query
      .selectFrom('ticketEntries')
      .select('content')
      .where('ticketId', '=', str(ticket.id))
      .where('type', '=', 'reply')
      .orderBy('id', 'desc')
      .limit(1)
      .executeTakeFirst();
    const text = str(reply?.content).trim();
    if (!text) continue;
    solved.push({
      id: str(ticket.id),
      number: Number(ticket.number),
      reply: text.slice(0, REPLY_CHARACTERS),
    });
  }
  return solved;
}
