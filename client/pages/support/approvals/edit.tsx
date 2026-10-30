import type { ReactElement } from 'react';
import { useOutletContext } from 'react-router';

import { ApprovalFormDialog } from './form.js';
import type { ApprovalPageOutletContext } from './types.js';

/** Route `edit` under the approval page (design §3.5): the draft as the server has it now (T3.8). */
export default function EditApprovalPage(): ReactElement {
  const context = useOutletContext<ApprovalPageOutletContext>();
  return (
    <ApprovalFormDialog
      mode={{
        kind: 'edit',
        approvalId: context.approval.id,
        number: context.approval.number,
        onSaved: (approval, close) => {
          context.onSaved(approval);
          // After the dialog has handed focus back to its trigger: the title, as the design says (§3.5).
          void close().then(() => window.setTimeout(context.focusTitle, 150));
        },
      }}
    />
  );
}
