import { useApiClient } from '@nocobase/app-client';
import { useApprovalApi } from '@nocobase/app-plugin-approvals/client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';

import {
  type PendingOutcome,
  usePendingOutcome,
} from '../../use-pending-outcome.js';
import {
  type ApprovalDetail,
  isApplicantState,
  type ReturnedRun,
} from '../types.js';
import { readApproval } from '../use-approval-save.js';

/** What a person does to an approval: its applicant submits, withdraws or cancels it, an approver decides it. */
export type ApprovalAction =
  'submit' | 'approve' | 'reject' | 'return' | 'withdraw' | 'cancel';

/** An action with everything it sends, so repeating one whose result is unknown sends exactly the same. */
export type ActionInput =
  | {
      readonly action: 'submit';
      /** The approval definition a draft is submitted to, read as the confirmation opened; a returned one keeps its own. */
      readonly version?: {
        readonly versionId: string;
        readonly revision: number;
      };
      /** The round a returned one came back from: a resubmission names it. */
      readonly returnedRun?: ReturnedRun;
    }
  | {
      readonly action: 'approve' | 'reject' | 'return';
      readonly taskId: string;
      readonly revision: number;
      readonly comment?: string;
    }
  | { readonly action: 'withdraw' | 'cancel' };

/** Where each action leaves the approval: a check after an unknown result looks for it. */
const reached = (
  action: ApprovalAction,
  { status, withdrawnToRevise }: ApprovalDetail,
): boolean => {
  switch (action) {
    case 'submit':
      return !isApplicantState(status);
    case 'approve':
      return status === 'approved';
    case 'reject':
      return status === 'rejected';
    case 'return':
      return status === 'returned' && !withdrawnToRevise;
    case 'withdraw':
      return withdrawnToRevise;
    case 'cancel':
      return status === 'withdrawn';
  }
};

/**
 * Sends one action through the approvals plugin's own routes. The submission's operation key is the plugin's
 * `requestId`, so Send again after an unknown result is a replay, never a second decision. Each action holds its own: a
 * withdrawal whose result is unknown is explained where one withdraws, not in the dialog that approves.
 */
export function useApprovalAction(
  approval: ApprovalDetail,
  action: ApprovalAction,
): {
  readonly outcome: PendingOutcome<ActionInput>;
  readonly fire: (input: ActionInput) => Promise<unknown>;
  readonly check: (
    original: { input: ActionInput } | undefined,
  ) => Promise<'found' | 'notFound' | 'unclear'>;
} {
  const api = useApiClient();
  const approvals = useApprovalApi();
  const { session } = useAuthentication();
  const outcome = usePendingOutcome<ActionInput>(
    `${session?.user.id}:support:approval-fire:${approval.id}:${action}`,
  );
  const send = (input: ActionInput, requestId: string): Promise<unknown> => {
    switch (input.action) {
      case 'submit':
        return approvals.documentAction(
          approval.id,
          input.version ? 'submit' : 'resubmit',
          { ...(input.version ?? input.returnedRun), requestId },
        );
      case 'withdraw':
      case 'cancel':
        return approvals.documentAction(approval.id, input.action, {
          requestId,
        });
      default:
        return approvals.taskAction(input.taskId, input.action, {
          requestId,
          revision: input.revision,
          ...(input.comment ? { comment: input.comment } : {}),
          ...(input.action === 'return' ? { target: 'applicant' } : {}),
        });
    }
  };
  return {
    outcome,
    fire: (input) => outcome.run(input, (key) => send(input, key)),
    check: async (original) => {
      if (!original) return 'unclear';
      const latest = await readApproval(api, approval.id);
      return reached(original.input.action, latest) ? 'found' : 'notFound';
    },
  };
}
