import { copyText, useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import {
  ExternalLinkIcon,
  LinkIcon,
  MoreHorizontalIcon,
  PencilIcon,
  Trash2Icon,
} from 'lucide-react';
import {
  type ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Link,
  Outlet,
  useLocation,
  useNavigate,
  useOutletContext,
  useParams,
  useResolvedPath,
} from 'react-router';

import { cn } from 'cn';

import { BackButton } from '#components/back-button';
import { LongText } from '#components/long-text';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { RouteChildPage } from '#components/route-child-page';
import { RouteDialog } from '#components/route-dialog';
import { RouteDrawer } from '#components/route-drawer';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '#components/ui/alert-dialog';
import { Button } from '#components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '#components/ui/dropdown-menu';
import { Separator } from '#components/ui/separator';
import { Skeleton } from '#components/ui/skeleton';
import { Spinner } from '#components/ui/spinner';
import { useListData } from '#hooks/use-list-data';

import { EntryFiles } from '../../attachments/entry-files.js';
import { EntryMarkdown } from '../../attachments/entry-markdown.js';
import { filesOutsideText } from '../../attachments/inline-files.js';
import { TaskExternalCard, UnlinkTaskButton } from './external-card.js';
import { PlatformMark } from '../task-source.js';
import { usePlatformCopy } from '../platform-copy.js';
import { OverdueBadge, TaskStatusBadge } from '../../badges.js';
import { TaskMark } from '../task-mark.js';
import { statusOf } from '../../errors.js';
import { LoadError } from '../../load-error.js';
import { DetailSkeleton } from '../../skeletons.js';
import { useNow } from '../../tickets/columns.js';
import { useTicketLifecycle } from '../../tickets/options.js';
import { RefreshButton } from '../../tickets/refresh-button.js';
import {
  isOverdue,
  TASK_LIFECYCLE,
  type TaskDetail,
  type TaskEntry,
  type TaskPageOutletContext,
  type TasksOutletContext,
} from '../types.js';
import { TaskPropertiesCard, TaskTicketsCard } from './cards.js';
import { TaskComposer } from './composer.js';
import { TaskTimeline } from './timeline.js';
import { useExternalRefresh } from './use-external-refresh.js';
import { useTaskTimeline } from './timeline-data.js';
import type { EXTERNAL_TASK_STATE } from '../task-link.js';
import { useTasksChanged } from '../../live.js';

/**
 * Route `:taskId` under every view that opens a task (the tasks views, My tickets → Tasks, a company's Tasks tab, a
 * ticket page): the task's own page, covering that view (design §3.4). It leaves by the back button.
 */
// In the dialog of a task on another platform: the round mark before its title is 1.1em of the dialog title's size
// (`--text-lg`, styles.css) with a 2.5 gap, and what follows lines up with the number after it. The footer stays on the
// mark's line.
const TITLE_INDENT = 'pl-[calc(1.1*var(--text-lg)+var(--spacing)*2.5)]';

export default function TaskPage(): ReactElement {
  const { taskId = '' } = useParams();
  return <TaskPageContent key={taskId} taskId={taskId} />;
}

function TaskPageContent({
  taskId,
}: {
  readonly taskId: string;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const location = useLocation();
  const navigate = useNavigate();
  const now = useNow();
  const resolvedTask = useResolvedPath('.');
  const parent = useOutletContext<Partial<TasksOutletContext> | undefined>();
  const reloadView = parent?.reload;
  const focusAfterDelete = parent?.focusAfterDelete;
  const nested = parent?.nested === true;

  const request = useListData<{ data: TaskDetail }>(
    `tasks/${encodeURIComponent(taskId)}`,
  );
  const { reload: reloadTask, replaceData } = request;
  const [gone, setGone] = useState(false);
  const notFound = gone || statusOf(request.error) === 404;
  const task = notFound ? undefined : request.data?.data;
  // Open on GitHub, Linear or Jira, as the platform the task's issue is on.
  const externalCopy = usePlatformCopy(task?.external?.platform ?? 'github');
  const timeline = useTaskTimeline(taskId);
  const { reloadNewest, append } = timeline;
  const lifecycle = useTicketLifecycle(TASK_LIFECYCLE, taskId);

  useEffect(() => {
    if (statusOf(request.error) === 404) reloadView?.();
  }, [request.error, reloadView]);

  const refreshAll = useCallback(() => {
    reloadTask();
    reloadNewest();
    reloadView?.();
  }, [reloadTask, reloadNewest, reloadView]);
  // Changed by someone else, or by GitHub for a task that follows an issue: the page reads it again at once.
  useTasksChanged((ids) => {
    if (ids.length > 0 && !ids.includes(taskId)) return;
    reloadTask();
    reloadNewest();
  });
  const onSaved = useCallback(
    (saved: TaskDetail) => {
      replaceData({ data: saved });
      // Each change writes its activity entry; the view behind shows it on return (design §3.4).
      reloadNewest();
      reloadView?.();
    },
    [replaceData, reloadNewest, reloadView],
  );
  // A task on another platform is read there again as it opens; the history shows what that changed.
  useExternalRefresh(task, onSaved);
  const onNotFound = useCallback(() => {
    setGone(true);
    reloadView?.();
  }, [reloadView]);

  // Someone else moved the task on: the polled lifecycle view is ahead of the page (design §3.4). Notes and links do
  // not move the version, so Refresh stays for them.
  const polledVersion = lifecycle.view?.version ?? null;
  const shownVersion = task?.version;
  useEffect(() => {
    if (
      polledVersion !== null &&
      shownVersion !== undefined &&
      polledVersion > shownVersion
    )
      refreshAll();
  }, [polledVersion, shownVersion, refreshAll]);

  const [titleElement, setTitleElement] = useState<HTMLSpanElement | null>(
    null,
  );
  const focusTitle = useCallback(() => {
    requestAnimationFrame(() => titleElement?.focus());
    window.setTimeout(() => {
      if (document.activeElement === document.body) titleElement?.focus();
    }, 400);
  }, [titleElement]);
  const focusOnLoad =
    (location.state as { focusTitle?: boolean } | null)?.focusTitle === true;
  const focusedRef = useRef(false);
  useEffect(() => {
    if (!focusOnLoad || focusedRef.current || !task || !titleElement) return;
    focusedRef.current = true;
    titleElement.focus();
  }, [focusOnLoad, task, titleElement]);

  const notFoundRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (gone) notFoundRef.current?.focus();
  }, [gone]);

  const endRef = useRef<HTMLDivElement>(null);
  const onPosted = useCallback(
    (entries: readonly TaskEntry[], saved: TaskDetail) => {
      replaceData({ data: saved });
      append(entries);
      reloadNewest();
      reloadView?.();
      requestAnimationFrame(() =>
        endRef.current?.scrollIntoView?.({ block: 'nearest' }),
      );
    },
    [replaceData, append, reloadNewest, reloadView],
  );

  const [focusTicketId, setFocusTicketId] = useState<string | null>(null);
  const clearFocusTicket = useCallback(() => setFocusTicketId(null), []);
  const linksChanged = useCallback(() => {
    reloadTask();
    reloadNewest();
    reloadView?.();
  }, [reloadTask, reloadNewest, reloadView]);

  const outletContext = useMemo<TaskPageOutletContext | undefined>(
    () =>
      task
        ? {
            task,
            onSaved,
            onNotFound,
            focusTitle,
            reload: linksChanged,
            focusTicket: setFocusTicketId,
            nested: true,
          }
        : undefined,
    [task, onSaved, onNotFound, focusTitle, linksChanged],
  );

  const [deleting, setDeleting] = useState<'confirm' | 'busy' | null>(null);
  const [deleteError, setDeleteError] = useState<string>();
  async function remove(): Promise<void> {
    if (!task) return;
    setDeleting('busy');
    setDeleteError(undefined);
    const leave = (message: string): void => {
      toaster.show({ type: 'success', title: message });
      reloadView?.();
      setDeleting(null);
      // Back to the view behind (route-relative, so a task over a ticket returns to the ticket), focus set there.
      void navigate(
        { pathname: '..', search: location.search },
        { relative: 'route', replace: true },
      );
      focusAfterDelete?.();
    };
    try {
      await api.request({
        path: `tasks/${encodeURIComponent(task.id)}`,
        method: 'DELETE',
      });
      leave(
        t('tasks.deleted', {
          number: t('tasks.numberLabel', { number: task.number }),
          title: task.title,
        }),
      );
    } catch (error: unknown) {
      const status = statusOf(error);
      if (status === 404)
        leave(
          t('tasks.alreadyDeleted', {
            number: t('tasks.numberLabel', { number: task.number }),
            title: task.title,
          }),
        );
      else {
        setDeleting('confirm');
        setDeleteError(
          status === 403
            ? t('support.deleteError.forbidden')
            : t('tasks.error.deleteFailed'),
        );
      }
    }
  }

  let body: ReactElement;
  if (notFound || (request.error && !task)) {
    body = (
      <LoadError
        ref={notFoundRef}
        error={notFound ? undefined : request.error}
        notFound={notFound}
        notFoundMessage={t('tasks.error.notFound')}
        onRetry={reloadTask}
        notFoundAction={
          <Button
            variant='outline'
            size='sm'
            nativeButton={false}
            render={
              <Link
                replace
                to={{ pathname: '..', search: location.search }}
                relative='route'
              />
            }
          >
            {t('navigation.back')}
          </Button>
        }
      />
    );
  } else if (!task) {
    body = (
      <div className='grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]'>
        <div
          role='status'
          aria-label={t('status.loading')}
          className='flex flex-col gap-3'
        >
          <Skeleton className='h-24 w-full' />
          <Skeleton className='h-5 w-2/3' />
          <Skeleton className='h-24 w-full' />
        </div>
        <div className='rounded-lg border p-4'>
          <DetailSkeleton />
        </div>
      </div>
    );
  } else {
    body = (
      <div className='grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]'>
        <div className='flex min-w-0 flex-col gap-4'>
          <section
            aria-label={t('tasks.cards.description')}
            className='flex flex-col gap-2 rounded-lg border bg-card p-4'
          >
            <h2 className='text-sm font-semibold'>
              {t('tasks.cards.description')}
            </h2>
            {task.description?.trim() ? (
              <>
                <LongText lines={5}>
                  <EntryMarkdown files={task.descriptionFiles}>
                    {task.description}
                  </EntryMarkdown>
                </LongText>
                <EntryFiles
                  files={filesOutsideText(
                    task.descriptionFiles,
                    task.description,
                  )}
                />
              </>
            ) : (
              <p className='text-sm text-muted-foreground'>
                {t('tasks.detail.noDescription')}
              </p>
            )}
          </section>
          <TaskTimeline timeline={timeline} />
          {task.can.handle ? (
            <TaskComposer
              task={task}
              onPosted={onPosted}
              onRefresh={refreshAll}
              onForbidden={reloadTask}
              onNotFound={onNotFound}
            />
          ) : (
            <p className='rounded-lg border border-dashed p-4 text-sm text-muted-foreground'>
              {t('tasks.detail.readOnly')}
            </p>
          )}
          <div ref={endRef} />
        </div>
        {/* Below the history on a narrow screen, beside it from lg up (design §3.4). */}
        <div className='flex min-w-0 flex-col gap-4'>
          <TaskPropertiesCard
            task={task}
            client={lifecycle.client}
            onSaved={onSaved}
            onChanged={refreshAll}
            onNotFound={onNotFound}
          />
          <TaskExternalCard task={task} onChanged={refreshAll} />
          <TaskTicketsCard
            task={task}
            nested={nested}
            onChanged={linksChanged}
            onNotFound={onNotFound}
            focusTicketId={focusTicketId}
            onFocused={clearFocusTicket}
          />
        </div>
      </div>
    );
  }

  // Above the title, as on a ticket's page: the task's number and state. Who created it and when are in Properties.
  const overline = task ? (
    <>
      <span className='tabular-nums'>
        {t('tasks.numberLabel', { number: task.number })}
      </span>
      <TaskStatusBadge status={task.status} size='sm' />
      {isOverdue(task, now) ? <OverdueBadge size='sm' /> : null}
    </>
  ) : undefined;
  const description = overline ? (
    <span className='flex flex-wrap items-center gap-2'>{overline}</span>
  ) : undefined;

  const pageTitle = (
    <span
      ref={setTitleElement}
      tabIndex={-1}
      className='break-words outline-none'
    >
      {task ? (
        task.title
      ) : notFound || request.error ? (
        t('tasks.detail.title')
      ) : (
        <Skeleton className='inline-block h-8 w-64 align-middle' />
      )}
    </span>
  );
  const pageActions = task ? (
    <>
      <RefreshButton
        variant='ghost'
        loading={request.loading}
        onRefresh={refreshAll}
      />
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant='ghost'
              size='icon-sm'
              aria-label={t('support.actions.moreActions')}
            />
          }
        >
          <MoreHorizontalIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent align='end' className='w-auto min-w-40'>
          <DropdownMenuGroup>
            {/* An issue on GitHub says what it is called and what it says. */}
            {task.can.handle && !task.external ? (
              <DropdownMenuItem
                onClick={() =>
                  void navigate({
                    pathname: 'edit',
                    search: location.search,
                  })
                }
              >
                <PencilIcon />
                {t('support.actions.edit')}
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem
              onClick={() => {
                void copyText(window.location.href).then((copied) =>
                  toaster.show(
                    copied
                      ? {
                          type: 'success',
                          title: t('tickets.detail.linkCopied'),
                        }
                      : {
                          type: 'error',
                          title: t('support.copyFailed'),
                        },
                  ),
                );
              }}
            >
              <LinkIcon />
              {t('tickets.detail.copyLink')}
            </DropdownMenuItem>
          </DropdownMenuGroup>
          {task.can.delete ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem
                  variant='destructive'
                  onClick={() => {
                    setDeleteError(undefined);
                    setDeleting('confirm');
                  }}
                >
                  <Trash2Icon />
                  {t('support.actions.delete')}
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  ) : undefined;

  const deleteDialog = task ? (
    <AlertDialog
      open={deleting !== null}
      onOpenChange={(open) => {
        if (!open && deleting !== 'busy') setDeleting(null);
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {t('tasks.delete.title', { title: task.title })}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {t('tasks.delete.description')}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {deleteError ? (
          <p role='alert' className='text-sm text-destructive'>
            {deleteError}
          </p>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleting === 'busy'}>
            {t('actions.cancel')}
          </AlertDialogCancel>
          <Button
            variant='destructive'
            disabled={deleting === 'busy'}
            onClick={() => void remove()}
          >
            {deleting === 'busy' ? <Spinner data-icon='inline-start' /> : null}
            {t('support.actions.delete')}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  ) : null;

  // A task on GitHub has no page (`.agents/rules/external-tasks.md`): GitHub shows what it says, and its route — from a
  // row's menu, a notice, a link kept from before — is a dialog over the view for what stays here, its owner and due
  // time, and for stopping following the issue, after which it is ours again and its page shows.
  const taskPath = resolvedTask.pathname.replace(/\/+$/u, '');
  const external = task
    ? Boolean(task.external)
    : (location.state as Partial<typeof EXTERNAL_TASK_STATE> | null)
        ?.externalTask === true;
  // A linked ticket opened from the dialog is a page of its own (`tickets/:ticketId` under this route): the dialog,
  // modal, would cover it, so it steps aside until the ticket's back button returns here.
  const ticketOpen = location.pathname
    .slice(taskPath.length)
    .startsWith('/tickets/');
  if (external && ticketOpen)
    return outletContext ? <Outlet context={outletContext} /> : <></>;
  if (external)
    return (
      <>
        <RouteDialog
          className='sm:max-w-2xl'
          // The round mark, then the number set in the title's own size, so both read as one line and a long title
          // wraps under the number rather than under the mark.
          title={
            task ? (
              <span className='flex items-start gap-2.5'>
                <TaskMark
                  done={task.status === 'done'}
                  tone={
                    task.external?.syncStatus === 'failed'
                      ? 'failed'
                      : 'external'
                  }
                  className='mt-[0.2em] size-[1.1em]'
                />
                <span className='sr-only'>
                  {t(`tasks.status.${task.status}`)}
                </span>
                <span className='min-w-0'>
                  <span className='mr-2 font-normal text-muted-foreground tabular-nums'>
                    {t('tasks.numberLabel', { number: task.number })}
                  </span>
                  {/* Where its issue is, as the lists show it between the number and the title. */}
                  {task.external ? (
                    <PlatformMark
                      platform={task.external.platform}
                      className='mr-2 inline-block size-[0.9em] align-[-0.1em] text-muted-foreground'
                    />
                  ) : null}
                  {pageTitle}
                </span>
              </span>
            ) : (
              pageTitle
            )
          }
          description={
            task && isOverdue(task, now) ? (
              <OverdueBadge size='sm' />
            ) : undefined
          }
          footer={
            task?.external ? (
              // One row inside the footer: its buttons are then not the footer's own, which styles.css sizes as a
              // form's (taller, padded), and the row trims the footer's padding, for a bar as low as the dialog's rows.
              <div className='-my-1 flex w-full flex-wrap items-center gap-2'>
                {/* Delete and Stop following at the far end from Open on the platform, as a page keeps them apart from
                    what opens, pulled back by their padding so the first icon meets the content's edge. */}
                <div className='mr-auto -ml-2 flex flex-wrap items-center gap-1'>
                  {task.can.delete ? (
                    <Button
                      variant='ghost'
                      className='text-destructive hover:text-destructive'
                      onClick={() => {
                        setDeleteError(undefined);
                        setDeleting('confirm');
                      }}
                    >
                      <Trash2Icon data-icon='inline-start' />
                      {t('support.actions.delete')}
                    </Button>
                  ) : null}
                  {task.can.handle ? (
                    <UnlinkTaskButton
                      task={task}
                      onChanged={refreshAll}
                      size='default'
                      className='text-muted-foreground'
                    />
                  ) : null}
                </div>
                <Button
                  variant='outline'
                  nativeButton={false}
                  render={
                    <a
                      href={task.external.url}
                      target='_blank'
                      rel='noreferrer noopener'
                    />
                  }
                >
                  <ExternalLinkIcon data-icon='inline-start' />
                  {externalCopy.openOn}
                </Button>
              </div>
            ) : undefined
          }
        >
          {task ? (
            // What the issue says, then the issue itself; then what stays here. Indented to the number in the title,
            // past the round mark and its gap (the title's own size, styles.css).
            <div className={cn('flex flex-col gap-4', TITLE_INDENT)}>
              {/* What the issue says, read from the platform, as the task's page would show it; the issue's own row under it. */}
              {task.description?.trim() ? (
                <section aria-label={t('tasks.cards.description')}>
                  <LongText lines={5}>
                    <EntryMarkdown files={task.descriptionFiles}>
                      {task.description}
                    </EntryMarkdown>
                  </LongText>
                  <EntryFiles
                    files={filesOutsideText(
                      task.descriptionFiles,
                      task.description,
                    )}
                  />
                </section>
              ) : null}
              <TaskExternalCard task={task} onChanged={refreshAll} inDialog />
              <Separator />
              <TaskPropertiesCard
                task={task}
                client={lifecycle.client}
                onSaved={onSaved}
                onChanged={refreshAll}
                onNotFound={onNotFound}
                inDialog
              />
              <Separator />
              <TaskTicketsCard
                task={task}
                nested={nested}
                onChanged={linksChanged}
                onNotFound={onNotFound}
                focusTicketId={focusTicketId}
                onFocused={clearFocusTicket}
                framed={false}
              />
            </div>
          ) : notFound || request.error ? (
            body
          ) : (
            <DetailSkeleton />
          )}
        </RouteDialog>
        {deleteDialog}
        {outletContext ? <Outlet context={outletContext} /> : null}
      </>
    );

  return (
    <>
      {/* Opened from a ticket it is a drawer over the ticket, showing what the task's own page shows. */}
      {nested ? (
        <RouteDrawer
          className='sm:max-w-5xl'
          pageTo={`/tasks/all/${encodeURIComponent(taskId)}`}
          title={pageTitle}
          description={description}
        >
          {pageActions ? (
            <div className='mb-4 flex justify-end gap-1'>{pageActions}</div>
          ) : null}
          {body}
        </RouteDrawer>
      ) : (
        <RouteChildPage>
          <PageContainer>
            <PageHeader
              // Beside the title, back to the page the person came from (`.agents/rules/shell.md`, "Back button").
              back={<BackButton />}
              compact
              overline={overline}
              title={pageTitle}
              titleActions={pageActions}
            />
            {body}
          </PageContainer>
        </RouteChildPage>
      )}
      {deleteDialog}
      {/* The edit and link dialogs, and a linked ticket's page, stack on this page (I9). */}
      {outletContext ? <Outlet context={outletContext} /> : null}
    </>
  );
}
