import type { ReactElement } from 'react';
import { Navigate, useLocation } from 'react-router';

/**
 * Route `/settings/agent`: Agent settings' address while it was in System settings. It goes to `/agent-settings`, where
 * the page now sits with the agents, keeping the search, so old links keep working.
 */
export default function LegacyAgentSettingsRedirect(): ReactElement {
  const location = useLocation();
  return (
    <Navigate
      replace
      to={{ pathname: '/agent-settings', search: location.search }}
    />
  );
}
