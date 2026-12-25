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

import { linkHref } from '#lib/link-href';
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
import { Tooltip, TooltipContent, TooltipTrigger } from '#components/tooltip';
import { Checkbox } from '#components/ui/checkbox';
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
import { useMediaQuery } from '#hooks/use-media-query';
import { useTitleAway } from '#hooks/use-title-away';
import { cn } from 'cn';

import { EntryFiles } from '../../attachments/entry-files.js';
import { filesOutsideText } from '../../attachments/inline-files.js';
import { TaskExternalCard, UnlinkTaskButton } from './external-card.js';
import { TaskExternalComments } from './external-comments.js';
import { PlatformMarkdown } from './platform-markdown.js';
import { ExternalStatusText, TaskSource } from '../task-source.js';
import { usePlatformCopy } from '../platform-copy.js';
import { TASK_CHECKBOX, TaskMark } from '../task-mark.js';
import { useToggleTask } from '../use-toggle-task.js';
import { statusOf } from '../../errors.js';
import { LoadError } from '../../load-error.js';
import { DetailSkeleton } from '../../skeletons.js';
import { OverdueClock } from '../overdue-clock.js';
import { useNow } from '../../tickets/columns.js';
import { useTicketLifecycle } from '../../tickets/options.js';
import {
  ASIDE,
  COLUMNS,
  COLUMNS_IN_DRAWER,
  COMPOSER_FOOT,
  COMPOSER_FOOT_PINNED,
  PINNED_COLUMNS,
  PINNED_GROW,
  PINNED_PAGE,
  CONVERSATION,
  CONVERSATION_HEAD,
  MIDDLE,
  MIDDLE_EDGES,
  OVER_PAGE_OUTLET,
} from '../../tickets/detail/layout.js';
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
import { DetailsToggle, RecordPhoneBar } from '../../record-phone-bar.js';
import {
  TaskDescription,
  TaskTitlePencil,
  TaskTitleText,
} from './inline-edit.js';
import { TaskTimeline } from './timeline.js';
import { useExternalRefresh } from './use-external-refresh.js';
import { useTaskTimeline } from './timeline-data.js';
import type { EXTERNAL_TASK_STATE } from '../task-link.js';
import { useTasksChanged } from '../../live.js';

/**
 * Route `:taskId` under every view that opens a task (the tasks views, My tickets → Tasks, a company's Tasks tab, a
 * ticket page): the task's own page, covering that view (design §3.4). It leaves by the back button.
 */
/** How long opening a task waits for it before showing the loading layout. */
const LOADING_SHOWN_AFTER_MS = 400;

// In the dialog of a task on another platform: the round mark before its title is 1.1em of the dialog title's size
// (`--text-lg`, styles.css) with a 2.5 gap, and what follows lines up with the number after it. The footer stays on the
// mark's line.
const TITLE_INDENT = 'pl-[calc(1.1*var(--text-lg)+var(--spacing)*2.5)]';

export default function TaskPage(): ReactElement {
  const { taskId = '' } = useParams();
  return <TaskPageContent key={taskId} taskId={taskId} />;
}

