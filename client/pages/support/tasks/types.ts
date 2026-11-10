import type { AttachedFile } from '../attachments/types.js';
import type {
  AvailableTransition,
  SubstatusRef,
  TicketState,
} from '../tickets/types.js';
import type { CompanySummary, Named } from '../types.js';

// The shapes the tasks endpoints answer (server/routes/support/task-schemas.ts).

export const TASK_STATES = ['todo', 'done'] as const;
export const TASK_VIEWS = ['mine', 'all'] as const;
export const TASK_LIFECYCLE = 'tasks';

export type TaskState = (typeof TASK_STATES)[number];
export type TaskView = (typeof TASK_VIEWS)[number];

export interface TicketRef {
  readonly id: string;
  readonly number: number;
  readonly title: string;
}

/** Where a task lives when it is not ours: its title, description and status follow that record. */
export interface TaskExternal {
  readonly platform: string;
  /** `Owner/Repo#12`, as GitHub writes it. */
  readonly key: string;
  readonly kind: 'issue' | 'pull';
  readonly url: string;
  readonly syncStatus: 'synced' | 'failed';
  readonly syncError: string | null;
  readonly syncedAt: string | null;
}

/** A connected platform a new task can follow an issue on. */
export interface TaskExternalPlatform {
  readonly platform: string;
  readonly defaultRepo: string | null;
}

export interface TaskSummary {
  readonly id: string;
  /** Shown as `T-<number>`. */
  readonly number: number;
  readonly title: string;
  readonly status: TaskState;
  readonly external?: TaskExternal | null;
  readonly ownerId: string;
  readonly owner: Named | null;
  readonly dueAt: string | null;
  readonly overdue: boolean;
  readonly ticketCount: number;
  /** The first three linked tickets. */
  readonly tickets: readonly TicketRef[];
  readonly completedAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface LinkedTicket extends TicketRef {
  readonly status: TicketState;
  readonly substatus: SubstatusRef | null;
  readonly ownerId: string | null;
  /** When the ticket last changed. */
  readonly updatedAt: string;
  /** As a ticket row shows it: the short name where space is tight, and the logo. */
  readonly company:
    (Named & Partial<Pick<CompanySummary, 'shortName' | 'logo'>>) | null;
}

export interface TaskDetail extends Omit<TaskSummary, 'tickets'> {
  readonly description: string | null;
  /** The files the description was written with. */
  readonly descriptionFiles?: readonly AttachedFile[];
  readonly createdById: string | null;
  readonly createdBy: Named | null;
  readonly statusChangedAt: string;
  readonly version: number;
  /** Every linked ticket. */
  readonly tickets: readonly LinkedTicket[];
  readonly available: readonly AvailableTransition[];
  readonly can: { readonly handle: boolean; readonly delete: boolean };
  /** What this caller could link the task to, when it is ours and GitHub is connected. */
  readonly linkable?: {
    readonly platform: string;
    readonly defaultRepo: string | null;
  } | null;
}

/** A task on a ticket's Tasks card. */
export interface LinkedTask extends TaskSummary {
  readonly description: string | null;
  readonly canUnlink: boolean;
}

export interface TicketOption extends TicketRef {
  readonly status: TicketState;
  readonly substatus: SubstatusRef | null;
  readonly company: Named | null;
}

export interface TaskEntry {
  readonly id: string;
  readonly taskId: string;
  readonly at: string;
  readonly type: 'note' | 'activity';
  readonly actorType: 'person' | 'system';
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
  /** Sent with the note; notes are append-only, so are their files (attachments design §3.6). */
  readonly files?: readonly AttachedFile[];
}

export interface TaskEntryRefs {
  readonly users: Readonly<Record<string, { readonly name: string }>>;
  readonly tickets: Readonly<Record<string, TicketRef>>;
}

export interface TaskEntriesBody {
  readonly data: TaskEntry[];
  readonly meta: {
    readonly hasMore: boolean;
    readonly cursor: string | null;
    readonly refs: TaskEntryRefs;
  };
}

/**
 * What a view that opens tasks passes to them: a tasks list or tab, or a ticket page. The task page and the dialogs
 * over it call these after a write so the view behind shows it on return (design §3.4).
 */
export interface TasksOutletContext {
  /** Refreshes what the view shows, in the background. */
  readonly reload: () => void;
  /** Where focus goes once a task opened from this view was deleted and the view shows again (design §3.6). */
  readonly focusAfterDelete?: () => void;
  /** Set by a ticket page: the task opened from it is nested, so its tickets read as plain text (design §3.1). */
  readonly nested?: boolean;
  /** Set by a ticket page: a task created here is linked to this ticket (design §3.3), shown with how it stands. */
  readonly fromTicket?: TicketRef & {
    readonly substatus?: SubstatusRef | null;
  };
  /** Set by a ticket page: the task a dialog just linked or created, to focus in the Tasks card. */
  readonly focusTask?: (taskId: string) => void;
}

/** What the task page passes to the dialogs and the ticket page over it. */
export interface TaskPageOutletContext {
  readonly task: TaskDetail;
  readonly onSaved: (task: TaskDetail) => void;
  readonly onNotFound: () => void;
  readonly focusTitle: () => void;
  /** Reloads the task and its timeline (a ticket linked from the dialog). */
  readonly reload: () => void;
  /** The ticket a dialog just linked, to focus in the Linked tickets card. */
  readonly focusTicket: (ticketId: string) => void;
  /** A ticket page over this task page is nested: its tasks read as plain text. */
  readonly nested: true;
}

/** Still to do and past its due time, by the clock (design §3.11). */
export function isOverdue(
  task: { readonly status: TaskState; readonly dueAt: string | null },
  now: number,
): boolean {
  return (
    task.status === 'todo' &&
    task.dueAt !== null &&
    new Date(task.dueAt).getTime() < now
  );
}
