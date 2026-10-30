import type { ReactElement } from 'react';
import {
  matchPath,
  Navigate,
  Outlet,
  useLocation,
  useResolvedPath,
} from 'react-router';

/**
 * Route `/tasks`: the views are its child routes (`/tasks/:view`, design §3.2). Its own URL goes to 我负责的, keeping
 * the query; every other URL renders the view through the Outlet.
 */
export default function TasksPage(): ReactElement {
  const location = useLocation();
  const own = useResolvedPath('.');
  if (matchPath({ path: own.pathname, end: true }, location.pathname))
    return (
      <Navigate replace to={{ pathname: 'mine', search: location.search }} />
    );
  return <Outlet />;
}
