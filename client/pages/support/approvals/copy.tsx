import type { ReactElement } from 'react';
import { useLocation, useNavigate, useOutletContext } from 'react-router';

import { ApprovalFormDialog } from './form.js';
import type { ApprovalPageOutletContext } from './types.js';

/**
 * Route `copy` under a rejected or withdrawn approval's page (design §3.6): a new approval prefilled from it. The new
 * one opens in place of the source, over the same view; the source is unchanged.
 */
export default function CopyApprovalPage(): ReactElement {
  const context = useOutletContext<ApprovalPageOutletContext>();
  const navigate = useNavigate();
  const location = useLocation();
  return (
    <ApprovalFormDialog
      mode={{
        kind: 'copy',
        source: context.approval,
        onCreated: (approval) => {
          context.view?.reload();
          void navigate(
            {
              pathname: `../../${encodeURIComponent(approval.id)}`,
              search: location.search,
            },
            { relative: 'path', replace: true, state: { focusTitle: true } },
          );
        },
      }}
    />
  );
}
