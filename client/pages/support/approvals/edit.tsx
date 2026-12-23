import type { ReactElement } from 'react';
import { useOutletContext } from 'react-router';

import { ApprovalFormDialog } from './form.js';
import type { ApprovalPageOutletContext } from './types.js';

/** Route `edit` under the approval page: the draft as the server has it now. */
export default function EditApprovalPage(): ReactElement {
  const context = useOutletContext<ApprovalPageOutletContext>();
  return (
    <ApprovalFormDialog
      mode={{
        kind: 'edit',
        approvalId: context.approval.id,
        number: context.approval.number,
        returned: context.approval.status === 'returned',
        onSaved: (approval, close) => {
          context.onSaved(approval);
          // After the dialog has handed focus back to its trigger: the title, as the design says.
          void close().then(() => window.setTimeout(context.focusTitle, 150));
        },
      }}
    />
  );
}
