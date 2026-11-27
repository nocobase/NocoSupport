import {
  AlarmClockIcon,
  ArchiveIcon,
  CircleCheckIcon,
  CircleDashedIcon,
  CircleIcon,
  CirclePauseIcon,
  CirclePlusIcon,
  HourglassIcon,
  UsersIcon,
  type LucideIcon,
} from 'lucide-react';
import type { ReactElement } from 'react';

import { cn } from 'cn';

import type { TicketState } from './types.js';

// Each says what it means at a glance: an empty circle still to be done, which Resolved ticks; an hourglass waiting on
// the customer; an alarm clock for a ticket put off until its time comes back.
const BUILT_IN: Readonly<Record<string, LucideIcon>> = {
  open: CircleIcon,
  new: CirclePlusIcon,
  inProgress: CircleDashedIcon,
  waitingInternal: UsersIcon,
  waitingCustomer: HourglassIcon,
  scheduled: AlarmClockIcon,
  resolved: CircleCheckIcon,
  closed: ArchiveIcon,
};

/** A status no longer offered, read back from an old ticket's timeline, takes its lifecycle state's icon. */
const OF_STATUS: Readonly<Record<TicketState, LucideIcon>> = {
  open: CircleIcon,
  paused: CirclePauseIcon,
  done: CircleCheckIcon,
};

/** In the colours of the status badges, so the status shows where its name does not. */
const STATUS_COLOR: Readonly<Record<TicketState, string>> = {
  open: 'text-primary',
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
