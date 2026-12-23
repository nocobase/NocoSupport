import type { FilterDimension, FilterKeyword } from '#components/filter-menu';

import type { ApprovalsOutletContext } from '../approvals/types.js';
import type { AttachedFile } from '../attachments/types.js';
import type { TasksOutletContext } from '../tasks/types.js';
import type { CompanyLogo, Named } from '../types.js';
import type { AgentTrigger, Priority, ServiceTermStatus } from '../values.js';
import type { TicketStatusKey, TicketStatusSlug } from './ticket-statuses.js';

// The shapes the tickets endpoints answer (server/routes/support/ticket-schemas.ts). `version` is the ticket's
// lifecycle version: every write moves it on, so the page always continues from the version the last answer carried.

export const TICKET_STATES = ['open', 'paused', 'done'] as const;
// In the channels page's order, entered by hand last: the order the filters and pickers list them in.
export const TICKET_SOURCES = [
  // In the order the Connections page shows the channels.
  'portal',
  'email',
  'form',
  'discord',
  'slack',
  'teams',
  'whatsapp',
  'feishu',
  'wechat',
  'api',
  'manual',
] as const;
export const TICKET_VIEWS = [
  'mine',
  'all',
  'unassigned',
  'awaitingReply',
  'warning',
  'breached',
  // Every ticket, done ones too; `all` is the tickets still to be done, by its older name.
  'everything',
] as const;
export const TAG_COLORS = [
  'gray',
  'red',
  'orange',
  'amber',
  'green',
  'teal',
  'blue',
  'violet',
  'pink',
] as const;
export const SLA_KINDS = [
  'firstResponse',
  'nextResponse',
  'resolution',
] as const;

export type TicketState = (typeof TICKET_STATES)[number];
export type TicketSource = (typeof TICKET_SOURCES)[number];
export type TicketView = (typeof TICKET_VIEWS)[number];
export type PresetTagColor = (typeof TAG_COLORS)[number];
/** A preset tag colour, or a colour of one's own as `#rrggbb`. */
export type TagColor = PresetTagColor | `#${string}`;

/** Whether a tag colour is one of the presets rather than a colour of one's own. */
export function isPresetTagColor(color: string): color is PresetTagColor {
  return (TAG_COLORS as readonly string[]).includes(color);
}
export type SlaKind = (typeof SLA_KINDS)[number];
export type SlaStatus = 'none' | 'ok' | 'warning' | 'breached';
export type TimerState =
  'none' | 'paused' | 'met' | 'breached' | 'warning' | 'ok';

export interface SubstatusRef {
  readonly id: string;
  readonly key: string;
  /** Null for a built-in, shown with the translated label of its key. */
  readonly name: string | null;
  readonly status: TicketState;
  readonly needsPausedUntil: boolean;
}

export interface TagRef {
  readonly id: string;
  readonly name: string;
  readonly color: TagColor;
}

