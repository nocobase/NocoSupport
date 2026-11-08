import { useTranslation } from '@nocobase/i18n/client';
import { ChevronRightIcon, Github, TicketsIcon } from 'lucide-react';
import { type ReactElement, useState } from 'react';
import { Link, type To } from 'react-router';

import { buttonVariants } from '#components/ui/button';
import { Checkbox } from '#components/ui/checkbox';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '#components/ui/collapsible';
import { Skeleton } from '#components/ui/skeleton';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '#components/ui/tooltip';
import { cn } from 'cn';

import { OverdueBadge } from '../badges.js';
import { InitialAvatar } from '../initial-avatar.js';
import { ROW_STACK, rowSkeletonClass, RULED_ROW } from '../list-row-styles.js';
import { useTicketFormat } from '../tickets/format.js';
import { TASK_CHECKBOX } from './task-mark.js';
import { TaskSource } from './task-source.js';
import { isOverdue, type TaskSummary, type TicketRef } from './types.js';

// A task on the tasks list: one ruled line whose title's link is stretched over it. Its checkbox ticks it off on the
// left; what it is for, as chips, and who has it are on the right.

/** How many of a task's tickets get a chip; the rest are counted. */
const TICKET_CHIPS = 2;

const CHIP =
  'inline-flex h-6 min-w-0 shrink items-center gap-1.5 rounded-md border bg-background px-2 text-xs';

/** A linked ticket. Plain: the row opens the task, whose page links its tickets (design §3.2). */
function TicketChip({ ticket }: { readonly ticket: TicketRef }): ReactElement {
  const format = useTicketFormat();
  const number = format.number(ticket.number);
  return (
    <span className={cn(CHIP, 'max-w-56')} title={`${number} ${ticket.title}`}>
      <TicketsIcon
        aria-hidden='true'
        className='size-3.5 shrink-0 text-muted-foreground'
      />
      <span className='shrink-0 text-muted-foreground tabular-nums'>
        {number}
      </span>
      <span className='truncate'>{ticket.title}</span>
    </span>
  );
}

/** One task's line. Without `onToggle` its checkbox only says how it stands. */
export function TaskRow({
  task,
  to,
  now,
  busy,
  onToggle,
}: {
  readonly task: TaskSummary;
  readonly to: To;
  /** The overdue marker follows the clock between loads (design §3.11). */
  readonly now: number;
  /** A task is being ticked off: one at a time. */
  readonly busy: boolean;
  readonly onToggle?: (task: TaskSummary) => void;
}): ReactElement {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const done = task.status === 'done';
  const chips = task.tickets.slice(0, TICKET_CHIPS);
  const more = task.ticketCount - chips.length;
  return (
    <li
      className={cn(
        RULED_ROW,
        'md:min-h-12 md:py-2',
        // The link's focus shows on the whole row it opens.
        'has-[[data-slot=task-row-link]:focus-visible]:ring-[3px] has-[[data-slot=task-row-link]:focus-visible]:ring-ring/50',
      )}
    >
      <div className='flex min-w-0 items-center gap-3 md:flex-1'>
        <Checkbox
          // Over the link that fills the row.
          className={cn('relative z-10', TASK_CHECKBOX)}
          checked={done}
          // An issue on GitHub says when it is done.
          disabled={!onToggle || busy || Boolean(task.external)}
          aria-label={t(
            done ? 'tickets.tasks.markNotDone' : 'tickets.tasks.markDone',
            { title: task.title },
          )}
          onCheckedChange={() => onToggle?.(task)}
        />
        <span className='shrink-0 text-muted-foreground tabular-nums'>
          {t('tasks.numberLabel', { number: task.number })}
        </span>
        <TaskSource external={task.external} />
        <Link
          to={to}
          data-slot='task-row-link'
          className={cn(
            'min-w-0 truncate leading-snug font-medium outline-none after:absolute after:inset-0',
            done && 'text-muted-foreground',
          )}
          title={task.title}
        >
          {task.title}
        </Link>
      </div>
      <div className='flex min-w-0 flex-wrap items-center gap-2 text-xs text-muted-foreground md:shrink-0 md:flex-nowrap md:justify-end'>
        {task.dueAt ? (
          <span className='flex shrink-0 items-center gap-2 whitespace-nowrap'>
            {isOverdue(task, now) ? <OverdueBadge size='sm' /> : null}
            <time dateTime={task.dueAt} title={format.fullDateTime(task.dueAt)}>
              <span className='sr-only'>{t('tasks.fields.dueAt')}</span>
              {format.dateTime(task.dueAt)}
            </time>
          </span>
        ) : null}
        {task.external ? (
          <span
            className={cn(
              CHIP,
              'max-w-56',
              task.external.syncStatus === 'failed' &&
                'border-destructive/50 text-destructive',
            )}
            title={
              task.external.syncStatus === 'failed'
                ? t('tasks.external.failed')
                : task.external.key
            }
          >
            <Github aria-hidden='true' className='size-3.5 shrink-0' />
            <span className='truncate'>{task.external.key}</span>
          </span>
        ) : null}
        {chips.map((ticket) => (
          <TicketChip key={ticket.id} ticket={ticket} />
        ))}
        {more > 0 ? (
          <span
            className={cn(CHIP, 'shrink-0')}
            title={task.tickets
              .slice(TICKET_CHIPS)
              .map(
                (ticket) => `${format.number(ticket.number)} ${ticket.title}`,
              )
              .join('\n')}
          >
            {t('tasks.ticketsMore', { count: more })}
          </span>
        ) : null}
        {task.owner ? (
          <Tooltip>
            {/* Above the link that fills the row, so a hover reaches it. */}
            <TooltipTrigger
              render={<span className='relative z-10 ml-1 flex shrink-0' />}
            >
              <span className='sr-only'>
                {t('tasks.fields.owner')} {task.owner.name}
              </span>
              <InitialAvatar
                id={task.owner.id}
                name={task.owner.name}
                size='sm'
              />
            </TooltipTrigger>
            <TooltipContent>{task.owner.name}</TooltipContent>
          </Tooltip>
        ) : null}
      </div>
    </li>
  );
}

