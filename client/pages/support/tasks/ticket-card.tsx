import { copyText, useApiClient, useToaster } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useLocale, useTranslation } from '@nocobase/i18n/client';
import {
  CalendarClockIcon,
  CopyIcon,
  EllipsisVerticalIcon,
  PencilIcon,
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
import { Tooltip, TooltipContent, TooltipTrigger } from '#components/tooltip';
import { Spinner } from '#components/ui/spinner';
import { cn } from 'cn';

import { platformCopyKey } from './platform-copy.js';
import { UnlinkConfirm } from './unlink-confirm.js';
import { AddTaskMenu } from './add-task-menu.js';
import { descriptionWords } from '../description-words.js';
import { InitialAvatar } from '../initial-avatar.js';
import { reasonOf, statusOf } from '../errors.js';
import { RowError } from '../inline-fields.js';
import { useNow } from '../tickets/columns.js';
import { useTicketFormat } from '../tickets/format.js';
import { LoadMoreRows } from '../load-more-rows.js';
import { useTasksChanged } from '../live.js';
import { useBatchedList } from '../use-batched-list.js';
import { EXTERNAL_TASK_STATE, taskLinkProps } from './task-link.js';
import { CHIP } from './list-rows.js';
import { externalCheckbox } from './task-checkbox.js';
import { TASK_CHECKBOX, TaskMark } from './task-mark.js';
import { ExternalStatusText, TaskSource } from './task-source.js';
import { useToggleTask } from './use-toggle-task.js';
import { useFocusOnReturn } from '../use-focus-on-return.js';
import { SideCard } from './side-card.js';
import { OverdueClock } from './overdue-clock.js';
import { dueText } from './due.js';
import { isOverdue, type LinkedTask } from './types.js';
import { RelativeTime } from '../relative-time.js';
import { Hint } from '#components/hint';
import { CutHint } from '../truncated.js';

export const TICKET_TASKS_TITLE_ID = 'ticket-tasks-title';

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
        <TaskMark
          done={done}
          tone={
            task.external
              ? task.external.syncStatus === 'failed'
                ? 'failed'
                : 'external'
              : undefined
          }
          className='mt-0.5'
        />
        <CutHint
          text={task.title}
          render={
            <p className='line-clamp-2 min-w-0 leading-snug font-medium break-words' />
          }
        >
          <span className='sr-only'>{t(`tasks.status.${task.status}`)} </span>
          <span className='mr-1.5 font-normal text-muted-foreground tabular-nums'>
            {t('tasks.numberLabel', { number: task.number })}
          </span>
          <TaskSource
            external={task.external}
            className='mr-1.5 align-[-2px]'
          />
          {task.title}
        </CutHint>
      </div>
      {/* Where it lives: the issue or pull request, and when it cannot be read, why. */}
      {task.external ? (
        <div className='flex flex-col items-start gap-1 pl-6 text-xs'>
          {/* As the tasks list shows it, and who it is assigned to there. */}
          <div className='flex max-w-full min-w-0 items-center gap-2'>
            <span
              className={cn(
                CHIP,
                'max-w-full text-muted-foreground',
                task.external.syncStatus === 'failed' &&
                  'border-destructive/50 text-destructive',
              )}
            >
              <CutHint
                text={task.external.key}
                render={<span className='truncate' />}
              >
                {task.external.key}
              </CutHint>
            </span>
            {task.external.assignee ? (
              <CutHint
                text={t('tasks.external.assignedTo', {
                  name: task.external.assignee,
                })}
                render={
                  <span className='min-w-0 truncate text-muted-foreground' />
                }
              >
                {t('tasks.external.assignedTo', {
                  name: task.external.assignee,
                })}
              </CutHint>
            ) : null}
          </div>
          {task.external.syncStatus === 'failed' ? (
            <span className='text-destructive'>
              <ExternalStatusText external={task.external} failedOnly />
            </span>
          ) : null}
        </div>
      ) : null}
      {words ? (
        <CutHint
          text={words}
          render={
            <p className='line-clamp-4 pl-6 leading-relaxed break-words whitespace-pre-line text-muted-foreground' />
          }
        >
          {words}
        </CutHint>
      ) : null}
      <div className='-mx-4 -mb-2 flex items-center gap-3 border-t px-4 pt-2 text-xs text-muted-foreground'>
        {task.owner ? (
          <span className='flex min-w-0 items-center gap-1.5'>
            <InitialAvatar
              id={task.owner.id}
              name={task.owner.name}
              size='sm'
              className='data-[size=sm]:size-5'
            />
            <CutHint
              text={task.owner.name}
              render={<span className='truncate' />}
            >
              {task.owner.name}
            </CutHint>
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
            {dueText(format, task.dueAt)}
          </span>
        ) : (
          <RelativeTime
            at={task.updatedAt}
            full={new Date(task.updatedAt).toLocaleString(locale)}
            className='relative z-10 ml-auto shrink-0'
          />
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
  onSettled,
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
  /** Its first read answered, so the side column can show it at its size. */
  readonly onSettled?: () => void;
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
  const settled = tasks !== undefined || request.error !== undefined;
  useEffect(() => {
    if (settled) onSettled?.();
  }, [settled, onSettled]);
  // One of its tasks changed, here or on GitHub; a task linked meanwhile comes with the ticket's own change.
  useTasksChanged((ids) => {
    if (ids.length === 0 || tasks?.some((task) => ids.includes(task.id)))
      reload();
  });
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
  // The task whose menu asked to unlink it, while the confirmation is open.
  const [confirming, setConfirming] = useState<number | null>(null);
  const { toggling, toggle } = useToggleTask({
    changed: onChanged,
    settled: reload,
  });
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
    copyAddress(
      new URL(
        `${tasksHref}/${encodeURIComponent(taskId)}`,
        window.location.origin,
      ).href,
      'tickets.tasks.linkCopied',
    );
  }

  /** Copies an address, its toast naming the link it was (`copiedKey`). */
  function copyAddress(address: string, copiedKey: string): void {
    void copyText(address).then((copied) =>
      toaster.show(
        copied
          ? { type: 'success', title: t(copiedKey) }
          : { type: 'error', title: t('support.copyFailed') },
      ),
    );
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
        : (document.getElementById('ticket-tasks-add') ??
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
        title: t('tickets.tasks.unlinked', {
          number: t('tasks.numberLabel', { number: task.number }),
          title: task.title,
        }),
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

  // One Add task menu: write one, follow an integration's issue, or link one that exists.
  const actions =
    canHandle && (createTasks.can || handleTasks.can) ? (
      <AddTaskMenu canCreate={createTasks.can} canLink={handleTasks.can} />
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
                  <Tooltip disabled={!task.canUnlink && !task.external}>
                    <TooltipTrigger
                      render={
                        <Checkbox
                          // Over the link that fills the row, as the other controls on it are.
                          className={cn(
                            'relative z-10',
                            TASK_CHECKBOX,
                            externalCheckbox(task.external),
                          )}
                          checked={task.status === 'done'}
                          disabled={
                            !task.canUnlink ||
                            toggling !== null ||
                            // An issue on GitHub says when it is done.
                            Boolean(task.external)
                          }
                          aria-label={t(
                            task.status === 'done'
                              ? 'tickets.tasks.markNotDone'
                              : 'tickets.tasks.markDone',
                            { title: task.title },
                          )}
                          onCheckedChange={() => toggle(task)}
                        />
                      }
                    />
                    {/* From the mark rightwards, clear of the row's preview on its left. */}
                    <TooltipContent align='start'>
                      {task.external ? (
                        <ExternalStatusText external={task.external} />
                      ) : (
                        t(
                          task.status === 'done'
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
                  {/* One line, the rest on hover: rows of one height read as a list. */}
                  <div className='min-w-0 flex-1'>
                    {openable ? (
                      <CutHint
                        text={task.title}
                        render={
                          <RecordLink
                            data-ticket-task={task.id}
                            {...taskLinkProps(task, {
                              pathname: `tasks/${encodeURIComponent(task.id)}`,
                              search: location.search,
                            })}
                            // The whole row opens it, and answers the pointer with its background rather than an underline.
                            className={cn(
                              'block truncate after:absolute after:inset-0 hover:no-underline',
                              task.status === 'done' && 'text-muted-foreground',
                            )}
                          />
                        }
                      >
                        {task.title}
                      </CutHint>
                    ) : (
                      <CutHint
                        text={task.title}
                        render={
                          <span
                            data-ticket-task={task.id}
                            tabIndex={-1}
                            className={cn(
                              'block truncate outline-none',
                              task.status === 'done' && 'text-muted-foreground',
                            )}
                          />
                        }
                      >
                        {task.title}
                      </CutHint>
                    )}
                  </div>
                  {isOverdue(task, now) && task.dueAt ? (
                    <OverdueClock dueAt={task.dueAt} />
                  ) : null}
                  {task.owner ? (
                    <Hint
                      text={task.owner.name}
                      render={<span className='relative z-10 flex shrink-0' />}
                    >
                      <span className='sr-only'>{task.owner.name}</span>
                      <InitialAvatar
                        id={task.owner.id}
                        name={task.owner.name}
                        size='sm'
                        className='data-[size=sm]:size-5'
                      />
                    </Hint>
                  ) : null}
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={
                        <Button
                          variant='ghost'
                          size='icon-xs'
                          // The dots, not the button around them, end where the actions above do.
                          className='relative z-10 -mr-1.5 text-muted-foreground'
                          data-unlink-task={task.id}
                          aria-label={t('support.actions.moreActions')}
                          aria-disabled={unlinking !== null || undefined}
                        />
                      }
                    >
                      {unlinking === task.id ? (
                        <Spinner />
                      ) : (
                        <EllipsisVerticalIcon />
                      )}
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                      align='end'
                      className='w-auto min-w-32'
                    >
                      <DropdownMenuGroup>
                        {task.external && openable && canHandle ? (
                          // A task on another platform has no page: its dialog edits what stays here.
                          <DropdownMenuItem
                            render={
                              <Link
                                to={{
                                  pathname: `tasks/${encodeURIComponent(task.id)}`,
                                  search: location.search,
                                }}
                                state={EXTERNAL_TASK_STATE}
                              />
                            }
                          >
                            <PencilIcon />
                            {t('support.actions.edit')}
                          </DropdownMenuItem>
                        ) : null}
                        <DropdownMenuItem
                          onClick={() =>
                            task.external
                              ? copyAddress(
                                  task.external.url,
                                  platformCopyKey(
                                    task.external.platform,
                                    'linkCopied',
                                  ),
                                )
                              : copyLink(task.id)
                          }
                        >
                          <CopyIcon />
                          {t(
                            task.external
                              ? platformCopyKey(
                                  task.external.platform,
                                  'copyLink',
                                )
                              : 'tickets.tasks.copyLink',
                          )}
                        </DropdownMenuItem>
                        {task.canUnlink ? (
                          <DropdownMenuItem
                            onClick={() => setConfirming(index)}
                          >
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
      <UnlinkConfirm
        title={
          confirming !== null && tasks?.[confirming]
            ? t('tickets.tasks.unlinkConfirm', {
                number: t('tasks.numberLabel', {
                  number: tasks[confirming].number,
                }),
                title: tasks[confirming].title,
              })
            : null
        }
        onCancel={() => setConfirming(null)}
        onConfirm={() => {
          const index = confirming;
          setConfirming(null);
          if (index !== null) void unlink(index);
        }}
      />
    </SideCard>
  );
}
