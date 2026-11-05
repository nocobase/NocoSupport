import {
  copyText,
  createUuid,
  useApiClient,
  useToaster,
} from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useLocale, useTranslation } from '@nocobase/i18n/client';
import {
  CalendarClockIcon,
  CircleCheckIcon,
  CopyIcon,
  LinkIcon,
  MoreHorizontalIcon,
  PlusIcon,
  UnlinkIcon,
} from 'lucide-react';
import { type ReactElement, useCallback, useEffect, useState } from 'react';
import { Link, useHref, useLocation, useResolvedPath } from 'react-router';

import { RecordLink } from '#components/record-link';
import { Button } from '#components/ui/button';
import { Checkbox } from '#components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '#components/ui/dropdown-menu';
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from '#components/ui/hover-card';
import { Skeleton } from '#components/ui/skeleton';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '#components/ui/tooltip';
import { Spinner } from '#components/ui/spinner';
import { cn } from 'cn';

import { OverdueBadge } from '../badges.js';
import { InitialAvatar } from '../initial-avatar.js';
import { relativeTime } from '../list-row-styles.js';
import { reasonOf, statusOf } from '../errors.js';
import { RowError } from '../inline-fields.js';
import { useNow } from '../tickets/columns.js';
import { useTicketFormat } from '../tickets/format.js';
import { LoadMoreRows } from '../load-more-rows.js';
import { useBatchedList } from '../use-batched-list.js';
import { useFocusOnReturn } from '../use-focus-on-return.js';
import { SideCard } from './side-card.js';
import { isOverdue, type LinkedTask } from './types.js';

export const TICKET_TASKS_TITLE_ID = 'ticket-tasks-title';

