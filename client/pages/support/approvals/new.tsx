import type { ReactElement } from 'react';
import { useLocation, useNavigate, useOutletContext } from 'react-router';

import { ApprovalFormDialog } from './form.js';
import type { ApprovalsOutletContext } from './types.js';

/**
 * Route `new` under an approvals view, and `new-approval` under a ticket page with that ticket fixed (design §3.5).
 * From a list the new approval opens over it, its title focused once; from a ticket the dialog closes back to the
 * ticket, whose Approvals card focuses the new row.
 */
export default function NewApprovalPage(): ReactElement {
  const context = useOutletContext<ApprovalsOutletContext | undefined>();
  const navigate = useNavigate();
  const location = useLocation();
  const fromTicket = context?.fromTicket;
  return (
    <ApprovalFormDialog
      mode={{
        kind: 'new',
        ticket: fromTicket,
        onCreated: (approval, close) => {
          context?.reload();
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
