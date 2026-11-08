import { useApiClient } from '@nocobase/app-client';
import type { ReactElement } from 'react';
import { useLocation, useNavigate, useOutletContext } from 'react-router';

import { ApprovalFormDialog } from './form.js';
import type { ApprovalsOutletContext } from './types.js';

/** What the ticket's Agent card hands over when someone takes up a request (`state.agentRequest`). */
export interface AgentRequest {
  /** The customer agent's request taken up; absent for a next step, which records itself. */
  readonly suggestionId?: string;
  readonly itemKey: string;
  readonly amount: number | null;
  readonly description: string;
}

/**
 * Route `new` under an approvals view, and `new-approval` under a ticket page with that ticket fixed (design §3.5).
 * From a list the new approval opens over it, its title focused once; from a ticket the dialog closes back to the
 * ticket, whose Approvals card focuses the new row.
 */
export default function NewApprovalPage(): ReactElement {
  const context = useOutletContext<ApprovalsOutletContext | undefined>();
  const navigate = useNavigate();
  const location = useLocation();
  const api = useApiClient();
  const fromTicket = context?.fromTicket;
  // Opened from an agent's request on the ticket: its words fill the form, and creating it records the request taken up.
  const agentRequest = fromTicket
    ? (location.state as { agentRequest?: AgentRequest } | null)?.agentRequest
    : undefined;
  return (
    <ApprovalFormDialog
      mode={{
        kind: 'new',
        ticket: fromTicket,
        prefill: agentRequest,
        onCreated: (approval, close) => {
          context?.reload();
          if (agentRequest?.suggestionId && fromTicket)
            void api
              .request({
                path: `tickets/${encodeURIComponent(fromTicket.id)}/agentRequests/${encodeURIComponent(agentRequest.suggestionId)}/accept`,
                method: 'POST',
                json: { approvalId: approval.id },
              })
              .catch(() => undefined);
          if (fromTicket) {
            void close().then(() => context?.focusApproval?.(approval.id));
            return;
          }
          // The new approval opens over the same view, in place of this dialog.
          void navigate(
            {
              pathname: `../${encodeURIComponent(approval.id)}`,
              search: location.search,
            },
            { relative: 'path', replace: true, state: { focusTitle: true } },
          );
        },
      }}
    />
  );
}
