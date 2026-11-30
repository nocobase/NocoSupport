import type { ReactElement } from 'react';
import { Navigate, useLocation, useParams } from 'react-router';

import { isOneOfValues } from '../tickets/types.js';
import { WORKFLOWS } from './labels.js';

// Workflow management had Definitions and Executions tabs until 2026-11-30; it is one page now, a workflow's own page
// showing its executions too. Their addresses go where the same thing is now, keeping the search and hash, so old
// links keep working.

/** `definitions`: the list, now Workflow management's page itself. */
export function DefinitionsRedirect(): ReactElement {
  const location = useLocation();
  return (
    <Navigate
      replace
      relative='path'
      to={{ pathname: '..', search: location.search }}
    />
  );
}

/** `definitions/:lifecycle`: the workflow's page, its hash still naming the parameters to open. */
export function DefinitionRedirect(): ReactElement {
  const { lifecycle = '' } = useParams();
  const location = useLocation();
  return (
    <Navigate
      replace
      relative='path'
      to={{
        pathname: `../../${encodeURIComponent(lifecycle)}`,
        search: location.search,
        hash: location.hash,
      }}
    />
  );
}

/** `executions`: the executions of the workflow its `workflow` parameter named, tickets' by default. */
export function ExecutionsRedirect(): ReactElement {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const named = params.get('workflow');
  params.delete('workflow');
  const workflow = isOneOfValues(WORKFLOWS, named) ? named : 'tickets';
  const search = params.toString();
  return (
    <Navigate
      replace
      relative='path'
      to={{
        pathname: `../${workflow}`,
        search: search ? `?${search}` : '',
        hash: 'executions',
      }}
    />
  );
}

/** `executions/:lifecycle/:recordId`: the record's run, under its workflow's page. */
export function ExecutionRedirect(): ReactElement {
  const { lifecycle = '', recordId = '' } = useParams();
  const location = useLocation();
  return (
    <Navigate
      replace
      relative='path'
      to={{
        pathname: `../../../${encodeURIComponent(lifecycle)}/${encodeURIComponent(recordId)}`,
        search: location.search,
      }}
    />
  );
}

/**
 * `executions/:legacyTicketId`: the address an execution had while only tickets ran a workflow (tasks design §3.10).
 */
export function LegacyTicketExecutionRedirect(): ReactElement {
  const { legacyTicketId = '' } = useParams();
  const location = useLocation();
  return (
    <Navigate
      replace
      relative='path'
      to={{
        pathname: `../../tickets/${encodeURIComponent(legacyTicketId)}`,
        search: location.search,
      }}
    />
  );
}
