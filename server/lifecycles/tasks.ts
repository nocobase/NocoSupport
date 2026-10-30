import {
  defineLifecycle,
  type Lifecycle,
  type LifecycleActor,
  type LifecycleRecord,
  type LifecycleTransaction,
  type TransitionHookContext,
} from '@nocobase/lifecycle';

// A task's status: to do, done or cancelled. Done and cancelled tasks can be taken up again. Every change is written
// to the task's timeline and to the timeline of each ticket it is linked to, in the same transaction. The lifecycle,
// transition and state names are stored in the log: never rename them.

export const TASK_LIFECYCLE = 'tasks';

export const TASK_STATES = ['todo', 'done', 'cancelled'] as const;
export type TaskState = (typeof TASK_STATES)[number];

export interface Task extends LifecycleRecord {
  readonly status: TaskState;
  readonly title: string;
}

export interface Change {
  readonly field: string;
  readonly from: unknown;
  readonly to: unknown;
}

export interface TaskActivity {
  readonly at: Date;
  readonly actor: LifecycleActor;
  readonly action: string;
  readonly changes: readonly Change[];
}

/** What the lifecycle writes outside the task, bound to the transition's transaction. */
export interface TaskLifecycleServices {
  readonly timeline: {
    task(taskId: string, entry: TaskActivity): Promise<void>;
    /** The ids of the tickets the task is linked to. */
    linkedTickets(taskId: string): Promise<readonly string[]>;
    /** Writes the entry on the ticket's timeline and moves the ticket's `updatedAt`. */
    ticket(ticketId: string, entry: TaskActivity): Promise<void>;
  };
  readonly tickets: {
    /**
     * The tickets workflow's `taskReturn` preset, in this transaction: the task's open tickets are told, and one
     * waiting internally resumes. Never fails the completion.
     */
    taskCompleted(input: {
      readonly taskId: string;
      readonly title: string;
      readonly actorId: string | null;
      readonly entryId: string;
      readonly tx: LifecycleTransaction;
    }): Promise<void>;
  };
}

export interface TaskTypes {
  record: Task;
  state: TaskState;
  services: TaskLifecycleServices;
}

/** The task's own entry, and one on every linked ticket naming the task, since a ticket may outlive it. */
async function recordActivity({
  record,
  from,
  to,
  actor,
  services,
  now,
}: TransitionHookContext<TaskTypes>): Promise<void> {
  const id = String(record.id);
  await services.timeline.task(id, {
    at: now,
    actor,
    action: 'statusChanged',
    changes: [{ field: 'status', from, to }],
  });
  // The task's title is kept as text: the ticket's timeline outlives the task.
  const title = String(record.title);
  for (const ticketId of await services.timeline.linkedTickets(id))
    await services.timeline.ticket(ticketId, {
      at: now,
      actor,
      action: 'taskStatusChanged',
      changes: [
        { field: 'taskId', from: id, to: id },
        { field: 'taskTitle', from: title, to: title },
        { field: 'status', from, to },
      ],
    });
}

const finish = ({ now }: { now: Date }) => ({
  completedAt: now,
  updatedAt: now,
});
const touch = ({ now }: { now: Date }) => ({ updatedAt: now });
const takeUp = ({ now }: { now: Date }) => ({
  completedAt: null,
  updatedAt: now,
});

export const taskLifecycle: Lifecycle<TaskTypes> = defineLifecycle<TaskTypes>({
  name: TASK_LIFECYCLE,
  initial: 'todo',
  states: ['todo', 'done', 'cancelled'],
  transitions: {
    complete: {
      title: 'Complete',
      from: 'todo',
      to: 'done',
      set: finish,
      onTransition: async (context) => {
        await recordActivity(context);
        await context.services.tickets.taskCompleted({
          taskId: String(context.record.id),
          title: String(context.record.title),
          actorId: context.actor.system ? null : context.actor.id,
          entryId: context.entry.id,
          tx: context.tx,
        });
      },
    },
    cancel: {
      title: 'Cancel',
      from: 'todo',
      to: 'cancelled',
      set: touch,
      onTransition: recordActivity,
    },
    reopen: {
      title: 'Reopen',
      from: 'done',
      to: 'todo',
      set: takeUp,
      onTransition: recordActivity,
    },
    restore: {
      title: 'Restore',
      from: 'cancelled',
      to: 'todo',
      set: touch,
      onTransition: recordActivity,
    },
  },
});
