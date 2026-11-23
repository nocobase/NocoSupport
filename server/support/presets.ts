// The preset workflows' server logic that sits outside a single lifecycle transition: reading what the tickets
// lifecycle's parameters are set to now, which is what a new ticket is created with, and telling tickets' owners
// that a linked task is complete.

import type { DatabaseConnection } from '@nocobase/db';
import type { JsonObject } from '@nocobase/lifecycle';

import {
  TICKET_LIFECYCLE,
  TICKET_PARAMETER_DEFAULTS,
  type TicketParameters,
} from '../lifecycles/tickets.js';
import { nameOf, recordNotices, ticketLabel } from './inbox.js';

const str = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : typeof value === 'number' || typeof value === 'boolean'
      ? String(value)
      : '';

/**
 * Reads a lifecycle's saved parameters of the default scope, every group of it, inside `transaction` when one is
 * given; filled by the lifecycle provider with its parameter store. Undefined while nothing of it was ever saved.
 */
export const presetParameters: {
  current:
    | ((
        lifecycle: string,
        transaction?: DatabaseConnection,
      ) => Promise<JsonObject | undefined>)
    | null;
  /**
   * The parameters each of a lifecycle's records was created with, by record id; a record without them is absent.
   * Inside a transaction, pass it: a read beside it would wait on it. Filled by the lifecycle provider too.
   */
  frozen:
    | ((
        lifecycle: string,
        recordIds: readonly string[],
        transaction?: DatabaseConnection,
      ) => Promise<ReadonlyMap<string, JsonObject>>)
    | null;
} = { current: null, frozen: null };

/**
 * What the tickets lifecycle's parameters are set to now: the code defaults, then what was saved over them. A ticket
 * keeps the values it was created with; these are what the next one gets. Pass the transaction
 * when reading inside one; outside, the store reads on its own.
 */
export async function ticketParameters(
  transaction?: DatabaseConnection,
): Promise<TicketParameters> {
  const read = presetParameters.current;
  if (!read) return TICKET_PARAMETER_DEFAULTS;
  return {
    ...TICKET_PARAMETER_DEFAULTS,
    ...(await read(TICKET_LIFECYCLE, transaction)),
  };
}

/** The parameters each of these tickets was created with, which it keeps whatever is saved later. */
export async function ticketParametersOf(
  ticketIds: readonly string[],
): Promise<ReadonlyMap<string, TicketParameters>> {
  const read = presetParameters.frozen;
  if (!read || !ticketIds.length) return new Map();
  return (await read(TICKET_LIFECYCLE, ticketIds)) as unknown as ReadonlyMap<
    string,
    TicketParameters
  >;
}

export interface CompletedTask {
  readonly taskId: string;
  readonly title: string;
  /** Who completed it; null for the system. */
  readonly actorId: string | null;
  /** The completion's lifecycle log entry: one fact per completion. */
  readonly entryId: string;
}

/**
 * The owner of each ticket the completed task is linked to that is still open is told, always (`ticketTaskCompleted`,
 * unless the owner completed the task). The ticket's status stays as it is.
 */
export async function returnTicketsForTask(
  connection: DatabaseConnection,
  task: CompletedTask,
): Promise<void> {
  const links = await connection.query
    .selectFrom('ticketTaskLinks')
    .select('ticketId')
    .where('taskId', '=', task.taskId)
    .execute();
  if (!links.length) return;
  const tickets = await connection.query
    .selectFrom('tickets')
    .select(['id', 'number', 'title', 'status', 'ownerId'])
    .where(
      'id',
      'in',
      links.map((link) => str(link.ticketId)),
    )
    .where('status', '!=', 'done')
    .execute();
  if (!tickets.length) return;
  const actor = await nameOf(connection, task.actorId);
  for (const ticket of tickets) {
    const id = str(ticket.id);
    if (!ticket.ownerId) continue;
    const label = ticketLabel(ticket.number);
    await recordNotices(
      connection,
      [
        {
          key: `ticketTaskCompleted:${task.entryId}:${id}`,
          userId: str(ticket.ownerId),
          type: 'ticketTaskCompleted',
          subject: { type: 'ticket', id, label },
          data: {
            ticket: {
              id,
              number: Number(ticket.number),
              title: str(ticket.title),
            },
            task: { id: task.taskId, title: task.title },
            actor: actor ? { id: actor.id, name: actor.name } : null,
          },
          targetPath: `/my-tickets/${id}`,
          params: {
            label,
            title: str(ticket.title),
            task: task.title,
            actor: actor?.name ?? '',
          },
        },
      ],
      [task.actorId],
    );
  }
}
