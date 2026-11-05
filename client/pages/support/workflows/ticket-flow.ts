import type { TicketState } from '../tickets/types.js';

export interface FlowStatus {
  readonly status: TicketState;
  readonly key: string;
  readonly name: string | null;
  readonly isDefault: boolean;
}

export type FlowTransition =
  | 'customerReplied'
  | 'wake'
  | 'autoClose'
  | 'taskReturned'
  | 'reopen'
  | 'customerResolved';

/** Who makes each change, by the colour of its line. */
export const FLOW_TONES: Readonly<Record<FlowTransition, 'info' | 'warning'>> =
  {
    customerReplied: 'info',
    reopen: 'info',
    customerResolved: 'info',
    wake: 'warning',
    autoClose: 'warning',
    taskReturned: 'warning',
  };

/** The parameter group a line's chip opens, when the change has one. */
export const FLOW_PARAMETER_GROUPS: Readonly<
  Partial<Record<FlowTransition, string>>
> = {
  autoClose: 'waitingCustomer',
  taskReturned: 'taskReturn',
  reopen: 'reopening',
};

export interface FlowRoute {
  readonly transition: FlowTransition;
  /** Statuses a line starts at. */
  readonly fromStatuses: readonly FlowStatus[];
  /** Groups a line starts at, for a change that holds for every status in them, a custom status included. */
  readonly fromGroups: readonly TicketState[];
  readonly to: FlowStatus;
}

export type FlowColumns = Readonly<Record<TicketState, readonly FlowStatus[]>>;

const PENDING_ORDER = ['new', 'inProgress', 'waitingInternal'];
const CUSTOM = Number.MAX_SAFE_INTEGER;

function rank(order: readonly string[], key: string): number {
  const index = order.indexOf(key);
  return index < 0 ? CUSTOM : index;
}

/**
 * Each group's statuses as the diagram places them, the routes depending on it: the done group's default and the
 * scheduled status go last, where the lines to and from them cross no other status.
 */
export function ticketFlowColumns(
  statuses: readonly FlowStatus[],
): FlowColumns {
  const of = (group: TicketState) =>
    statuses.filter((item) => item.status === group);
  return {
    pending: [...of('pending')].sort(
      (a, b) => rank(PENDING_ORDER, a.key) - rank(PENDING_ORDER, b.key),
    ),
    paused: [...of('paused')].sort(
      (a, b) =>
        Number(a.key === 'scheduled') - Number(b.key === 'scheduled') ||
        rank(['waitingCustomer'], a.key) - rank(['waitingCustomer'], b.key),
    ),
    done: [...of('done')].sort(
      (a, b) =>
        Number(a.isDefault) - Number(b.isDefault) ||
        rank(['closed'], a.key) - rank(['closed'], b.key),
    ),
  };
}

/**
 * Every change no person makes by choosing a status, at the level of statuses, where the lifecycle only knows groups.
 * This restates `server/lifecycles/tickets.ts` and the portal's reply route (`server/routes/support/portal.ts`) by hand;
 * `tests/client/support-ticket-settings.test.tsx` fails when a transition only server code fires is missing here.
 */
export function ticketFlowRoutes(
  statuses: readonly FlowStatus[],
  parameters: Readonly<Record<string, unknown>>,
): readonly FlowRoute[] {
  const { pending, paused, done } = ticketFlowColumns(statuses);
  const find = (column: readonly FlowStatus[], key: string) =>
    column.find((item) => item.key === key);
  // As `toPending` in the lifecycle: in progress, or the default if that one is disabled.
  const backTo =
    find(pending, 'inProgress') ??
    pending.find((item) => item.isDefault) ??
    pending[0];
  const finishAt = done[done.length - 1];
  const routes: FlowRoute[] = [];
  if (backTo) {
    if (paused.length > 0)
      routes.push({
        transition: 'customerReplied',
        fromStatuses: [],
        fromGroups: ['paused'],
        to: backTo,
      });
    const scheduled = find(paused, 'scheduled');
    if (scheduled)
      routes.push({
        transition: 'wake',
        fromStatuses: [scheduled],
        fromGroups: [],
        to: backTo,
      });
    const waitingInternal = find(pending, 'waitingInternal');
    if (
      parameters.taskReturnEnabled !== false &&
      waitingInternal &&
      waitingInternal !== backTo
    )
      routes.push({
        transition: 'taskReturned',
        fromStatuses: [waitingInternal],
        fromGroups: [],
        to: backTo,
      });
    // The portal takes no message on a closed ticket; on any other finished one a message reopens it in time.
    const reopenable = done.filter((item) => item.key !== 'closed');
    if (reopenable.length > 0)
      routes.push({
        transition: 'reopen',
        fromStatuses: reopenable,
        fromGroups: [],
        to: backTo,
      });
  }
  if (finishAt) {
    const waitingCustomer = find(paused, 'waitingCustomer');
    if (parameters.waitingCustomerEnabled !== false && waitingCustomer)
      routes.push({
        transition: 'autoClose',
        fromStatuses: [waitingCustomer],
        fromGroups: [],
        to: find(done, 'closed') ?? finishAt,
      });
    const groups = (['pending', 'paused'] as const).filter(
      (group) => (group === 'pending' ? pending : paused).length > 0,
    );
    if (groups.length > 0)
      routes.push({
        transition: 'customerResolved',
        fromStatuses: [],
        fromGroups: groups,
        to: finishAt,
      });
  }
  return routes;
}
