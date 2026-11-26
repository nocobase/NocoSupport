import type { ReactElement } from 'react';
import { Navigate, useLocation } from 'react-router';

/**
 * Routes `/models`, `/skills`, `/usage` and `/agent-evals`, with what is below them: the agents' pages while they were
 * in the sidebar's agents section. Each goes to the same path under `/settings`, in System settings › AI, keeping the
 * search, so old links and notices keep working.
 */
export default function LegacyAgentPageRedirect(): ReactElement {
  const location = useLocation();
  return (
    <Navigate
      replace
      to={{
        pathname: `/settings${location.pathname}`,
        search: location.search,
        hash: location.hash,
      }}
    />
  );
}
