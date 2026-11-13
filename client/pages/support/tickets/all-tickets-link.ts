import type { To } from 'react-router';

/**
 * A ticket's page among All tickets, opened from somewhere else (a task's or an approval's linked tickets, a row's chip,
 * a notification): All tickets lists every ticket whatever its status, as the sidebar's All tickets opens it, so the
 * ticket is always in the list beside it.
 */
export function allTicketsLink(ticket: { readonly id: string }): To {
  return { pathname: `/tickets/everything/${encodeURIComponent(ticket.id)}` };
}
