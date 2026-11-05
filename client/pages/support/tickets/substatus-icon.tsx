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
  new: CirclePlusIcon,
  inProgress: CircleDashedIcon,
  waitingInternal: UsersIcon,
  waitingCustomer: MessageCircleMoreIcon,
  scheduled: CalendarClockIcon,
  resolved: CircleCheckIcon,
  closed: ArchiveIcon,
};

/** A sub-status of one's own takes its status's icon, as the flow diagram draws that status. */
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

/** A sub-status's icon, coloured by the status it belongs to. */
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