/** What is done of Mine, under what is not: folded until asked for, the latest first. */
export function DoneTasks({
  tasks,
  total,
  now,
  busy,
  onToggle,
  search,
  allTo,
}: {
  readonly tasks: readonly TaskSummary[];
  readonly total: number;
  readonly now: number;
  readonly busy: boolean;
  readonly onToggle?: (task: TaskSummary) => void;
  /** The list's own query, for what a task opened from here returns to. */
  readonly search: string;
  /** Where all of them are, when there are more than are listed. */
  readonly allTo: To;
}): ReactElement {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger
        className={cn(
          buttonVariants({ variant: 'ghost' }),
          '-ml-2 mt-4 gap-1.5 text-muted-foreground',
        )}
      >
        <ChevronRightIcon
          aria-hidden='true'
          className={cn('size-4 transition-transform', open && 'rotate-90')}
        />
        {t('tasks.status.done')}
        <span className='font-normal tabular-nums'>{total}</span>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ul aria-label={t('tasks.status.done')} className={ROW_STACK}>
          {tasks.map((task) => (
            <TaskRow
              key={task.id}
              task={task}
              now={now}
              busy={busy}
              onToggle={onToggle}
              to={{ pathname: encodeURIComponent(task.id), search }}
            />
          ))}
        </ul>
        {total > tasks.length ? (
          <Link
            to={allTo}
            className={cn(
              buttonVariants({ variant: 'link', size: 'sm' }),
              'mt-2 px-0',
            )}
          >
            {t('tasks.doneSeeAll', { count: total })}
          </Link>
        ) : null}
      </CollapsibleContent>
    </Collapsible>
  );
}

/** The list's first load: lines shaped like the real ones (guideline S1). */
export function TaskRowsSkeleton({
  rows = 5,
}: {
  readonly rows?: number;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <div role='status' aria-label={t('status.loading')} className={ROW_STACK}>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className={rowSkeletonClass()}>
          <div className='flex items-center gap-3 md:flex-1'>
            <Skeleton className='size-4 rounded-full' />
            <Skeleton className='h-4 w-14' />
            <Skeleton className='h-4 w-64' />
          </div>
          <Skeleton className='h-6 w-48 rounded-md' />
        </div>
      ))}
    </div>
  );
}
