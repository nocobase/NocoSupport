// The preset workflows' server logic that sits outside a single lifecycle transition: reading the tickets
// lifecycle's live parameters where no transition is running (the reminder sweep), and telling tickets' owners that a
// linked task is complete.

import type { DatabaseConnection } from '@nocobase/db';
import type { JsonObject } from '@nocobase/lifecycle';

import {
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
 * Reads a stored parameter group of the default scope, inside `transaction` when one is given; filled by the
 * lifecycle provider with its parameter store. Undefined while the group was never saved.
 */
export const presetParameters: {
  current:
    | ((
        groupKey: string,
        transaction?: DatabaseConnection,
      ) => Promise<JsonObject | undefined>)
    | null;
} = { current: null };

const TICKET_GROUPS = ['reopening', 'waitingCustomer', 'taskReturn'] as const;

/**
 * The tickets lifecycle's current parameters: the code defaults, then every saved group over them. Pass the
 * transaction when reading inside one; outside, the store reads on its own.
 */
export async function ticketParameters(
  transaction?: DatabaseConnection,
): Promise<TicketParameters> {
  const read = presetParameters.current;
  if (!read) return TICKET_PARAMETER_DEFAULTS;
  const groups = await Promise.all(
    TICKET_GROUPS.map((key) => read(key, transaction)),
  );
  return Object.assign(
    { ...TICKET_PARAMETER_DEFAULTS },
    ...groups.filter(Boolean),
  ) as TicketParameters;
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
 * The `taskReturn` preset: the owner of each ticket the completed task is linked to that is still open is told
 * (`ticketTaskCompleted`, unless the owner completed the task). The ticket's status stays as it is.
 */
export async function returnTicketsForTask(
  connection: DatabaseConnection,
  task: CompletedTask,
): Promise<void> {
  const parameters = await ticketParameters(connection);
  if (!parameters.taskReturnEnabled) return;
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
