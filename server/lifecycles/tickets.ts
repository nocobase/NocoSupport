import {
  defineLifecycle,
  LifecycleError,
  type JsonObject,
  type Lifecycle,
  type LifecycleActor,
  type LifecycleRecord,
  type ParameterGroup,
  type SetContext,
  type TransitionContext,
  type TransitionDefinition,
  type TransitionHookContext,
} from '@nocobase/lifecycle';
import { z } from 'zod';

import {
  slaOnComplete,
  slaOnPause,
  slaOnResume,
  type SlaChanges,
} from '../support/sla.js';
import {
  slaPolicyOfRow,
  slaRecordOf,
  slaValues,
  toDate,
} from '../support/ticket-rows.js';
import { SCHEDULED_SUBSTATUS, type TicketState } from '../support/values.js';

// A ticket's lifecycle state. People read five fixed statuses, the settings dictionary's sub-statuses: pending is the
// one pending state; waiting for the customer and postponed (`scheduled`) are paused; resolved and closed are done.
// Moving between two of one state is a self-transition, so it is logged and versioned like any other change.
// The lifecycle, transition and state names are stored in the log: never rename them.

export const TICKET_LIFECYCLE = 'tickets';

export interface Ticket extends LifecycleRecord {
  readonly status: TicketState;
  readonly substatusId: string;
  readonly pausedUntil?: string | null;
  readonly pausedAt?: string | null;
  readonly completedAt?: string | null;
}

export interface TicketParameters {
  /** How many days after completion a ticket may still be reopened. */
  readonly reopenWithinDays: number;
  /** Whether tickets waiting for the customer remind their owner and close by themselves. */
  readonly waitingCustomerEnabled: boolean;
  /** Calendar days of waiting for the customer after which the owner is reminded. */
  readonly remindAfterDays: number;
  /** Calendar days of waiting for the customer after which the ticket closes; more than `remindAfterDays`. */
  readonly closeAfterDays: number;
  /** Whether a completed task brings its linked tickets back to their owners. */
  readonly taskReturnEnabled: boolean;
}

export interface SubstatusRef {
  readonly id: string;
  readonly status: TicketState;
  readonly key: string;
  readonly enabled: boolean;
  readonly isDefault: boolean;
}

export interface TicketActivity {
  readonly ticketId: string;
  readonly at: Date;
  readonly actor: LifecycleActor;
  readonly action: string;
  readonly changes: readonly {
    readonly field: string;
    readonly from: unknown;
    readonly to: unknown;
  }[];
}

/** What the lifecycle reads and writes outside the ticket, bound to the transition's transaction. */
export interface TicketLifecycleServices {
  readonly substatuses: {
    find(id: string): Promise<SubstatusRef | undefined>;
    defaultOf(status: TicketState): Promise<SubstatusRef | undefined>;
    byKey(status: TicketState, key: string): Promise<SubstatusRef | undefined>;
  };
  readonly timeline: {
    activity(entry: TicketActivity): Promise<void>;
  };
  readonly nextResponses: {
    /** Ends the round the ticket had running as it stood before the transition, if any. */
    ended(previous: Ticket, now: Date): Promise<void>;
  };
}

export interface TicketTypes {
  record: Ticket;
  state: TicketState;
  parameters: TicketParameters;
  services: TicketLifecycleServices;
}

export const REOPEN_WINDOW_DEFAULT = 7;

export const WAITING_CUSTOMER_SUBSTATUS = 'waitingCustomer';
export const CLOSED_SUBSTATUS = 'closed';

export const TICKET_PARAMETER_DEFAULTS: TicketParameters = {
  reopenWithinDays: REOPEN_WINDOW_DEFAULT,
  waitingCustomerEnabled: true,
  remindAfterDays: 3,
  closeAfterDays: 7,
  taskReturnEnabled: true,
};

/** The fewest days `closeAfterDays` allows: the auto-close trigger looks at tickets idle at least this long. */
export const MIN_CLOSE_AFTER_DAYS = 2;

const reopening: ParameterGroup = {
  key: 'reopening',
  title: 'Reopening',
  schemaVersion: 1,
  fields: {
    reopenWithinDays: {
      type: 'number',
      title: 'Reopen within (days)',
      minimum: 1,
      maximum: 90,
      readMode: 'live',
      bindings: [{ transition: 'reopen' }],
      parse: (value) => z.number().int().min(1).max(90).parse(value),
    },
  },
};