/** A description's words for a preview: links as their text, its images and files left out. */
const descriptionWords = (markdown: string): string =>
  markdown
    .replace(/!\[[^\]]*\]\([^)]*\)/gu, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/gu, '$1')
    .replace(/^\s*(?:[#>]+|[-*+]|\d+\.)\s+/gmu, '')
    .replace(/[*_`~]+/gu, '')
    .trim();

/** What hovering a task's row shows, before anyone opens it: as the row reads, with room for more of it. */
function TaskPreview({
  task,
  now,
}: {
  readonly task: LinkedTask;
  readonly now: number;
}): ReactElement {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const format = useTicketFormat();
  const words = task.description ? descriptionWords(task.description) : '';
  const done = task.status === 'done';
  const overdue = isOverdue(task, now);
  return (
    <div className='flex flex-col gap-3'>
      <div className='flex items-start gap-2'>
        {done ? (
          <CircleCheckIcon
            aria-hidden='true'
            className='mt-0.5 size-4 shrink-0 text-(--status-success)'
          />
        ) : (
          <span
            aria-hidden='true'
            className='mt-0.5 size-4 shrink-0 rounded-full border-[1.5px] border-primary'
          />
        )}
        <p className='line-clamp-2 min-w-0 leading-snug font-medium break-words'>
          <span className='sr-only'>{t(`tasks.status.${task.status}`)} </span>
          {task.title}
        </p>
      </div>
      {words ? (
        <p className='line-clamp-4 pl-6 leading-relaxed break-words whitespace-pre-line text-muted-foreground'>
          {words}
        </p>
      ) : null}
      <div className='-mx-4 -mb-2 flex items-center gap-3 border-t px-4 pt-2 text-xs text-muted-foreground'>
        {task.owner ? (
          <span className='flex min-w-0 items-center gap-1.5'>
            <InitialAvatar
              id={task.owner.id}
              name={task.owner.name}
              size='sm'
              className='data-[size=sm]:size-5 [&_[data-slot=avatar-fallback]]:text-[0.625rem]'
            />
            <span className='truncate'>{task.owner.name}</span>
          </span>
        ) : (
          <span>{t('tickets.unassigned')}</span>
        )}
        {task.dueAt ? (
          <span
            className={cn(
              'ml-auto flex shrink-0 items-center gap-1 tabular-nums',
              overdue && !done && 'text-destructive',
            )}
          >
            <CalendarClockIcon aria-hidden='true' className='size-3.5' />
            {format.dateTime(task.dueAt)}
          </span>
        ) : (
          <span className='ml-auto shrink-0'>
            {relativeTime(task.updatedAt, locale)}
          </span>
        )}
      </div>
    </div>
  );
}

/**
 * The ticket page's Tasks card (design §3.7): the linked tasks with status, due time and owner, New task and Link existing task
 * for those who handle the ticket, ✕ where the row allows it. A task's title opens its page over the ticket, unless
 * this ticket page is itself opened over a task, or the viewer could not open the task (plain text then).
 */
export function TicketTasksCard({
  ticketId,
  canHandle,
  nested,
  revision,
  focusTaskId,
  onFocused,
  onChanged,
}: {
  readonly ticketId: string;
  readonly canHandle: boolean;
  readonly nested: boolean;
  /** Moves when the ticket was read again, so the card follows it (polling, Refresh, a write). */
  readonly revision: number;
  /** A task a dialog just created or linked: focused once it shows. */
  readonly focusTaskId: string | null;
  /** The new row took focus: clear `focusTaskId`. */
  readonly onFocused: () => void;
  /** A link changed: the ticket's timeline and the view behind read again. */
  readonly onChanged: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const location = useLocation();
  const now = useNow();
  const { session } = useAuthentication();
  const viewTasks = useCan({
    resource: { type: 'composite', id: 'support.tasks' },
    action: 'view',
  });
  const createTasks = useCan({
    resource: { type: 'composite', id: 'support.tasks' },
    action: 'create',
  });
  const handleTasks = useCan({
    resource: { type: 'composite', id: 'support.tasks' },
    action: 'handle',
  });
  const request = useBatchedList<LinkedTask>(
    `tickets/${encodeURIComponent(ticketId)}/tasks`,
  );
  const { reload } = request;
  useEffect(() => {
    if (revision > 0) reload();
  }, [revision, reload]);
  const tasks = request.rows;
  // Back from a task opened over this ticket: focus its row again (A6), else the card's title.
  const ownPath = useResolvedPath('.').pathname.replace(/\/+$/u, '');
  const focusTitle = useCallback(
    () => document.getElementById(TICKET_TASKS_TITLE_ID)?.focus(),
    [],
  );
  useFocusOnReturn(
    location.pathname.startsWith(`${ownPath}/tasks/`),
    focusTitle,
    'tasks',
  );
  const [unlinking, setUnlinking] = useState<string | null>(null);
  const [toggling, setToggling] = useState<string | null>(null);
  const tasksHref = useHref('/tasks/all');

  // Once: the row takes focus when it first shows, then the request is spent, so later reloads (the page's poll,
  // Refresh, a note) never pull focus away from where the user is (A6, A7).
  useEffect(() => {
    if (!focusTaskId || !tasks) return;
    const row = document.querySelector<HTMLElement>(
      `[data-ticket-task="${CSS.escape(focusTaskId)}"]`,
    );
    if (!row) return;
    row.focus();
    onFocused();
  }, [focusTaskId, tasks, onFocused]);

  /** The address of the task's own page, whichever ticket it was reached from. */
  function copyLink(taskId: string): void {
    const address = new URL(
      `${tasksHref}/${encodeURIComponent(taskId)}`,
      window.location.origin,
    ).href;
    void copyText(address).then((copied) =>
      toaster.show(
        copied
          ? { type: 'success', title: t('tickets.detail.linkCopied') }
          : { type: 'error', title: t('support.copyFailed') },
      ),
    );
  }

  /** Done, or back to not done: the checkbox says which, and the list is read again for what it now shows. */
  async function toggle(task: LinkedTask): Promise<void> {
    if (toggling) return;
    const done = task.status === 'done';
    const key = createUuid();
    setToggling(task.id);
    try {
      await api.request({
        path: `lifecycles/tasks/${encodeURIComponent(task.id)}/fire`,
        method: 'POST',
        headers: { 'Idempotency-Key': key },
        json: {
          transition: done ? 'reopen' : 'complete',
          input: {},
          requestId: key,
        },
      });
      toaster.show({
        type: 'success',
        title: t('tasks.lifecycle.moved', {
          title: task.title,
          status: t(`tasks.status.${done ? 'todo' : 'done'}`),
        }),
      });
      onChanged();
    } catch (error: unknown) {
      toaster.show({
        type: 'error',
        title:
          (statusOf(error) ?? 500) < 500
            ? t('tasks.lifecycle.unavailable')
            : t('support.saveError.failed'),
      });
    } finally {
      setToggling(null);
      reload();
    }
  }

  async function unlink(index: number): Promise<void> {
    const task = tasks?.[index];
    if (!tasks || !task || unlinking) return;
    const next = tasks[index + 1] ?? tasks[index - 1];
    const focusNext = (): void => {
      const target = next
        ? document.querySelector<HTMLElement>(
            `[data-unlink-task="${CSS.escape(next.id)}"]`,
          )
        : (document.getElementById('ticket-tasks-link') ??
          document.getElementById(TICKET_TASKS_TITLE_ID));
      target?.focus();
    };
    setUnlinking(task.id);
    try {
      await api.request({
        path: `tickets/${encodeURIComponent(ticketId)}/tasks/${encodeURIComponent(task.id)}`,
        method: 'DELETE',
      });
      toaster.show({
        type: 'success',
        title: t('tickets.tasks.unlinked', { title: task.title }),
      });
      reload();
      onChanged();
      window.setTimeout(focusNext, 300);
    } catch (error: unknown) {
      if (reasonOf(error) === 'LINK_NOT_FOUND' || statusOf(error) === 404) {
        reload();
        onChanged();
        window.setTimeout(focusNext, 300);
      } else
        toaster.show({
          type: 'error',
          title:
            statusOf(error) === 403
              ? t('support.saveError.forbidden')
              : t('tickets.tasks.unlinkFailed'),
        });
    } finally {
      setUnlinking(null);
    }
  }

  const actions = canHandle ? (
    <>
      {createTasks.can ? (
        <Button
          variant='ghost'
          size='xs'
          className='text-muted-foreground'
          nativeButton={false}
          render={
            <Link to={{ pathname: 'new-task', search: location.search }} />
          }
        >
          <PlusIcon data-icon='inline-start' />
          {t('tickets.tasks.new')}
        </Button>
      ) : null}
      {handleTasks.can ? (
        <Button
          id='ticket-tasks-link'
          variant='ghost'
          size='xs'
          className='text-muted-foreground'
          nativeButton={false}
          render={
            <Link to={{ pathname: 'link-task', search: location.search }} />
          }
        >
          <LinkIcon data-icon='inline-start' />
          {t('tickets.tasks.link')}
        </Button>
      ) : null}
    </>
  ) : undefined;

  let content: ReactElement;
  if (request.error && !tasks) {
    content = (
      <div className='flex flex-wrap items-center gap-2'>
        <RowError message={t('tickets.tasks.failed')} />
        <Button variant='outline' size='sm' onClick={reload}>
          {t('status.retry')}
        </Button>
      </div>
    );
  } else if (!tasks) {
    content = (
      <div
        role='status'
        aria-label={t('status.loading')}
        className='flex flex-col gap-2'
      >
        <Skeleton className='h-4 w-3/4' />
        <Skeleton className='h-4 w-1/2' />
      </div>
    );
  } else if (tasks.length === 0) {
    content = (
      <p className='text-sm text-muted-foreground'>
        {t('tickets.tasks.empty')}
      </p>
    );
  } else {
    // Less the rows' hover padding at its foot: the space below the last one matches the space above the title.
    content = (
      <div className='-mb-1.5 flex flex-col gap-1'>
        <ul className='flex flex-col gap-0.5'>
          {tasks.map((task, index) => {
            const openable =
              !nested && (viewTasks.can || task.ownerId === session?.user.id);
            return (
              // The row, not its title, is what hovering answers to and what the preview stands beside: it covers nothing on it.
              <HoverCard key={task.id}>
                <HoverCardTrigger
                  delay={120}
                  closeDelay={100}
                  render={
                    <li className='relative -mx-2 flex items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-hover' />
                  }
                >
                  {/* Says what a press does, so nothing to say to someone who cannot press it. */}
                  <Tooltip disabled={!task.canUnlink}>
                    <TooltipTrigger
                      render={
                        <Checkbox
                          // Over the link that fills the row, as the other controls on it are.
                          // A round mark in the colours of a ticket's status icons: blue to do, green once done.
                          className='relative z-10 rounded-full border-[1.5px] border-primary hover:bg-primary/10 data-checked:border-(--status-success) data-checked:bg-(--status-success) data-checked:hover:bg-(--status-success)'
                          checked={task.status === 'done'}
                          disabled={!task.canUnlink || toggling !== null}
                          aria-label={t(
                            task.status === 'done'
                              ? 'tickets.tasks.markNotDone'
                              : 'tickets.tasks.markDone',
                            { title: task.title },
                          )}
                          onCheckedChange={() => void toggle(task)}
                        />
                      }
                    />
                    {/* From the mark rightwards, clear of the row's preview on its left. */}
                    <TooltipContent align='start'>
                      {t(
                        task.status === 'done'
                          ? 'tickets.tasks.reopenHint'
                          : 'tickets.tasks.completeHint',
                      )}
                    </TooltipContent>
                  </Tooltip>
                  {/* One line, the rest on hover: rows of one height read as a list. */}
                  <div className='min-w-0 flex-1'>
                    {openable ? (
                      <RecordLink
                        data-ticket-task={task.id}
                        to={{
                          pathname: `tasks/${encodeURIComponent(task.id)}`,
                          search: location.search,
                        }}
                        // The whole row opens it, and answers the pointer with its background rather than an underline.
                        className={cn(
                          'block truncate after:absolute after:inset-0 hover:no-underline',
                          task.status === 'done' && 'text-muted-foreground',
                        )}
                      >
                        {task.title}
                      </RecordLink>
                    ) : (
                      <span
                        data-ticket-task={task.id}
                        tabIndex={-1}
                        className={cn(
                          'block truncate outline-none',
                          task.status === 'done' && 'text-muted-foreground',
                        )}
                      >
                        {task.title}
                      </span>
                    )}
                  </div>
                  {isOverdue(task, now) ? <OverdueBadge size='sm' /> : null}
                  {task.owner ? (
                    <span
                      className='relative z-10 flex shrink-0'
                      title={task.owner.name}
                    >
                      <span className='sr-only'>{task.owner.name}</span>
                      <InitialAvatar
                        id={task.owner.id}
                        name={task.owner.name}
                        size='sm'
                        className='data-[size=sm]:size-5 [&_[data-slot=avatar-fallback]]:text-[0.625rem]'
                      />
                    </span>
                  ) : null}
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={
                        <Button
                          variant='ghost'
                          size='icon-xs'
                          // The dots, not the button around them, end where the actions above do.
                          className='relative z-10 -mr-1 text-muted-foreground'
                          data-unlink-task={task.id}
                          aria-label={t('support.actions.moreActions')}
                          aria-disabled={unlinking !== null || undefined}
                        />
                      }
                    >
                      {unlinking === task.id ? (
                        <Spinner />
                      ) : (
                        <MoreHorizontalIcon />
                      )}
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                      align='end'
                      className='w-auto min-w-32'
                    >
                      <DropdownMenuGroup>
                        <DropdownMenuItem onClick={() => copyLink(task.id)}>
                          <CopyIcon />
                          {t('tickets.tasks.copyLink')}
                        </DropdownMenuItem>
                        {task.canUnlink ? (
                          <DropdownMenuItem onClick={() => void unlink(index)}>
                            <UnlinkIcon />
                            {t('tickets.tasks.unlinkAction')}
                          </DropdownMenuItem>
                        ) : null}
                      </DropdownMenuGroup>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </HoverCardTrigger>
                <HoverCardContent
                  side='left'
                  align='start'
                  sideOffset={8}
                  className='w-96 p-4'
                >
                  <TaskPreview task={task} now={now} />
                </HoverCardContent>
              </HoverCard>
            );
          })}
        </ul>
        <LoadMoreRows
          remaining={request.remaining}
          loading={request.loading}
          onLoad={request.loadMore}
        />
      </div>
    );
  }

  return (
    <SideCard
      title={t('tickets.tasks.title')}
      // On the ticket's side column, which frames nothing (as a company's does).
      framed={false}
      titleId={TICKET_TASKS_TITLE_ID}
      actions={actions}
    >
      {content}
    </SideCard>
  );
}
