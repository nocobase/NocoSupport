import type { AttachedFile } from '../attachments/types.js';
import type { ApprovalState } from '../approval-states.js';
import type { SubstatusRef, TicketState } from '../tickets/types.js';
import type { CompanySummary, Named } from '../types.js';

// The shapes the approvals endpoints answer (server/routes/support/approval-schemas.ts). The approvals plugin runs the
// approval: these pages read its documents with their ticket's facts, and write through the plugin's own routes.

export { APPROVAL_STATES, type ApprovalState } from '../approval-states.js';

/** The approval a ticket's request goes through: the package under `approvals/support-request/`. */
export const SUPPORT_APPROVAL_KEY = 'support-request';

/** Still the applicant's: a draft, or one returned to them, either edited and submitted (again). */
export const isApplicantState = (status: string): boolean =>
  status === 'draft' || status === 'returned';

/** The list's views, in tab order: the URL segment is the server's `view`. */
export const APPROVAL_VIEWS = ['approver', 'mine', 'all'] as const;
export type ApprovalView = (typeof APPROVAL_VIEWS)[number];

/** The items the package offers (`approvals/support-request/model.json`). */
export const APPROVAL_ITEMS = [
  'refund',
  'discount',
  'extendService',
  'outOfScope',
  'other',
] as const;

/** The longest comment the approvals plugin takes, on a decision or by itself. */
export const MAX_COMMENT = 1000;
/** The longest description the package takes. */
export const MAX_DESCRIPTION = 10000;

/** How the plugin links a document to its ticket (`server/support/approval-ref.ts`). */
export const ticketRefKey = (ticketNumber: number): string =>
  `ticket:${String(ticketNumber)}`;

type TicketCompany =
  (Named & Partial<Pick<CompanySummary, 'shortName' | 'logo'>>) | null;

export interface ApprovalSummary {
  readonly id: string;
  readonly number: number;
  readonly status: ApprovalState;
  /** Returned because its applicant withdrew it, not because an approver sent it back. */
  readonly withdrawnToRevise: boolean;
  /** The item's key; null on a draft that has none yet. */
  readonly item: string | null;
  readonly ticket: {
    readonly id: string;
    readonly number: number;
    readonly title: string;
    /** The approval's owner: its ticket's now, never set on the approval. */
    readonly owner: Named | null;
    /** The ticket's company, named after the item on a row. */
    readonly company?: TicketCompany;
  } | null;
  /** Two decimals as text (`"1000.00"`), without a currency. */
  readonly amount: string | null;
  readonly applicant: Named | null;
  /** While it runs, everyone it waits on, any of whom may decide; afterwards, who acted last. */
  readonly approvers: readonly Named[];
  readonly submittedAt: string | null;
  readonly decidedAt: string | null;
  readonly statusChangedAt: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ApprovalHistoryEntry {
  readonly id: string;
  /** `create`, then the plugin's events: `submit`, `approve`, `return`, `comment` and so on. */
  readonly action: string;
  readonly at: string;
  readonly actor: Named | null;
  readonly comment: string | null;
  /** On `resubmit`: the fields the applicant changed. */
  readonly changes: readonly {
    readonly field: string;
    readonly from?: unknown;
    readonly to?: unknown;
  }[];
}

export type ApprovalDecision = 'approve' | 'reject' | 'return';

export interface ReturnedRun {
  readonly runId: string;
  readonly revision: number;
}

export interface ApprovalDetail extends Omit<ApprovalSummary, 'ticket'> {
  readonly files: readonly AttachedFile[];
  readonly ticket: {
    readonly id: string;
    readonly number: number;
    readonly title: string;
    readonly status: TicketState;
    readonly substatus?: SubstatusRef | null;
    readonly updatedAt?: string;
    readonly owner: Named | null;
    readonly company: TicketCompany;
    readonly canOpen: boolean;
  } | null;
  readonly description: string | null;
  readonly decisionComment: string | null;
  readonly isApplicant: boolean;
  /** The viewer's task to decide it, sent back with the decision; null when it does not wait on them. */
  readonly task:
    | ({
        readonly id: string;
        readonly revision: number;
        readonly needsComment: Readonly<Record<ApprovalDecision, boolean>>;
      } & Readonly<Record<ApprovalDecision, boolean>>)
    | null;
  /** What the plugin lets the viewer do now. */
  /** The round that came back to the applicant, sent with a resubmission; null when there is none to resubmit. */
  readonly returnedRun: ReturnedRun | null;
  readonly can: {
    readonly edit: boolean;
    readonly delete: boolean;
    readonly submit: boolean;
    readonly resubmit: boolean;
    readonly withdraw: boolean;
    readonly cancel: boolean;
    readonly comment: boolean;
  };
  readonly history: readonly ApprovalHistoryEntry[];
}

/** A row of a ticket's Approvals card. */
export interface TicketApprovalRow extends ApprovalSummary {
  readonly canOpen: boolean;
  /** Markdown, for the row's preview; null when there is none or the viewer may not open it. */
  readonly description?: string | null;
  /** The approver's comment on deciding, for the preview; null when there is none or the viewer may not open it. */
  readonly decisionComment?: string | null;
}

/**
 * What a view that opens approvals passes to them: the approvals list, or a ticket page. The approval page and the
 * dialogs over it call these after a write so the view behind shows it on return.
 */
export interface ApprovalsOutletContext {
  /** Refreshes what the view shows, in the background. */
  readonly reload: () => void;
  /** Where focus goes once an approval opened from this view was deleted and the view shows again. */
  readonly focusAfterApprovalDelete?: () => void;
  /** Set by a ticket page: the approval opened from it is nested, so its ticket reads as plain text. */
  readonly nested?: boolean;
  /** Set by a ticket page: a new approval is on this ticket, fixed. */
  readonly fromTicket?: {
    readonly id: string;
    readonly number: number;
    readonly title: string;
    /** A new approval's owner, shown as it is: the ticket's. */
    readonly owner?: Named | null;
  };
  /** Set by a ticket page: the approval a dialog just created, to focus in the Approvals card. */
  readonly focusApproval?: (approvalId: string) => void;
}

/** What the approval page passes to the edit dialog and the ticket page over it. */
export interface ApprovalPageOutletContext {
  readonly approval: ApprovalDetail;
  readonly onSaved: (approval: ApprovalDetail) => void;
  readonly onNotFound: () => void;
  readonly focusTitle: () => void;
  /** Reloads the approval and what the view behind shows. */
  readonly reload: () => void;
  /** A ticket page over this approval page is nested: its approvals read as plain text. */
  readonly nested: true;
}
