import { copyText, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import {
  CopyIcon,
  ExternalLinkIcon,
  EllipsisVerticalIcon,
  PencilIcon,
  TicketIcon,
  Trash2Icon,
} from 'lucide-react';
import type { ReactElement } from 'react';
import { Link, type To, useHref } from 'react-router';

import { linkHref } from '#lib/link-href';
import { Button } from '#components/ui/button';
import { Checkbox } from '#components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '#components/ui/dropdown-menu';
import { Skeleton } from '#components/ui/skeleton';
import { Tooltip, TooltipContent, TooltipTrigger } from '#components/tooltip';
import { cn } from 'cn';

import { allTicketsLink } from '../tickets/all-tickets-link.js';
import { InitialAvatar } from '../initial-avatar.js';
import { ROW_STACK, rowSkeletonClass, RULED_ROW } from '../list-row-styles.js';
import { useTicketFormat } from '../tickets/format.js';
import { platformCopyKey } from './platform-copy.js';
import { EXTERNAL_TASK_STATE, taskLinkProps } from './task-link.js';
import { externalCheckbox } from './task-checkbox.js';
import { TASK_CHECKBOX } from './task-mark.js';
import { ExternalStatusText, TaskSource } from './task-source.js';
import { isOverdue, type TaskSummary, type TicketRef } from './types.js';
import { dueText, dueTitle } from './due.js';
import { Hint } from '#components/hint';

// A task on the tasks list: one ruled line whose title's link is stretched over it. Its checkbox ticks it off on the
// left; what it is for, as chips, and who has it are on the right.

/** A chip on a task's row: a ticket, or where the task lives. The ticket card's preview draws the latter the same. */
export const CHIP =
  'inline-flex h-6 min-w-0 shrink items-center gap-1.5 rounded-md border bg-background px-2 text-xs';

/**
 * A linked ticket, which opens it: above the link that fills the row, so a click on it is the ticket's, not the task's.
 * How many more the task has is counted at its end, in the same chip, and named on hover.
 */
function TicketChip({
  ticket,
  more,
  others,
}: {
  readonly ticket: TicketRef;
  readonly more: number;
  readonly others: readonly TicketRef[];
}): ReactElement {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const number = format.number(ticket.number);
  return (
    <span className={cn(CHIP, 'relative z-10 max-w-64 hover:bg-hover')}>
      <Link
        to={allTicketsLink(ticket)}
        title={`${number} ${ticket.title}`}
        className='flex min-w-0 items-center gap-1.5 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring'
      >
        <TicketIcon
          aria-hidden='true'
          className='size-3.5 shrink-0 text-muted-foreground'
        />
        <span className='shrink-0 text-muted-foreground tabular-nums'>
          {number}
        </span>
        <span className='truncate'>{ticket.title}</span>
      </Link>
      {more > 0 ? (
        <Tooltip>
          <TooltipTrigger
            render={
              <span className='relative z-10 shrink-0 border-l pl-1.5 text-muted-foreground tabular-nums' />
            }
          >
            {t('tasks.ticketsMore', { count: more })}
          </TooltipTrigger>
          <TooltipContent className='flex max-w-80 flex-col gap-0.5'>
            {others.map((other) => (
              <span key={other.id} className='truncate'>
                {format.number(other.number)} {other.title}
              </span>
            ))}
          </TooltipContent>
        </Tooltip>
      ) : null}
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
  canEdit = Boolean(onToggle),
  onDelete,
}: {
  readonly task: TaskSummary;
  readonly to: To;
  /** The overdue marker follows the clock between loads (design §3.11). */
  readonly now: number;
  /** A task is being ticked off: one at a time. */
  readonly busy: boolean;
  readonly onToggle?: (task: TaskSummary) => void;
  /** The row's menu offers Edit: the person handles tasks. Defaults to whether they may tick it off. */
  readonly canEdit?: boolean;
  /** The row's menu offers Delete, which asks first: the person may delete tasks. */
  readonly onDelete?: (task: TaskSummary) => void;
}): ReactElement {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const done = task.status === 'done';
  const overdue = isOverdue(task, now);
  // One ticket, so the row keeps room for the title: a task is usually for one, and the rest are counted in its chip.
  const chip = task.tickets[0];
  return (
    <li
      className={cn(
        RULED_ROW,
        // On a phone the two lines sit close, as one task's.
        'max-md:gap-1.5 md:min-h-12 md:py-2',
        // The link's focus shows on the whole row it opens.
        'has-[[data-slot=task-row-link]:focus-visible]:ring-[3px] has-[[data-slot=task-row-link]:focus-visible]:ring-ring/50',
      )}
    >
      <div className='flex min-w-0 items-center gap-3 max-md:pr-7 md:flex-1'>
        {/* Says what a press does, as on a ticket's Tasks card; an issue on GitHub says when it is done: its mark is grey,
            and says so on hover. Nothing to say to someone who cannot press it. */}
        <Tooltip disabled={!task.external && !onToggle}>
          <TooltipTrigger
            render={
              <Checkbox
                // Over the link that fills the row.
                className={cn(
                  'relative z-10',
                  TASK_CHECKBOX,
                  externalCheckbox(task.external),
                )}
                checked={done}
                disabled={!onToggle || busy || Boolean(task.external)}
                aria-label={t(
                  done ? 'tickets.tasks.markNotDone' : 'tickets.tasks.markDone',
                  { title: task.title },
                )}
                onCheckedChange={() => onToggle?.(task)}
              />
            }
          />
          <TooltipContent align='start' className='max-w-72'>
            {task.external ? (
              <ExternalStatusText external={task.external} />
            ) : (
              t(
                done
                  ? 'tickets.tasks.reopenHint'
                  : 'tickets.tasks.completeHint',
              )
            )}
          </TooltipContent>
        </Tooltip>
        <span className='shrink-0 text-muted-foreground tabular-nums'>
          {t('tasks.numberLabel', { number: task.number })}
        </span>
        <TaskSource external={task.external} />
        <Link
          {...taskLinkProps(task, to)}
          data-slot='task-row-link'
          className={cn(
            'min-w-0 truncate leading-snug font-medium outline-none after:absolute after:inset-0',
            done && 'text-muted-foreground',
          )}
          title={task.title}
        >
          {task.title}
        </Link>
        {/* Where the task lives, right after what it is called; the mark before the title already says GitHub. */}
        {task.external ? (
          <Tooltip>
            {/* Above the link that fills the row, so a hover reaches it. */}
            <TooltipTrigger
              render={
                <span
                  className={cn(
                    CHIP,
                    // Not on a phone, where the title needs the line's room and the mark before it says where it lives.
                    'relative z-10 max-w-56 shrink-0 text-muted-foreground max-md:hidden',
                    task.external.syncStatus === 'failed' &&
                      'border-destructive/50 text-destructive',
                  )}
                />
              }
            >
              <span className='truncate'>{task.external.key}</span>
            </TooltipTrigger>
            <TooltipContent className='max-w-72'>
              {task.external.syncStatus === 'failed' ? (
                <ExternalStatusText external={task.external} failedOnly />
              ) : (
                task.external.key
              )}
            </TooltipContent>
          </Tooltip>
        ) : null}
      </div>
      {/* On a phone one line under the title, from where the number starts: when it is due, what it is for, whose. */}
      <div className='flex min-w-0 items-center gap-2 text-xs text-muted-foreground max-md:pl-7 md:shrink-0 md:justify-end'>
        {task.dueAt ? (
          // Overdue shows in the time's colour alone, with the word for screen readers: a badge took the row's room.
          <span
            className={cn(
              'flex shrink-0 items-center gap-2 whitespace-nowrap',
              overdue && 'text-destructive',
            )}
          >
            <Hint
              text={dueTitle(format, task.dueAt)}
              render={<time dateTime={task.dueAt} />}
            >
              {overdue ? (
                <span className='sr-only'>{t('tasks.due.overdue')}</span>
              ) : null}
              <span className='sr-only'>{t('tasks.fields.dueAt')}</span>
              {dueText(format, task.dueAt)}
            </Hint>
          </span>
        ) : null}
        {chip ? (
          <TicketChip
            ticket={chip}
            more={task.ticketCount - 1}
            others={task.tickets.slice(1)}
          />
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
      {/* The row's menu: at its end from md up; on a phone at the end of the title's line, so the row is two lines. */}
      <span className='flex shrink-0 max-md:absolute max-md:top-2.5 max-md:right-3 sm:max-md:right-5 md:-ml-3'>
        <TaskRowMenu
          task={task}
          to={to}
          canEdit={canEdit}
          onDelete={onDelete}
        />
      </span>
    </li>
  );
}

/**
 * A row's own actions. A task of ours: edit it over the list, copy its page's address. A task on another platform has no
 * page: the row opens its dialog, where what stays here (owner, due time) is set and it stops following the issue, and
 * the menu also opens the issue itself.
 */
function TaskRowMenu({
  task,
  to,
  canEdit,
  onDelete,
}: {
  readonly task: TaskSummary;
  readonly to: To;
  readonly canEdit: boolean;
  readonly onDelete: ((task: TaskSummary) => void) | undefined;
}): ReactElement {
  const { t } = useTranslation();
  const toaster = useToaster();
  const href = useHref(to);
  const { external } = task;
  const page = typeof to === 'string' ? { pathname: to } : to;

  function copy(): void {
    const address = external
      ? external.url
      : new URL(href, window.location.origin).href;
    void copyText(address).then((copied) =>
      toaster.show(
        copied
          ? {
              type: 'success',
              title: t(
                external
                  ? platformCopyKey(external.platform, 'linkCopied')
                  : 'tickets.tasks.linkCopied',
              ),
            }
          : { type: 'error', title: t('support.copyFailed') },
      ),
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant='ghost'
            size='icon-xs'
            // Over the link that fills the row.
            className='relative z-10 -mr-1.5 text-muted-foreground'
            aria-label={t('support.actions.moreActions')}
          />
        }
      >
        <EllipsisVerticalIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align='end' className='w-auto min-w-40'>
        <DropdownMenuGroup>
          {external ? (
            <>
              {/* As an ordinary task's Edit: its dialog edits what stays here (owner, due time, tickets). */}
              {canEdit ? (
                <DropdownMenuItem
                  render={<Link to={to} state={EXTERNAL_TASK_STATE} />}
                >
                  <PencilIcon />
                  {t('support.actions.edit')}
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuItem
                render={
                  <a
                    href={linkHref(external.url)}
                    target='_blank'
                    rel='noreferrer noopener'
                  />
                }
              >
                <ExternalLinkIcon />
                {t(platformCopyKey(external.platform, 'openOn'))}
              </DropdownMenuItem>
            </>
          ) : canEdit ? (
            // The edit dialog opens over the task's page, as its own menu opens it.
            <DropdownMenuItem
              render={
                <Link to={{ ...page, pathname: `${page.pathname}/edit` }} />
              }
            >
              <PencilIcon />
              {t('support.actions.edit')}
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem onClick={copy}>
            <CopyIcon />
            {t(
              external
                ? platformCopyKey(external.platform, 'copyLink')
                : 'tickets.tasks.copyLink',
            )}
          </DropdownMenuItem>
        </DropdownMenuGroup>
        {onDelete ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem
                variant='destructive'
                onClick={() => onDelete(task)}
              >
                <Trash2Icon />
                {t('support.actions.delete')}
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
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
