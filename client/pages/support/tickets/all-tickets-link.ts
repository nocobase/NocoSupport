import type { To } from 'react-router';

import { TICKET_STATUSES } from './ticket-statuses.js';
import type { TicketState } from './types.js';

/**
 * A ticket's page among All tickets, opened from somewhere else (a task's linked tickets, a task row's chip), with the
 * list beside it filtered so that it is in it: the queue marks and scrolls to the open ticket only within its filters,
 * and All tickets shows what is still to be done unless told. A finished ticket opens among those of its own status,
 * one whose status is not known among every ticket.
 */
export function allTicketsLink(ticket: {
  readonly id: string;
  readonly status?: TicketState;
  readonly substatus?: { readonly key?: string | null } | null;
}): To {
  const pathname = `/tickets/all/${encodeURIComponent(ticket.id)}`;
  if (ticket.status && ticket.status !== 'done') return { pathname };
  const own = TICKET_STATUSES.find(({ key }) => key === ticket.substatus?.key);
  return {
    pathname,
    search: `?status=${ticket.status && own ? own.slug : 'all'}`,
  };
}