// A ticket paused as "waiting for the customer" reminds its owner after `remindAfterDays` (the reminder sweep) and
// closes after `closeAfterDays` (`autoClose`, fired by the `closeSilent` trigger). Both count calendar days from the
// ticket's last status or sub-status change (`statusChangedAt`): changing the sub-status, even back to waiting for the
// customer, is a self-transition and starts the wait again. A change applies from the next sweep; tickets already
// closed are not reopened.
const waitingCustomer: ParameterGroup = {
  key: 'waitingCustomer',
  title: 'Waiting for the customer',
  schemaVersion: 1,
  fields: {
    waitingCustomerEnabled: {
      type: 'boolean',
      title: 'Remind and close automatically',
      readMode: 'live',
      bindings: [{ state: 'paused' }, { transition: 'autoClose' }],
      parse: (value) => z.boolean().parse(value),
    },
    remindAfterDays: {
      type: 'number',
      title: 'Remind the owner after (days)',
      minimum: 1,
      maximum: 60,
      readMode: 'live',
      bindings: [{ state: 'paused' }],
      parse: (value) => z.number().int().min(1).max(60).parse(value),
    },
    closeAfterDays: {
      type: 'number',
      title: 'Close after (days)',
      minimum: MIN_CLOSE_AFTER_DAYS,
      maximum: 90,
      readMode: 'live',
      bindings: [{ transition: 'autoClose' }],
      parse: (value) =>
        z.number().int().min(MIN_CLOSE_AFTER_DAYS).max(90).parse(value),
    },
  },
  sameReadMode: [['remindAfterDays', 'closeAfterDays']],
  validate: (values) => {
    if (Number(values.closeAfterDays) <= Number(values.remindAfterDays))
      throw new Error('closeAfterDays must be greater than remindAfterDays.');
  },
};

// When a task is completed, the owner of each linked ticket still open is told in their inbox. The status stays.
const taskReturn: ParameterGroup = {
  key: 'taskReturn',
  title: 'Tell the owner when a task is done',
  schemaVersion: 1,
  fields: {
    taskReturnEnabled: {
      type: 'boolean',
      title: 'Tell owners when their task is done',
      readMode: 'live',
      bindings: [{ state: 'pending' }],
      parse: (value) => z.boolean().parse(value),
    },
  },
};

type Context = TransitionContext<TicketTypes>;

function invalid(field: string, message: string): never {
  throw new LifecycleError('INVALID_INPUT', message, {
    problems: [{ field, message }],
  });
}

/** The longest reason a person may give for postponing a ticket. */
const MAX_PAUSED_REASON = 500;

/** Checks the shape of the inputs every transition may take; whether they refer to anything is checked in `set`. */
function inputShape(required: boolean) {
  return (input: JsonObject) => {
    const problems: { field: string; message: string }[] = [];
    const { substatusId, pausedUntil, pausedReason } = input;
    if (substatusId === undefined || substatusId === null) {
      if (required)
        problems.push({
          field: 'substatusId',
          message: 'Choose a sub-status.',
        });
    } else if (
      typeof substatusId !== 'string' ||
      !substatusId ||
      substatusId.length > 36
    )
      problems.push({ field: 'substatusId', message: 'Unknown sub-status.' });
    if (
      pausedUntil !== undefined &&
      pausedUntil !== null &&
      (typeof pausedUntil !== 'string' || !toDate(pausedUntil))
    )
      problems.push({
        field: 'pausedUntil',
        message: 'Enter a date and time.',
      });
    if (
      pausedReason !== undefined &&
      pausedReason !== null &&
      (typeof pausedReason !== 'string' ||
        pausedReason.length > MAX_PAUSED_REASON)
    )
      problems.push({
        field: 'pausedReason',
        message: `Enter a reason of at most ${MAX_PAUSED_REASON} characters.`,
      });
    return problems;
  };
}

/** The sub-status the input names, or the state's default; it must be enabled and belong to `state`. */
async function substatusFor(
  { input, services }: Context,
  state: TicketState,
): Promise<SubstatusRef> {
  const id = typeof input.substatusId === 'string' ? input.substatusId : null;
  const substatus = id
    ? await services.substatuses.find(id)
    : await services.substatuses.defaultOf(state);
  if (!substatus || substatus.status !== state || !substatus.enabled)
    invalid('substatusId', 'Choose an enabled sub-status of this status.');
  return substatus;
}

/** `pausedUntil` is required, and in the future, exactly for the scheduled sub-status. */
function pausedUntilFor(
  { input, now }: Context,
  substatus: SubstatusRef,
): Date | null {
  const value =
    typeof input.pausedUntil === 'string' ? toDate(input.pausedUntil) : null;
  if (substatus.key !== SCHEDULED_SUBSTATUS) {
    if (value)
      invalid('pausedUntil', 'Only a scheduled ticket waits until a time.');
    return null;
  }
  if (!value) invalid('pausedUntil', 'Choose when the ticket wakes up.');
  if (value <= now) invalid('pausedUntil', 'Choose a time in the future.');
  return value;
}

