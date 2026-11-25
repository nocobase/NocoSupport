import type { AttachedFile } from '../support/attachments/types.js';
// The shapes `/portal/*` answers (server/routes/support/portal.ts): every field is listed there; nothing else of a
// ticket reaches the portal.

export const PORTAL_SCOPES = ['mine', 'company'] as const;
export type PortalScope = (typeof PORTAL_SCOPES)[number];

export type CustomerStatus =
  'inProgress' | 'waitingForYou' | 'resolved' | 'closed';

export interface PortalTicketSummary {
  readonly id: string;
  readonly number: number;
  readonly title: string;
  readonly customerStatus: CustomerStatus;
  readonly contact: { readonly name: string };
  /** Submitted by the calling contact. */
  readonly fromMe: boolean;
  readonly createdAt: string;
  readonly lastActivityAt: string;
  readonly lastSupportReplyAt: string | null;
  /** A support reply came after this customer last opened it. */
  readonly unread?: boolean;
  /** The words of the latest message, or of the submission. */
  readonly preview?: string | null;
}

export interface PortalTicket {
  readonly id: string;
  readonly number: number;
  readonly title: string;
  readonly description: string | null;
  readonly customerStatus: CustomerStatus;
  readonly contact: { readonly name: string };
  readonly createdAt: string;
  readonly lastActivityAt: string;
  readonly canReply: boolean;
  readonly canResolve: boolean;
  /** The ticket this one was merged into, where the conversation goes on; absent from an older server. */
  readonly mergedInto?: {
    readonly id: string;
    readonly number: number;
    /** Whether it can be opened here; one from mail or a chat is followed up there. */
    readonly visible?: boolean;
  } | null;
  /** A reply now reopens it: resolved, and within the reopen period. */
  readonly reopensOnReply?: boolean;
  /** How many days after finishing a reply still reopens it. */
  readonly reopenWithinDays: number;
  /** When a reply stops reopening it, while one still does. */
  readonly reopensUntil: string | null;
  /** `noReply`: closed automatically after the customer stopped replying (preset workflows design §8). */
  readonly closedReason?: 'noReply' | null;
  /** Submitted by the calling contact; a colleague of the same name is not. */
  readonly fromMe: boolean;
  /** The files the ticket was submitted with (attachments design §3.5). */
  readonly descriptionFiles?: readonly AttachedFile[];
}

export interface PortalMessage {
  readonly id: string;
  readonly at: string;
  readonly kind: 'customer' | 'support';
  /** A reply an agent sent itself; its author's name is empty. */
  readonly byAgent?: boolean;
  readonly author: { readonly name: string };
  /** Written by the calling contact; a colleague of the same name is not. */
  readonly fromMe: boolean;
  readonly content: string;
  /** Sent with it; only customer-visible messages reach the portal, so never a note's files. */
  readonly files?: readonly AttachedFile[];
}

/** What the list passes to the pages over it (the create dialog, a ticket): reload the rows behind. */
export interface PortalListContext {
  readonly reload: () => void;
}

/** What stands beside the list: the company's services not yet over, and how the customer's own tickets stand. */
export interface PortalOverview {
  readonly services: readonly {
    readonly id: string;
    readonly name: string;
    readonly status: 'notStarted' | 'active' | 'expiring';
    readonly startDate: string;
    readonly endDate: string;
  }[];
  readonly submitters: readonly {
    readonly id: string;
    readonly name: string;
    readonly ticketCount: number;
  }[];
  readonly counts: Readonly<Record<CustomerStatus, number>>;
}
