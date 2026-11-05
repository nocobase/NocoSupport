import {
  ArchiveIcon,
  CalendarClockIcon,
  CircleCheckIcon,
  CircleDashedIcon,
  CircleDotIcon,
  CirclePauseIcon,
  CirclePlusIcon,
  MessageCircleMoreIcon,
  UsersIcon,
  type LucideIcon,
} from 'lucide-react';
import type { ReactElement } from 'react';

import { cn } from 'cn';

import type { TicketState } from './types.js';

const BUILT_IN: Readonly<Record<string, LucideIcon>> = {
  pending: CircleDotIcon,
  new: CirclePlusIcon,
  inProgress: CircleDashedIcon,
  waitingInternal: UsersIcon,
  waitingCustomer: MessageCircleMoreIcon,
  scheduled: CalendarClockIcon,
  resolved: CircleCheckIcon,
  closed: ArchiveIcon,
};

/** A status no longer offered, read back from an old ticket's timeline, takes its lifecycle state's icon. */
const OF_STATUS: Readonly<Record<TicketState, LucideIcon>> = {
  pending: CircleDotIcon,
  paused: CirclePauseIcon,
  done: CircleCheckIcon,
};

/** In the colours of the status badges, so the status shows where its name does not. */
const STATUS_COLOR: Readonly<Record<TicketState, string>> = {
  pending: 'text-primary',
  paused: 'text-muted-foreground',
  done: 'text-(--status-success)',
};

/** A status's icon, coloured by the lifecycle state it belongs to. */
export function SubstatusIcon({
  status,
  substatusKey,
  className,
}: {
  readonly status: TicketState;
  readonly substatusKey?: string;
  readonly className?: string;
}): ReactElement {
  const Icon =
    (substatusKey ? BUILT_IN[substatusKey] : undefined) ?? OF_STATUS[status];
  return (
    <Icon
      aria-hidden='true'
      className={cn('size-4 shrink-0', STATUS_COLOR[status], className)}
    />
  );
}

/** The five statuses people read, in the order they are offered; ids are as the seed gives them. */
export const TICKET_STATUSES = [
  { key: 'pending', state: 'pending' },
  { key: 'waitingCustomer', state: 'paused' },
  { key: 'scheduled', state: 'paused' },
  { key: 'resolved', state: 'done' },
  { key: 'closed', state: 'done' },
] as const satisfies readonly {
  readonly key: string;
  readonly state: TicketState;
}[];

export type TicketStatusKey = (typeof TICKET_STATUSES)[number]['key'];

/** One component per status, so a menu entry keeps its icon as the menu is drawn again. */
export const TICKET_STATUS_ICONS = Object.fromEntries(
  TICKET_STATUSES.map(({ key, state }) => [
    key,
    () => <SubstatusIcon status={state} substatusKey={key} />,
  ]),
) as Readonly<Record<TicketStatusKey, () => ReactElement>>;
