import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';
import { matchPath, Outlet, useLocation, useResolvedPath } from 'react-router';

import { TicketList } from './tickets/list.js';

/**
 * Route `/my-tickets`: the tickets the signed-in person owns or takes part in, the most urgent first, and done ones only
 * on request (design §3.5), as any view of the tickets: one opens beside them where they fit. Their tasks are under
 * Tasks → Mine; the child route `tasks`, the address of a Tasks tab this page once had, goes there.
 */
export default function MyTicketsPage(): ReactElement {
  const { t } = useTranslation();
  const location = useLocation();
  const own = useResolvedPath('.').pathname;
  if (matchPath({ path: `${own}/tasks`, end: false }, location.pathname))
    return <Outlet />;
  return <TicketList view='mine' ownOnly title={t('myTickets.title')} />;
}
