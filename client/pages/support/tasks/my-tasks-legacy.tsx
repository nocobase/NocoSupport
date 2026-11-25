import type { ReactElement } from 'react';
import { Navigate, useLocation, useResolvedPath } from 'react-router';

/**
 * Route `/my-tickets/tasks`: My tickets once had a Tasks tab, the same list as Tasks → Mine, shown only where the page
 * was a list alone (a phone, a narrow window). It goes to Tasks → Mine, a task's address to that task there, so a link
 * an older notification or investigation note holds keeps working.
 */
export default function LegacyMyTasksRedirect(): ReactElement {
  const location = useLocation();
  const own = useResolvedPath('.').pathname;
  const rest = location.pathname.startsWith(own)
    ? location.pathname.slice(own.length)
    : '';
  return (
    <Navigate
      replace
      to={{ pathname: `/tasks/mine${rest}`, search: location.search }}
    />
  );
}
