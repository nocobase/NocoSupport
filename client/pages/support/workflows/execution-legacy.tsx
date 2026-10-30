import type { ReactElement } from 'react';
import { Navigate, useLocation, useParams } from 'react-router';

/**
 * Route `executions/:legacyTicketId`: the address an execution had while only tickets ran a workflow. It goes to
 * `executions/tickets/:id`, keeping the list's search, so old links keep working (tasks design §3.10).
 */
export default function LegacyExecutionRedirect(): ReactElement {
  const { legacyTicketId = '' } = useParams();
  const location = useLocation();
  return (
    <Navigate
      replace
      relative='path'
      to={{
        pathname: `../tickets/${encodeURIComponent(legacyTicketId)}`,
        search: location.search,
      }}
    />
  );
}
