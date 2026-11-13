import type { AttachedFile } from '../attachments/types.js';
import type {
  AvailableTransition,
  SubstatusRef,
  TicketState,
} from '../tickets/types.js';
import type { CompanySummary, Named } from '../types.js';

// The shapes the approvals endpoints answer (server/routes/support/approval-schemas.ts). Approvals are a single-
// approver process on `@nocobase/lifecycle` (no multi-level approval, countersigning or reassignment: those would
// need the approval plugin); approving records the decision and executes nothing (approving a refund pays nothing).

export const APPROVAL_STATES = [
  'draft',
  'pending',
  'approved',
  'rejected',
  'withdrawn',
] as const;
/**
 * Still the applicant's, as NocoCRM has it: a draft, or one they withdrew, either edited, deleted and submitted (again)
 * (`isApplicantState` on the server).
 */
export const isApplicantState = (status: string): boolean =>
  status === 'draft' || status === 'withdrawn';
/** The list's views, in tab order (design §3.2): the URL segment is the server's `view`. */
export const APPROVAL_VIEWS = ['approver', 'mine', 'all'] as const;
export const APPROVAL_LIFECYCLE = 'approvals';
export const APPROVAL_TRANSITIONS = [
  'submit',
  'approve',
  'reject',
  'withdraw',
] as const;
export const BUILT_IN_ITEMS = [
  'refund',
  'discount',
  'extendService',
  'outOfScope',
  'other',
] as const;
/** The longest decision comment the lifecycle takes. */
export const MAX_COMMENT = 2000;

export type ApprovalState = (typeof APPROVAL_STATES)[number];
export type ApprovalView = (typeof APPROVAL_VIEWS)[number];
export type ApprovalTransition = (typeof APPROVAL_TRANSITIONS)[number];

export interface ApprovalItemRef {
  readonly id: string;
  readonly key: string;
  /** Null: the translated built-in label of `key`. */
  readonly name: string | null;
}

