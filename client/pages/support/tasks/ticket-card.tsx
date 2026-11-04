import { useApiClient, useToaster } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { LinkIcon, PlusIcon, XIcon } from 'lucide-react';
import { type ReactElement, useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useResolvedPath } from 'react-router';

import { RecordLink } from '#components/record-link';
import { Button } from '#components/ui/button';
import { Skeleton } from '#components/ui/skeleton';
import { Spinner } from '#components/ui/spinner';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '#components/ui/tooltip';
import { useListData } from '#hooks/use-list-data';

import { OverdueBadge, TaskStatusBadge } from '../badges.js';
import { reasonOf, statusOf } from '../errors.js';
import { RowError } from '../inline-fields.js';
import { useNow } from '../tickets/columns.js';
import { useTicketFormat } from '../tickets/format.js';
import { useFocusOnReturn } from '../use-focus-on-return.js';
import { SideCard } from './side-card.js';
import { isOverdue, type LinkedTask } from './types.js';

export const TICKET_TASKS_TITLE_ID = 'ticket-tasks-title';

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
  const format = useTicketFormat();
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
  const request = useListData<{ data: LinkedTask[] }>(
    `tickets/${encodeURIComponent(ticketId)}/tasks`,
  );
  const { reload } = request;
  useEffect(() => {
    if (revision > 0) reload();
  }, [revision, reload]);
  const tasks = request.data?.data;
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
          variant='outline'
          size='sm'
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
          variant='outline'
          size='sm'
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
    content = (
      <ul className='flex flex-col gap-3'>
        {tasks.map((task, index) => {
          const openable =
            !nested && (viewTasks.can || task.ownerId === session?.user.id);
          return (
            <li key={task.id} className='flex items-start gap-2 text-sm'>
              <div className='flex min-w-0 flex-1 flex-col gap-1'>
                {/* F7: two lines at most, so a long title keeps the column's height (design §12). */}
                {openable ? (
                  <RecordLink
                    data-ticket-task={task.id}
                    to={{
                      pathname: `tasks/${encodeURIComponent(task.id)}`,
                      search: location.search,
                    }}
                    className='line-clamp-2 break-words'
                    title={task.title}
                  >
                    {task.title}
                  </RecordLink>
                ) : (
                  <span
                    data-ticket-task={task.id}
                    tabIndex={-1}
                    className='line-clamp-2 break-words outline-none'
                    title={task.title}
                  >
                    {task.title}
                  </span>
                )}
                <span className='flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground'>
                  <TaskStatusBadge status={task.status} size='sm' />
                  {task.dueAt ? (
                    <span className='inline-flex items-center gap-1'>
                      {t('tickets.tasks.dueLine', {
                        time: format.dateTime(task.dueAt),
                      })}
                      {isOverdue(task, now) ? <OverdueBadge size='sm' /> : null}
                    </span>
                  ) : null}
                  {task.owner ? <span>{task.owner.name}</span> : null}
                </span>
              </div>
              {task.canUnlink ? (
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <Button
                        variant='ghost'
                        size='icon-sm'
                        data-unlink-task={task.id}
                        aria-label={t('tickets.tasks.unlink', {
                          title: task.title,
                        })}
                        aria-disabled={unlinking !== null || undefined}
                        onClick={() => void unlink(index)}
                      />
                    }
                  >
                    {unlinking === task.id ? <Spinner /> : <XIcon />}
                  </TooltipTrigger>
                  <TooltipContent>
                    {t('tickets.tasks.unlink', { title: task.title })}
                  </TooltipContent>
                </Tooltip>
              ) : null}
            </li>
          );
        })}
      </ul>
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
