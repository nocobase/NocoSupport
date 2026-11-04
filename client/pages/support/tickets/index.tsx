import type { ReactElement } from 'react';
import {
  matchPath,
  Navigate,
  Outlet,
  useLocation,
  useResolvedPath,
} from 'react-router';

/**
 * Route `/tickets`: the views are its child routes (`/tickets/:view`, design §3.2). Its own URL goes to All, keeping
 * the query; every other URL renders the view through the Outlet.
 */
export default function TicketsPage(): ReactElement {
  const location = useLocation();
  const own = useResolvedPath('.');
  if (matchPath({ path: own.pathname, end: true }, location.pathname))
    return (
      <Navigate
        replace
        to={{ pathname: 'everything', search: location.search }}
      />
    );
  return <Outlet />;
}