function useTaskDetail(taskId: string, reloadView: (() => void) | undefined) {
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
  // Opening waits for what it shows while that is quick, so the drawer, the dialog or the page opens once, whole, over
  // the view that stays still behind it; only a slow answer shows the loading layout first. A layout that opens empty
  // and then fills reads as a flash, and a dialog that grows as its content arrives as a jump.
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(
      () => setWaited(true),
      LOADING_SHOWN_AFTER_MS,
    );
    return () => window.clearTimeout(timer);
  }, []);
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
  const { toggling, toggle } = useToggleTask({ settled: refreshAll });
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

  return {
    task,
    request,
    gone,
    replaceData,
    lifecycle,
    notFound,
    reloadTask,
    externalCopy,
    timeline,
    waited,
    reloadNewest,
    append,
    refreshAll,
    toggling,
    toggle,
    onSaved,
    onNotFound,
  };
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

  const {
    task,
    request,
    gone,
    replaceData,
    lifecycle,
    notFound,
    reloadTask,
    externalCopy,
    timeline,
    waited,
    reloadNewest,
    append,
    refreshAll,
    toggling,
    toggle,
    onSaved,
    onNotFound,
  } = useTaskDetail(taskId, reloadView);
  const [editingTitle, setEditingTitle] = useState(false);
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
  // On its own page below lg, as a ticket's: the history or the side column, one at a time, by the Details button, and
  // a bar held at the top, with the title's first line once it has scrolled away. A drawer over a ticket keeps the
  // two under each other.
  const wide = useMediaQuery('(min-width: 1024px)');
  const [pane, setPane] = useState<'history' | 'details'>('history');
  const headRef = useRef<HTMLDivElement>(null);
  const titleAway = useTitleAway(
    headRef,
    !wide && !nested && task !== undefined,
  );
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

  // Its title and description are edited in the Edit dialog; an issue on another platform says what they are.
  const editable = Boolean(task?.can.handle && !task.external);

  // The page's parts, laid out as a ticket's page from lg up (`../../tickets/detail/layout.ts`) and as two columns in
  // the drawer over a ticket.

  function renderDescriptionSection(task: TaskDetail) {
    return (
      <TaskDescription
        task={task}
        editable={editable}
        onSaved={onSaved}
        onNotFound={onNotFound}
      />
    );
  }

  function renderComposer(task: TaskDetail) {
    return (
      <>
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
      </>
    );
  }

  /** Properties, the issue it follows, its tickets: unframed in the page's side column, as a ticket's are. */
  function renderSideCards(task: TaskDetail) {
    return (
      <>
        <TaskPropertiesCard
          task={task}
          framed={false}
          client={lifecycle.client}
          onSaved={onSaved}
          onChanged={refreshAll}
          onNotFound={onNotFound}
        />
        <TaskExternalCard task={task} framed={false} onChanged={refreshAll} />
        <TaskTicketsCard
          task={task}
          framed={false}
          nested={nested}
          onChanged={linksChanged}
          onNotFound={onNotFound}
          focusTicketId={focusTicketId}
          onFocused={clearFocusTicket}
        />
      </>
    );
  }

  function renderLoadError() {
    return (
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
  }

  // A red clock after the title, saying since when on hover, rather than a badge out at the header's edge. On the
  // text's baseline, its box is centred on the title's letters; any shift down from there leaves it low.
  const overdue =
    task?.dueAt && isOverdue(task, now) ? (
      <OverdueClock
        dueAt={task.dueAt}
        className='inline-flex size-[1.2em] items-center justify-center align-baseline [&_svg]:size-[0.8em]'
      />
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

  function renderPageActions() {
    return task ? (
      <>
        {/* No Refresh: the page reads the task again whenever it changes (`useTasksChanged`), as a ticket's does. */}
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant='ghost'
                size='icon-sm'
                className='-mr-1.5'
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
                            title: t('tickets.tasks.linkCopied'),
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
                {t('tickets.tasks.copyLink')}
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
  }

  // The page's header: the round mark before the title, and the number in the title's own type so the two share a
  // baseline; the heading's name stays the title alone, the number and the state said beside it for screen readers.

  function renderHeaderMark() {
    if (!task) return undefined;
    const done = task.status === 'done';
    return (
      // As tall as the title's line below the header's media offset (-my-1), so the mark sits on the line's middle.
      <span className='flex h-10 items-center'>
        {/* Ticked here as in the lists: done, or back to do, with Undo in the toast. An issue elsewhere says when it is
          done, and whoever cannot handle the task sees the mark alone. */}
        {task.can.handle && !task.external ? (
          // Says what a press does, as the lists' marks do.
          <Tooltip>
            <TooltipTrigger
              render={
                <Checkbox
                  className={cn(TASK_CHECKBOX, 'size-5')}
                  checked={done}
                  disabled={toggling !== null}
                  aria-label={t(
                    done
                      ? 'tickets.tasks.markNotDone'
                      : 'tickets.tasks.markDone',
                    { title: task.title },
                  )}
                  onCheckedChange={() => toggle(task)}
                />
              }
            />
            <TooltipContent align='start'>
              {t(
                done
                  ? 'tickets.tasks.reopenHint'
                  : 'tickets.tasks.completeHint',
              )}
            </TooltipContent>
          </Tooltip>
        ) : (
          <TaskMark
            done={done}
            tone={
              task.external
                ? task.external.syncStatus === 'failed'
                  ? 'failed'
                  : 'external'
                : undefined
            }
            className='size-5'
          />
        )}
        <span className='sr-only'>
          {t('tasks.numberLabel', { number: task.number })}{' '}
          {t(`tasks.status.${task.status}`)}
          {task.dueAt && isOverdue(task, now)
            ? ` ${t('tasks.due.overdue')}`
            : null}
        </span>
      </span>
    );
  }

  function renderHeaderTitle() {
    return task ? (
      <span className={cn(editingTitle && 'flex items-start')}>
        {/* Not on its page below lg, where the bar above it already says the number. */}
        {nested || wide ? (
          <span
            aria-hidden='true'
            className='mr-2 shrink-0 font-normal text-muted-foreground tabular-nums'
          >
            {t('tasks.numberLabel', { number: task.number })}
          </span>
        ) : null}
        {/* Edited in place, through the pencil after it. */}
        <TaskTitleText
          ref={setTitleElement}
          task={task}
          editing={editingTitle}
          onEditingChange={setEditingTitle}
          onSaved={onSaved}
          onNotFound={onNotFound}
        />
        {/* Left out of the heading's name: the mark before it says overdue to screen readers, with the status. */}
        {editingTitle ? null : overdue ? (
          <span aria-hidden='true' className='ml-1.5'>
            {overdue}
          </span>
        ) : null}
        {/* At the end of the title's last line, not out at the header's edge. */}
        {editable && !editingTitle ? (
          <TaskTitlePencil onEdit={() => setEditingTitle(true)} />
        ) : null}
      </span>
    ) : (
      pageTitle
    );
  }

  function renderHeader() {
    const paged = !nested && task !== undefined;
    const details = paged && pane === 'details';
    const history = paged && pane === 'history';
    // The details toggle before the menu, as on a ticket's page.
    const actions = (
      <>
        {paged && !wide ? (
          <DetailsToggle
            shown={pane === 'details'}
            onToggle={() =>
              setPane((shown) => (shown === 'details' ? 'history' : 'details'))
            }
          />
        ) : null}
        {renderPageActions()}
      </>
    );
    const phoneBar =
      paged && !wide && task ? (
        <RecordPhoneBar
          back={<BackButton />}
          lead={
            <span className='shrink-0 tabular-nums'>
              {t('tasks.numberLabel', { number: task.number })}
            </span>
          }
          actions={actions}
          title={task.title}
          titleAway={titleAway}
        />
      ) : null;
    const header = (
      <PageHeader
        // Beside the title, back to the page the person came from (`.agents/rules/shell.md`, "Back button"); a drawer
        // closes instead, and below lg the bar at the top holds it, with the actions.
        back={nested || phoneBar ? undefined : <BackButton />}
        compact
        media={renderHeaderMark()}
        title={renderHeaderTitle()}
        titleActions={phoneBar ? undefined : actions}
      />
    );

    return { phoneBar, header, details, history };
  }

  function renderDeleteDialog() {
    return task ? (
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
              {deleting === 'busy' ? (
                <Spinner data-icon='inline-start' />
              ) : null}
              {t('support.actions.delete')}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    ) : null;
  }

  function renderExternalTitle() {
    return task ? (
      <span className='flex items-start gap-2.5'>
        {/* Grey, as the platform says when it is done: what that means, under the pointer, as on the lists. */}
        <Tooltip>
          <TooltipTrigger render={<span className='mt-1 flex shrink-0' />}>
            <TaskMark
              done={task.status === 'done'}
              tone={
                task.external?.syncStatus === 'failed' ? 'failed' : 'external'
              }
              className='size-[1.1em]'
            />
          </TooltipTrigger>
          {task.external ? (
            <TooltipContent align='start' className='max-w-72'>
              <ExternalStatusText external={task.external} />
            </TooltipContent>
          ) : null}
        </Tooltip>
        <span className='sr-only'>{t(`tasks.status.${task.status}`)}</span>
        <span className='min-w-0'>
          <span className='mr-2 font-normal text-muted-foreground tabular-nums'>
            {t('tasks.numberLabel', { number: task.number })}
          </span>
          {/* Where its issue is, as the lists show it between the number and the title. */}
          <TaskSource
            external={task.external}
            className='mr-2 align-[-0.1em]'
            markClassName='size-[0.9em]'
          />
          {pageTitle}
          {overdue ? <span className='ml-1.5'>{overdue}</span> : null}
        </span>
      </span>
    ) : (
      pageTitle
    );
  }
  function renderExternalFooter() {
    return task?.external ? (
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
              href={linkHref(task.external.url)}
              target='_blank'
              rel='noreferrer noopener'
            />
          }
        >
          <ExternalLinkIcon data-icon='inline-start' />
          {externalCopy.openOn}
        </Button>
      </div>
    ) : undefined;
  }
  function renderExternalDialog() {
    return (
      <>
        <RouteDialog
          className='sm:max-w-4xl'
          // The round mark, then the number set in the title's own size, so both read as one line and a long title
          // wraps under the number rather than under the mark.
          title={renderExternalTitle()}
          footer={renderExternalFooter()}
        >
          {task ? (
            // What the issue says, then the issue itself; then what stays here. Indented to the number in the title,
            // past the round mark and its gap (the title's own size, styles.css).
            <div className={cn('flex flex-col gap-4', TITLE_INDENT)}>
              {/* What the issue says, read from the platform, as the task's page would show it, then its comments; the issue's own row, with when both were read, under them. */}
              {task.description?.trim() ? (
                <section aria-label={t('tasks.cards.description')}>
                  <LongText lines={5}>
                    <PlatformMarkdown>{task.description}</PlatformMarkdown>
                  </LongText>
                  <EntryFiles
                    files={filesOutsideText(
                      task.descriptionFiles,
                      task.description,
                    )}
                  />
                </section>
              ) : null}
              <TaskExternalComments task={task} />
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
            renderLoadError()
          ) : (
            <DetailSkeleton />
          )}
        </RouteDialog>
        {renderDeleteDialog()}
        {outletContext ? <Outlet context={outletContext} /> : null}
      </>
    );
  }
  function renderPage() {
    const { phoneBar, header, details, history } = renderHeader();
    /**
     * The page's columns, in its own page or, opened from a ticket, in a drawer over the ticket that shows the same page
     * (`.agents/rules/shell.md`): from lg up the history scrolls under its header with the comment box at its foot, and
     * the side column runs the height against the right edge.
     */
    const columns = (className: string): ReactElement => (
      <div className={className}>
        {task ? (
          <>
            {phoneBar}
            <div className={cn(MIDDLE, !nested && !details && PINNED_GROW)}>
              <div
                className={cn(
                  CONVERSATION,
                  !nested && PINNED_GROW,
                  MIDDLE_EDGES,
                )}
              >
                <div
                  ref={headRef}
                  className={cn(CONVERSATION_HEAD, MIDDLE_EDGES)}
                >
                  {header}
                </div>
                {/* The history and its comment box, which Details replaces below lg. */}
                <div className={cn('contents', details && 'max-lg:hidden')}>
                  {renderDescriptionSection(task)}
                  {/* A rule between the parts, as on an approval's page. */}
                  <Separator />
                  <TaskTimeline timeline={timeline} />
                  <div
                    className={cn(
                      COMPOSER_FOOT,
                      !nested && COMPOSER_FOOT_PINNED,
                      MIDDLE_EDGES,
                    )}
                  >
                    {renderComposer(task)}
                  </div>
                  {/* After the foot: scrolling here shows the newest entry above it. */}
                  <div ref={endRef} className='-mt-4' />
                </div>
              </div>
            </div>
            <aside className={cn(ASIDE, history && 'max-lg:hidden')}>
              {renderSideCards(task)}
            </aside>
          </>
        ) : notFound || request.error ? (
          // The padding is what the fixed page's columns take back from the page.
          <div className='flex min-w-0 flex-col gap-6 lg:col-span-2 lg:min-h-0 lg:py-8'>
            {notFound ? null : header}
            {renderLoadError()}
          </div>
        ) : (
          <>
            <div className={MIDDLE}>
              <div className={cn(CONVERSATION, MIDDLE_EDGES)}>
                <div className={cn(CONVERSATION_HEAD, MIDDLE_EDGES)}>
                  {header}
                </div>
                <div
                  role='status'
                  aria-label={t('status.loading')}
                  className='flex flex-col gap-3'
                >
                  <Skeleton className='h-24 w-full' />
                  <Skeleton className='h-5 w-2/3' />
                  <Skeleton className='h-24 w-full' />
                </div>
              </div>
            </div>
            <div className={ASIDE}>
              <DetailSkeleton />
            </div>
          </>
        )}
      </div>
    );

    return (
      <>
        {/* Opened from a ticket it is a drawer over the ticket, showing what the task's own page shows. */}
        {nested ? (
          <RouteDrawer
            className='sm:max-w-6xl'
            pageTo={`/tasks/all/${encodeURIComponent(taskId)}`}
            title={pageTitle}
            asPage
          >
            {columns(COLUMNS_IN_DRAWER)}
          </RouteDrawer>
        ) : (
          <RouteChildPage>
            <PageContainer className={PINNED_PAGE}>
              {/* Laid out as a ticket's page: from lg up the history scrolls under its header with the comment box at its
                foot, and the side column runs the page's height against its right edge. */}
              {columns(cn(COLUMNS, PINNED_COLUMNS))}
            </PageContainer>
          </RouteChildPage>
        )}
        {renderDeleteDialog()}
        {/* The edit and link dialogs, and a linked ticket's page, stack on this page (I9). Out of the flow, as a ticket's
          are: a route's loading placeholder would otherwise lengthen the page for a moment, and its scrollbar would
          move everything left. */}
        {outletContext ? (
          <div className={OVER_PAGE_OUTLET}>
            <Outlet context={outletContext} />
          </div>
        ) : null}
      </>
    );
  }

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
  // Held back until the task (and, for its page or drawer, its history) has come, or a moment has passed.
  const shown =
    waited ||
    notFound ||
    Boolean(request.error) ||
    (Boolean(task) &&
      (external ||
        timeline.entries !== undefined ||
        timeline.error !== undefined));
  if (!shown) return <></>;
  if (external && ticketOpen)
    return outletContext ? <Outlet context={outletContext} /> : <></>;
  if (external) return renderExternalDialog();
  return renderPage();
}
