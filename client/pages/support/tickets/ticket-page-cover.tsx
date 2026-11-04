import type { ReactElement } from 'react';
import { useLocation, useResolvedPath } from 'react-router';

/**
 * Covers a ticket list while the ticket opened over it loads, rendered just before the list's Outlet. On a reload the
 * routes load one level at a time, so the list would show before its ticket's page, which covers it the same way once
 * it mounts and then lies over this. A dialog (New ticket) opens over the list, so it does not cover it.
 */
export function TicketPageCover(): ReactElement | null {
  const location = useLocation();
  const own = useResolvedPath('.');
  const rest = location.pathname.slice(own.pathname.length + 1);
  if (!rest || rest === 'new' || rest.startsWith('new/')) return null;
  return <div aria-hidden className='absolute inset-0 z-10 bg-background' />;
}