function sla(
  record: Ticket,
  now: Date,
  apply: typeof slaOnPause,
): Record<string, unknown> {
  const changes: SlaChanges = apply(
    slaPolicyOfRow(record),
    slaRecordOf(record),
    now,
  );
  return slaValues(changes);
}

/**
 * The SLA of a ticket going to paused. From done it is reopened first, so the time it was done does not count, and its
 * completion is undone.
 */
function slaToPaused(record: Ticket, now: Date): Record<string, unknown> {
  const policy = slaPolicyOfRow(record);
  const current = slaRecordOf(record);
  const reopened =
    record.status === 'done' ? slaOnResume(policy, current, now) : null;
  const paused = slaOnPause(
    policy,
    reopened ? { ...current, ...reopened } : current,
    now,
  );
  return slaValues({ ...reopened, ...paused });
}

/** Back to pending: resumed by a person, woken by the schedule, or by a customer's message. */
function toPending(useInput: boolean) {
  return async (context: SetContext<TicketTypes>) => {
    const substatus = await substatusFor(
      useInput ? context : { ...context, input: {} },
      'pending',
    );
    return {
      substatusId: substatus.id,
      pausedUntil: null,
      ...sla(context.record, context.now, slaOnResume),
      updatedAt: context.now,
    };
  };
}

/** Completion settles every timer: a next response still owed counts as given now, so its round ends here. */
async function recordCompletion(
  context: TransitionHookContext<TicketTypes>,
): Promise<void> {
  await context.services.nextResponses.ended(context.previous, context.now);
  await recordActivity(context);
}

/** The timeline entry of a transition, written in its transaction. */
async function recordActivity({
  record,
  previous,
  from,
  to,
  actor,
  input,
  services,
  now,
}: TransitionHookContext<TicketTypes>): Promise<void> {
  const changes: { field: string; from: unknown; to: unknown }[] = [];
  if (from !== to) changes.push({ field: 'status', from, to });
  if (previous.substatusId !== record.substatusId || from !== to)
    changes.push({
      field: 'substatusId',
      from: previous.substatusId,
      to: record.substatusId,
    });
  const before = toDate(previous.pausedUntil)?.toISOString() ?? null;
  const after = toDate(record.pausedUntil)?.toISOString() ?? null;
  if (before !== after)
    changes.push({ field: 'pausedUntil', from: before, to: after });
  // Why it was postponed: not a field of the ticket, only what the timeline says.
  const reason =
    after && typeof input.pausedReason === 'string'
      ? input.pausedReason.trim()
      : '';
  if (reason) changes.push({ field: 'pausedReason', from: null, to: reason });
  await services.timeline.activity({
    ticketId: String(record.id),
    at: now,
    actor,
    action: from === to ? 'substatusChanged' : 'statusChanged',
    changes,
  });
}

/** A change of sub-status that keeps the status. */
function changeSubstatus(
  state: TicketState,
  title: string,
): TransitionDefinition<TicketTypes> {
  return {
    title,
    from: state,
    to: state,
    validate: inputShape(true),
    set: async (context) => {
      const substatus = await substatusFor(context, state);
      return {
        substatusId: substatus.id,
        ...(state === 'paused'
          ? { pausedUntil: pausedUntilFor(context, substatus) }
          : {}),
        updatedAt: context.now,
      };
    },
    onTransition: recordActivity,
  };
}

const DAY = 86_400_000;

/** The last instant a done ticket may be reopened, or null when it is not done. */
export function reopenUntil(
  completedAt: unknown,
  reopenWithinDays: number,
): Date | null {
  const completed = toDate(completedAt);
  return completed
    ? new Date(completed.getTime() + reopenWithinDays * DAY)
    : null;
}