export interface TicketSummary {
  readonly id: string;
  readonly number: number;
  readonly title: string;
  readonly status: TicketState;
  readonly substatus: SubstatusRef | null;
  readonly priority: Priority;
  readonly source: TicketSource;
  readonly company:
    | (Named & {
        readonly shortName?: string | null;
        readonly logo?: CompanyLogo | null;
      })
    | null;
  readonly contact: Named | null;
  readonly serviceId: string;
  readonly ownerId: string | null;
  readonly owner: Named | null;
  readonly participantIds: readonly string[];
  readonly tags: readonly TagRef[];
  /** Unfinished, and the customer is waiting for a reply, whether or not an SLA times it. */
  readonly awaitingReply: boolean;
  /** Unfinished, with a linked task or approval still open. */
  readonly hasOpenWork: boolean;
  /** Where in its channel it came from, the chat group or the support mailbox, for its mark to say on hover. */
  readonly channelPlace?: string | null;
  readonly sla: {
    readonly status: SlaStatus;
    readonly dueAt: string | null;
    readonly warnAt?: string | null;
    /** Which timer `dueAt` is. */
    readonly kind?: SlaKind | null;
    readonly remainingMinutes?: number | null;
  };
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface Timer {
  readonly state: TimerState;
  readonly target: number | null;
  readonly dueAt: string | null;
  readonly at: string | null;
  readonly remainingMinutes: number | null;
  readonly warnMinutes?: number | null;
  /** The next response alone, which comes round many times: how the rounds already ended went. */
  readonly rounds?: { readonly total: number; readonly late: number };
}

export interface Sla {
  readonly status: SlaStatus;
  readonly dueAt: string | null;
  readonly hours: {
    readonly mode: 'always' | 'custom';
    readonly workDays: number[] | null;
    readonly dayStart: string | null;
    readonly dayEnd: string | null;
    readonly timezone: string | null;
  } | null;
  readonly pausedMinutes: number;
  readonly timers: Readonly<Record<SlaKind, Timer>>;
}

export interface Blocker {
  readonly source: 'state' | 'guard' | 'manual';
  readonly kind: 'permission' | 'precondition';
  readonly code: string;
  readonly message: string;
}

export interface AvailableTransition {
  readonly name: string;
  readonly title: string;
  readonly to: readonly string[];
  readonly allowed: boolean;
  readonly blockers: readonly Blocker[];
}

export interface TicketService {
  readonly id: string;
  readonly name: string;
  readonly isDefault: boolean;
  readonly companyServiceId: string | null;
  readonly startDate: string | null;
  readonly endDate: string | null;
  readonly termStatus: ServiceTermStatus | null;
}

export interface TicketDetail extends Omit<
  TicketSummary,
  'company' | 'contact'
> {
  readonly mergedIntoId?: string | null;
  /** The ticket merged into this one the customer last wrote on, where a reply goes back through its channel. */
  readonly replyVia?: {
    readonly id: string;
    readonly number: number;
    readonly source: string;
  } | null;
  /** The tickets merged into this one, which keep their own conversation. */
  readonly mergedFrom?: readonly {
    readonly id: string;
    readonly number: number;
    readonly title: string;
    readonly source: string;
  }[];
  readonly description: string | null;
  /** The files sent with the ticket when it was created (attachments design §3.3). */
  readonly descriptionFiles?: readonly AttachedFile[];
  readonly company:
    | (Named & {
        readonly status: 'active' | 'inactive';
        readonly shortName: string | null;
        readonly logo?: CompanyLogo | null;
      })
    | null;
  readonly contact:
    | (Named & {
        readonly email: string | null;
        readonly phone: string | null;
        readonly employed: boolean;
      })
    | null;
  readonly service: TicketService | null;
  /** How far the problem reaches, as the customer said submitting it in the portal. */
  readonly impact?: 'self' | 'team' | 'business' | null;
  readonly participants: readonly Named[];
  readonly createdBy: Named | null;
  readonly pausedUntil: string | null;
  readonly completedAt: string | null;
  readonly reopenUntil: string | null;
  readonly statusChangedAt: string;
  readonly sla: Sla;
  readonly version: number;
  readonly available: readonly AvailableTransition[];
  readonly can: {
    readonly handle: boolean;
    readonly assign: boolean;
    /** Nobody owns it, and this person may take it. */
    readonly claim?: boolean;
    /** Entered by hand, and this person may delete tickets. */
    readonly delete?: boolean;
  };
  /** The API caller's own reference to it. */
  readonly externalId?: string | null;
  /** For a ticket that came through the API: the name of the access that created it, the customer's system. */
  readonly apiClientName?: string | null;
  /** An associated email thread carries public replies, regardless of the ticket's original source. */
  readonly hasMailThread: boolean;
  /** For a ticket made from the web form: what the person filled in, as they wrote it. */
  readonly form?: {
    readonly name: string;
    readonly email: string;
    readonly company: string | null;
  } | null;
  /** The ticket's channel when it is turned off and no mail thread answers instead: it takes no reply. */
  readonly replyChannelOff?:
    | 'feishu'
    | 'slack'
    | 'whatsapp'
    | 'discord'
    | 'teams'
    | 'wechat'
    | 'portal'
    | 'api'
    | null;
  /** The customer portal shows this ticket (portal design §2.3): replies reach the customer there. */
  readonly portalVisible?: boolean;
  /** Who reads it in the portal: the contact, or their whole company when it shares tickets. */
  readonly portalAudience?: 'contact' | 'company' | null;
}

export type EntryType = 'customerMessage' | 'reply' | 'note' | 'activity';

export interface Entry {
  readonly id: string;
  readonly ticketId: string;
  readonly at: string;
  readonly type: EntryType;
  readonly actorType: 'person' | 'agent' | 'system' | 'customer';
  readonly actorId: string | null;
  readonly actor: Named | null;
  readonly content: string | null;
  readonly action: string | null;
  readonly changes:
    | readonly {
        readonly field: string;
        readonly from: unknown;
        readonly to: unknown;
      }[]
    | null;
  readonly customerVisible: boolean;
  /** When its author last corrected it; only an internal note can change. */
  readonly editedAt?: string | null;
  /** When an internal note was deleted, and by whom: its words and files are gone, its place stays. */
  readonly deletedAt?: string | null;
  readonly deletedBy?: { readonly id: string; readonly name: string } | null;
  /** Whether an agent run is behind it: the agent's own change or note, or a reply a person sent from its draft. */
  readonly viaAgent?: boolean;
  /** What that run was doing (`triage`, `investigation`, …), which names the agent's own entries. */
  readonly agentCapability?: string | null;
  /** A reply a colleague sent from the customer agent's draft, its words changed first. */
  readonly agentEdited?: boolean;
  /**
   * For a reply the customer agent sent by itself: `open` while it may be marked wrong, `flagged` once it has been.
   * Absent from an older server.
   */
  readonly agentFlag?: 'open' | 'flagged' | null;
  /** For a reply the customer agent sent by itself, the name Agent settings give it; null when none is set. */
  readonly agentName?: string | null;
  /** The queued agent run behind it: what triage proposed, the draft it was sent from, or the reply an agent sent. */
  readonly agentRunId?: string | null;
  /** The ticket assistant's answer that wrote it, on someone's question: its process opens from here. */
  readonly agentExecutionId?: string | null;
  /** What started the agent behind it (`AgentTrigger`); null for an entry no agent had a part in. */
  readonly trigger?: AgentTrigger | null;
  /** Whose word it ran on: who asked, or who turned the agents on. */
  readonly authorizedBy?: Named | null;
  /** Sent with the entry; entries are append-only, so are their files (attachments design §3.3). */
  readonly files?: readonly AttachedFile[];
  /** A customer message's channel (`email`, a chat channel, `portal`, `api`); null when not known. */
  readonly channel?: string | null;
  /** A reply translated before it was sent: what the colleague wrote, in the team's language. */
  readonly original?: {
    readonly content: string;
    /** Null when its words did not tell which language it was written in. */
    readonly language: string | null;
  } | null;
}

export interface EntryRefs {
  readonly users: Readonly<Record<string, { readonly name: string }>>;
  readonly tags: Readonly<
    Record<string, { readonly name: string; readonly color: TagColor }>
  >;
  readonly substatuses: Readonly<
    Record<
      string,
      {
        readonly key: string;
        readonly name: string | null;
        readonly status: TicketState;
      }
    >
  >;
  readonly services: Readonly<Record<string, { readonly name: string }>>;
  /** Tasks the entries name, by id, with their numbers; absent from an older server, and for a deleted task. */
  readonly tasks?: Readonly<Record<string, { readonly number: number }>>;
}

export interface OptionSubstatus extends SubstatusRef {
  readonly isDefault: boolean;
}

export interface TicketOptions {
  readonly tags: readonly (TagRef & { readonly description: string | null })[];
  readonly substatuses: Readonly<
    Record<TicketState, readonly OptionSubstatus[]>
  >;
}

export interface Tag {
  readonly id: string;
  readonly name: string;
  readonly color: TagColor;
  readonly description: string | null;
  readonly sort: number;
  readonly enabled: boolean;
  readonly ticketCount: number;
  readonly updatedAt: string;
  readonly version: number;
}

export interface Substatus extends SubstatusRef {
  readonly builtIn: boolean;
  readonly isDefault: boolean;
  readonly sort: number;
  readonly enabled: boolean;
  readonly ticketCount: number;
  readonly updatedAt: string;
  readonly version: number;
}

/** What a view that lists tickets passes to the overlays it opens: the create dialog and the ticket page. */
/** The orders the queue beside a ticket offers, as `sort:order`. */
export const QUEUE_SORTS = [
  'attention:desc',
  'updatedAt:desc',
  'createdAt:desc',
  'priority:desc',
  'slaDueAt:asc',
] as const;
export type QueueSort = (typeof QUEUE_SORTS)[number];

/** How much of the viewer's own tickets My tickets shows, its menu's first choices. */
export const OWN_SCOPES = ['unfinished', 'done', 'all'] as const;
export type OwnScope = (typeof OWN_SCOPES)[number];

export interface QueueTools {
  readonly view: TicketView;
  /** The list is the viewer's own, and its menu narrows only that: My tickets. */
  readonly ownOnly?: boolean;
  /** With `ownOnly`: how much of them, unless a view of work or a status narrows them further. */
  readonly ownScope?: OwnScope;
  readonly scopeTarget?: (scope: OwnScope) => {
    readonly pathname: string;
    readonly search: string;
  };
  readonly total: number | undefined;
  /** Where another view of the list is, with the filters and the order it keeps. */
  readonly viewTarget: (view: TicketView) => {
    readonly pathname: string;
    readonly search: string;
  };
  /** Where every ticket in one status is, as the sidebar opens it. */
  readonly statusTarget: (slug: TicketStatusSlug) => {
    readonly pathname: string;
    readonly search: string;
  };
  /** The one status the list is narrowed to, if it is. */
  readonly shownStatus: TicketStatusKey | undefined;
  readonly dimensions: readonly FilterDimension[];
  readonly keyword: FilterKeyword;
  readonly onClearFilters: () => void;
  /** The order in effect: not one of `QUEUE_SORTS` when the address asks for another. */
  readonly sort: string;
  /** The order with no choice made, which this view has by itself. */
  readonly defaultSort: QueueSort;
  readonly onSort: (sort: QueueSort) => void;
  /** Where New ticket opens, for whoever may create one. */
  readonly newTicket?: { readonly pathname: string; readonly search: string };
}

export interface QueueMore {
  readonly hasMore: boolean;
  readonly loading: boolean;
  readonly failed: boolean;
  readonly load: () => void;
}

export interface TicketsOutletContext {
  /** Refreshes the tickets behind, in the background. */
  readonly reload: () => void;
  /** Set by a company's Tickets tab: a new ticket belongs to that company, shown and not chosen. */
  readonly fixedCompany?: Named;
  /** Set by a contact's Tickets tab, with its company: a new ticket is the contact's, shown and not chosen. */
  readonly fixedContact?: Named;
  /** Set by a task page: the ticket opened from it is nested, so its tasks read as plain text (tasks design §3.1). */
  readonly nested?: boolean;
  /** Set by a list of tickets: its rows on screen, which the ticket page lists beside the ticket to move between. */
  readonly queue?: readonly TicketSummary[];
  /** Set by a list of tickets: what the queue beside the ticket offers to change what it lists. */
  readonly queueTools?: QueueTools;
  /** Set by a list of tickets: the queue's next tickets. */
  readonly queueMore?: QueueMore;
  /** Set by a list of tickets whose read failed (and is not being read again): the queue says so, offering `reload`. */
  readonly queueError?: unknown;
  /** Set by a list of tickets: the tags and sub-statuses it read (`useTicketOptions`), so the ticket does not read them again. */
  readonly ticketOptions?: TicketOptionsState;
}

/** The tags and sub-statuses as `useTicketOptions` reads them. */
export interface TicketOptionsState {
  readonly options: TicketOptions | undefined;
  readonly loading: boolean;
  readonly error: unknown;
  readonly reload: () => void;
}

/**
 * What the ticket page passes to what opens over it: its edit dialog, the task dialogs (New task, Link existing task) and a
 * linked task's page, which is nested (tasks design §3.1).
 */
export interface TicketPageOutletContext
  extends
    TasksOutletContext,
    Omit<ApprovalsOutletContext, 'reload' | 'nested' | 'fromTicket'> {
  readonly ticket: TicketDetail;
  /** The ticket the dialog saved, shown at once. */
  readonly onSaved: (ticket: TicketDetail) => void;
  /** The ticket is gone: the page shows its not-found state. */
  readonly onNotFound: () => void;
  readonly focusTitle: () => void;
  /** What a company or contact drawer over the ticket calls once its record is deleted. */
  readonly afterDelete: () => void;
}

export function isOneOfValues<T extends string>(
  values: readonly T[],
  value: string | null | undefined,
): value is T {
  return values.some((item) => item === value);
}
