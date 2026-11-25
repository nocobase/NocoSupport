import type { ReactElement } from 'react';
import { Navigate } from 'react-router';

/**
 * Route `/agent-runs`: the page of every agent run, which the sidebar had until each capability's card on Agent
 * settings opened that capability's own runs. It goes to Agent settings, so old links, as a failure notice of an
 * installation holds, keep working.
 */
export default function LegacyAgentRunsRedirect(): ReactElement {
  return <Navigate replace to='/agent-settings' />;
}
