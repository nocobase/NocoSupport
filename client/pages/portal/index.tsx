import type { ReactElement } from 'react';
import {
  matchPath,
  Navigate,
  Outlet,
  useLocation,
  useResolvedPath,
} from 'react-router';

/** Route `/portal` (and `/portal/tickets`): its own URL goes to the customer's tickets; children render through. */
export default function PortalIndexPage(): ReactElement {
  const location = useLocation();
  const own = useResolvedPath('.');
  if (matchPath({ path: own.pathname, end: true }, location.pathname))
    return <Navigate replace to='/portal/tickets/mine' />;
  return <Outlet />;
}
