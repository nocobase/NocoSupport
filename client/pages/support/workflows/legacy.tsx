import type { ReactElement } from 'react';
import { Navigate, useLocation } from 'react-router';

/**
 * Route `/settings/workflows` and what was below it: Workflow management until 2026-12-23, whose lists of workflows and
 * executions are gone. Each goes to Ticket rules, the hash still naming the settings to open, so old links keep working.
 */
export default function LegacyWorkflowsRedirect(): ReactElement {
  const { hash } = useLocation();
  return <Navigate replace to={{ pathname: '/settings/ticket-rules', hash }} />;
}