export interface ApprovalSummary {
  readonly id: string;
  readonly number: number;
  readonly status: ApprovalState;
  readonly item: ApprovalItemRef | null;
  readonly ticket: {
    readonly id: string;
    readonly number: number;
    readonly title: string;
    /** The approval's owner: its ticket's now, never set on the approval. */
    readonly owner: Named | null;
    /** The ticket's company, named after the item on a row. */
    readonly company?:
      (Named & Partial<Pick<CompanySummary, 'shortName' | 'logo'>>) | null;
  } | null;
  /** Two decimals as text (`"1000.00"`), no currency in phase one. */
  readonly amount: string | null;
  readonly applicant: Named | null;
  readonly approver: Named | null;
  readonly submittedAt: string | null;
  readonly decidedAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ApprovalHistoryEntry {
  /** `create`, `submit`, `approve`, `reject` or `withdraw`. */
  readonly transition: string;
  readonly from: ApprovalState | null;
  readonly to: ApprovalState;
  readonly at: string;
  readonly actor: { readonly id: string; readonly name: string | null };
  readonly comment: string | null;
  readonly approver: Named | null;
}

/** Whom an item's approvers setting offers: one person decides; several, the applicant picks; none, anyone. */
export interface ApproverChoices {
  readonly approvers: readonly Named[];
}

/** The one person an approvers setting comes to, if it comes to exactly one. */
export function soleApprover(
  choices: ApproverChoices | null | undefined,
): Named | null {
  return choices?.approvers.length === 1
    ? (choices.approvers[0] ?? null)
    : null;
}

export interface ApprovalDetail extends Omit<ApprovalSummary, 'ticket'> {
  /** Editable on a draft by its applicant, fixed once submitted (attachments design §3.7). */
  readonly files?: readonly AttachedFile[];
  readonly ticket: {
    readonly id: string;
    readonly number: number;
    readonly title: string;
    readonly status: TicketState;
    /** As a task's linked ticket shows it: the status in detail, when it last changed, the company's logo. */
    readonly substatus?: SubstatusRef | null;
    readonly updatedAt?: string;
    readonly owner: Named | null;
    readonly company:
      (Named & Partial<Pick<CompanySummary, 'shortName' | 'logo'>>) | null;
    readonly canOpen: boolean;
  } | null;
  readonly description: string | null;
  readonly approverSource: 'rule' | 'manual' | null;
  readonly decisionComment: string | null;
  readonly statusChangedAt: string;
  /** The lifecycle version: `version` for PATCH, `expectVersion` for a transition. */
  readonly version: number;
  /** For a draft: whom the item's approvers setting offers. */
  readonly approverChoices: ApproverChoices | null;
  readonly isApplicant: boolean;
  readonly isApprover: boolean;
  readonly available: readonly AvailableTransition[];
  readonly can: {
    readonly edit: boolean;
    readonly delete: boolean;
    readonly submit: boolean;
    readonly withdraw: boolean;
    readonly decide: boolean;
  };
  readonly history: readonly ApprovalHistoryEntry[];
  /** What its people said while it was decided, oldest first; shown in its history in time order. */
  readonly comments?: readonly ApprovalComment[];
  /** What its applicant changed before submitting, oldest first; shown in its history in time order. */
  readonly activities?: readonly ApprovalActivity[];
}

/** `POST /approvals/:approvalId/comments`: a comment, as Markdown. */
export interface ApprovalComment {
  readonly id: string;
  readonly author: { readonly id: string; readonly name: string | null };
  readonly content: string;
  readonly at: string;
}

/** A row of a ticket's Approvals card. */
export interface TicketApprovalRow extends ApprovalSummary {
  readonly canOpen: boolean;
  /** Markdown, for the row's preview; null when there is none or the viewer may not open it. */
  readonly description?: string | null;
  /** The approver's comment on deciding, for the preview; null when there is none or the viewer may not open it. */
  readonly decisionComment?: string | null;
}

export interface ApprovalTicketOption {
  readonly id: string;
  readonly number: number;
  readonly title: string;
  readonly company: Named | null;
}

export interface ApprovalItem {
  readonly id: string;
  readonly key: string;
  readonly name: string | null;
  readonly builtIn: boolean;
  readonly sort: number;
  readonly enabled: boolean;
  readonly approvalCount: number;
  readonly updatedAt: string;
  readonly version: number;
}

/**
 * What a view that opens approvals passes to them: the approvals list, or a ticket page. The approval page and the
 * dialogs over it call these after a write so the view behind shows it on return (design §3.3).
 */
export interface ApprovalsOutletContext {
  /** Refreshes what the view shows, in the background. */
  readonly reload: () => void;
  /** Where focus goes once an approval opened from this view was deleted and the view shows again (design §3.7). */
  readonly focusAfterApprovalDelete?: () => void;
  /** Set by a ticket page: the approval opened from it is nested, so its ticket reads as plain text (design §3.1). */
  readonly nested?: boolean;
  /** Set by a ticket page: a new approval is on this ticket, fixed (design §3.5). */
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

/** What the approval page passes to the dialogs and the ticket page over it. */
export interface ApprovalPageOutletContext {
  readonly approval: ApprovalDetail;
  readonly onSaved: (approval: ApprovalDetail) => void;
  readonly onNotFound: () => void;
  readonly focusTitle: () => void;
  /** Reloads the approval and what the view behind shows. */
  readonly reload: () => void;
  /** A ticket page over this approval page is nested: its approvals read as plain text. */
  readonly nested: true;
  /** The view the approval page covers, for a copy that opens the new approval in its place. */
  readonly view: ApprovalsOutletContext | undefined;
}

/** An edit in an approval's history: its item or approver as they read before and after, or its description. */
export interface ApprovalActivity {
  readonly id: string;
  readonly action:
    'ticketChanged' | 'itemChanged' | 'approverChanged' | 'descriptionChanged';
  readonly actor: { readonly id: string; readonly name: string | null };
  /** An item `{ id, key, name }` or a person `{ id, name }`; null for a description. */
  readonly from: unknown;
  readonly to: unknown;
  readonly at: string;
}