export const ticketLifecycle: Lifecycle<TicketTypes> =
  defineLifecycle<TicketTypes>({
    name: TICKET_LIFECYCLE,
    initial: 'pending',
    states: ['pending', 'paused', 'done'],
    parameters: TICKET_PARAMETER_DEFAULTS,
    parameterConfiguration: {
      readMode: 'live',
      groups: [reopening, waitingCustomer, taskReturn],
    },
    transitions: {
      pause: {
        title: 'Pause',
        from: ['pending', 'done'],
        to: 'paused',
        validate: inputShape(false),
        set: async (context) => {
          const substatus = await substatusFor(context, 'paused');
          return {
            substatusId: substatus.id,
            pausedUntil: pausedUntilFor(context, substatus),
            ...slaToPaused(context.record, context.now),
            updatedAt: context.now,
          };
        },
        onTransition: recordActivity,
      },
      resume: {
        title: 'Resume',
        from: 'paused',
        to: 'pending',
        validate: inputShape(false),
        set: toPending(true),
        onTransition: recordActivity,
      },
      // Fired by the sweep once a scheduled ticket's time has come.
      wake: {
        title: 'Wake up',
        from: 'paused',
        to: 'pending',
        manual: false,
        guard: ({ record, now }) => {
          const until = toDate(record.pausedUntil);
          return (
            (until !== null && until <= now) || {
              code: 'NOT_DUE',
              message: 'The ticket is not due to wake up yet.',
              kind: 'precondition',
            }
          );
        },
        set: toPending(false),
        onTransition: recordActivity,
      },
      // Fired when a customer's message is recorded on a paused ticket, in the same transaction.
      customerReplied: {
        title: 'Customer replied',
        from: 'paused',
        to: 'pending',
        manual: false,
        set: toPending(false),
        onTransition: recordActivity,
      },
      complete: {
        title: 'Complete',
        from: ['pending', 'paused'],
        to: 'done',
        validate: inputShape(false),
        set: async (context) => {
          const substatus = await substatusFor(context, 'done');
          return {
            substatusId: substatus.id,
            pausedUntil: null,
            ...sla(context.record, context.now, slaOnComplete),
            updatedAt: context.now,
          };
        },
        onTransition: recordCompletion,
      },
      // The customer confirms in the portal that the problem is solved: the done default sub-status, as the customer.
      customerResolved: {
        title: 'Customer resolved',
        from: ['pending', 'paused'],
        to: 'done',
        manual: false,
        set: async (context) => {
          const substatus = await substatusFor(
            { ...context, input: {} },
            'done',
          );
          return {
            substatusId: substatus.id,
            pausedUntil: null,
            ...sla(context.record, context.now, slaOnComplete),
            updatedAt: context.now,
          };
        },
        onTransition: recordCompletion,
      },
      reopen: {
        title: 'Reopen',
        from: 'done',
        to: 'pending',
        // The reopening period limits a customer's reply, which the portal's route checks; a person is not limited.
        validate: inputShape(false),
        set: toPending(true),
        onTransition: recordActivity,
      },
      // Fired by the `closeSilent` trigger: a ticket waiting for the customer for `closeAfterDays` closes, as the
      // system, with the `closed` sub-status. Only while the preset is on and the ticket still waits for the customer.
      autoClose: {
        title: 'Close after no reply',
        from: 'paused',
        to: 'done',
        manual: false,
        guard: async ({ record, parameters, services, now }) => {
          if (!parameters.waitingCustomerEnabled)
            return {
              code: 'AUTO_CLOSE_OFF',
              message: 'Closing tickets after no reply is turned off.',
              kind: 'precondition',
            };
          const substatus = await services.substatuses.find(
            String(record.substatusId),
          );
          if (substatus?.key !== WAITING_CUSTOMER_SUBSTATUS)
            return {
              code: 'NOT_WAITING_CUSTOMER',
              message: 'The ticket is not waiting for the customer.',
              kind: 'precondition',
            };
          const since = toDate(record.statusChangedAt);
          return (
            (since !== null &&
              now.getTime() - since.getTime() >=
                parameters.closeAfterDays * DAY) || {
              code: 'NOT_DUE',
              message: `The ticket closes after ${parameters.closeAfterDays} days without a reply.`,
              kind: 'precondition',
            }
          );
        },
        set: async (context) => {
          const closed =
            (await context.services.substatuses.byKey(
              'done',
              CLOSED_SUBSTATUS,
            )) ?? (await context.services.substatuses.defaultOf('done'));
          if (!closed) invalid('substatusId', 'No done sub-status exists.');
          return {
            substatusId: closed.id,
            pausedUntil: null,
            ...sla(context.record, context.now, slaOnComplete),
            updatedAt: context.now,
          };
        },
        onTransition: async (context) => {
          await context.services.nextResponses.ended(
            context.previous,
            context.now,
          );
          await context.services.timeline.activity({
            ticketId: String(context.record.id),
            at: context.now,
            actor: context.actor,
            action: 'autoClosed',
            changes: [
              { field: 'status', from: context.from, to: context.to },
              {
                field: 'substatusId',
                from: context.previous.substatusId,
                to: context.record.substatusId,
              },
              {
                field: 'closeAfterDays',
                from: null,
                to: context.parameters.closeAfterDays,
              },
            ],
          });
        },
      },
      changePendingSubstatus: changeSubstatus('pending', 'Change sub-status'),
      changePausedSubstatus: changeSubstatus('paused', 'Change sub-status'),
      changeDoneSubstatus: changeSubstatus('done', 'Change sub-status'),
    },
    triggers: {
      // Looks at tickets paused for at least the fewest days `closeAfterDays` allows; `autoClose`'s guard then reads
      // the configured days, the switch and the sub-status, so the trigger follows the live parameters.
      closeSilent: {
        transition: 'autoClose',
        when: 'paused',
        after: () => MIN_CLOSE_AFTER_DAYS * DAY,
      },
    },
  });
