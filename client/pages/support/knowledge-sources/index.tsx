import { useApiClient, useToaster } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ColumnDef } from '@tanstack/react-table';
import {
  CircleStopIcon,
  FileTextIcon,
  MoreHorizontalIcon,
  PlusIcon,
  RefreshCwIcon,
} from 'lucide-react';
import { type ReactElement, useEffect, useState } from 'react';
import { Outlet, useNavigate } from 'react-router';

import { DataTable } from '#components/data-table';
import { Markdown } from '#components/markdown';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { StatusBadge } from '#components/status-badge';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '#components/ui/alert-dialog';
import { Button } from '#components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '#components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '#components/ui/dropdown-menu';
import { Spinner } from '#components/ui/spinner';
import { useListData } from '#hooks/use-list-data';

import { statusOf } from '../errors.js';
import { LoadError } from '../load-error.js';
import { TableSkeleton } from '../skeletons.js';
import { useKnowledgeSourcesChanged } from '../live.js';
import { useTicketFormat } from '../tickets/format.js';
import type { Source } from './types.js';

interface SourcePage {
  readonly id: string;
  readonly url: string;
  readonly title: string;
  readonly docId: string | null;
  readonly error: string | null;
}

/** Synced reads as done, some pages missing as a warning, nothing read as wrong; a running sync is `info`. */
const OUTCOME_TONE = {
  succeeded: 'success',
  partial: 'warning',
  failed: 'danger',
} as const;

const ERRORS = [
  'URL_PRIVATE',
  'ROBOTS_DISALLOWED',
  'FETCH_FAILED',
  'FETCH_STATUS',
  'FETCH_TOO_LARGE',
  'FETCH_NOT_TEXT',
  'PAGE_EMPTY',
  'SITEMAP_EMPTY',
  'PREFIX_EMPTY',
  'DOC_REFUSED',
] as const;

/** What a failure code means, in words; an unknown one reads as a failure. */
function useErrorText(): (code: string | null) => string {
  const { t } = useTranslation();
  return (code) =>
    t(
      `knowledgeSources.errors.${(ERRORS as readonly string[]).includes(code ?? '') ? code : 'other'}`,
    );
}

/**
 * Route `/knowledge-sources`: sites whose pages the Public space keeps as articles, one folder per source, read again
 * daily or weekly. Anyone who reads the knowledge base sees them; changing them needs its `edit.all`.
 */
export default function KnowledgeSourcesPage(): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const format = useTicketFormat();
  const errorText = useErrorText();
  const can = useCan({
    resource: { type: 'kb', id: 'kb.knowledge' },
    action: 'edit.all',
  });
  // Kept while it reloads, so that looking again during a sync does not blank the table.
  const request = useListData<{ data: Source[] }>('knowledgeSources', true);
  const sources = request.data?.data;
  const navigate = useNavigate();
  const editPath = (source: Source): string =>
    `${encodeURIComponent(source.id)}/edit`;
  // What a row holds that does its own thing — its link, its pages, the actions and their menu, whose items are
  // portalled but still bubble through React — does not also open the row.
  const own = {
    onClick: (event: { stopPropagation(): void }) => event.stopPropagation(),
  };
  const [removing, setRemoving] = useState<Source | null>(null);
  // The source whose pages are shown.
  const [failures, setFailures] = useState<Source | null>(null);
  const [pending, setPending] = useState(false);

  // A sync, wherever it was started, is announced as it starts, as each page is read and as it ends
  // (`support:knowledge-sources`), and the list reads again. What a lost connection missed is read on reconnecting, and
  // every half minute (sooner while a sync runs) the list looks again anyway.
  const running = sources?.some((source) => source.status === 'syncing');
  const { reload } = request;
  useKnowledgeSourcesChanged(reload);
  useEffect(() => {
    const timer = setInterval(reload, running ? 10_000 : 30_000);
    return () => clearInterval(timer);
  }, [running, reload]);

  async function syncNow(source: Source): Promise<void> {
    try {
      await api.request({
        path: `knowledgeSources/${encodeURIComponent(source.id)}/sync`,
        method: 'POST',
      });
      toaster.show({
        type: 'success',
        title: t('knowledgeSources.syncStarted', { title: source.title }),
      });
    } catch (failure: unknown) {
      toaster.show({
        type: 'error',
        title:
          statusOf(failure) === 409
            ? t('knowledgeSources.busy')
            : t('supportEdit.saveFailed'),
      });
    } finally {
      reload();
    }
  }

  async function stop(source: Source): Promise<void> {
    try {
      await api.request({
        path: `knowledgeSources/${encodeURIComponent(source.id)}/cancel`,
        method: 'POST',
      });
      toaster.show({
        type: 'success',
        title: t('knowledgeSources.stopped', { title: source.title }),
      });
    } catch {
      toaster.show({ type: 'error', title: t('supportEdit.saveFailed') });
    } finally {
      reload();
    }
  }

  async function remove(source: Source): Promise<void> {
    setPending(true);
    try {
      await api.request({
        path: `knowledgeSources/${encodeURIComponent(source.id)}`,
        method: 'DELETE',
      });
      toaster.show({
        type: 'success',
        title: t('knowledgeSources.removed', { title: source.title }),
      });
      setRemoving(null);
    } catch (failure: unknown) {
      toaster.show({
        type: 'error',
        title:
          statusOf(failure) === 409
            ? t('knowledgeSources.busy')
            : t('supportEdit.saveFailed'),
      });
    } finally {
      setPending(false);
      reload();
    }
  }

  const status = (source: Source): ReactElement => {
    if (source.status === 'syncing')
      return (
        <StatusBadge tone='info'>
          <Spinner className='size-3.5' />
          {source.syncTotal
            ? t('knowledgeSources.syncingProgress', {
                done: source.syncDone ?? 0,
                total: source.syncTotal,
              })
            : t('knowledgeSources.syncing')}
        </StatusBadge>
      );
    if (!source.lastOutcome)
      return (
        <span className='text-muted-foreground'>
          {t('knowledgeSources.never')}
        </span>
      );
    const label = t(`knowledgeSources.outcome.${source.lastOutcome}`);
    return (
      <div className='flex flex-col gap-0.5'>
        <span className='flex items-center gap-2'>
          <StatusBadge tone={OUTCOME_TONE[source.lastOutcome]}>
            {label}
          </StatusBadge>
          {source.lastSyncAt ? (
            <span className='text-muted-foreground text-xs'>
              {format.dateTime(source.lastSyncAt)}
            </span>
          ) : null}
        </span>
        {source.lastOutcome === 'failed' ? (
          <span className='text-muted-foreground text-xs'>
            {errorText(source.lastError)}
          </span>
        ) : null}
      </div>
    );
  };

  const columns: ColumnDef<Source>[] = [
    {
      id: 'title',
      header: t('knowledgeSources.fields.title'),
      cell: ({ row }) => (
        <div className='flex min-w-0 flex-col gap-0.5'>
          <span className='font-medium'>{row.original.title}</span>
          <a
            {...own}
            href={row.original.url}
            target='_blank'
            rel='noreferrer'
            className='text-muted-foreground max-w-80 truncate text-xs hover:underline'
          >
            {row.original.url}
          </a>
        </div>
      ),
    },
    {
      id: 'frequency',
      header: t('knowledgeSources.fields.frequency'),
      cell: ({ row }) =>
        row.original.enabled
          ? t(`knowledgeSources.frequency.${row.original.frequency}`)
          : t('knowledgeSources.off'),
    },
    {
      id: 'pages',
      header: t('knowledgeSources.fields.pages'),
      cell: ({ row }) => (
        <span className='flex items-center gap-2'>
          <button
            type='button'
            className='text-primary underline-offset-4 hover:underline'
            aria-label={t('knowledgeSources.viewPages', {
              title: row.original.title,
            })}
            onClick={(event) => {
              event.stopPropagation();
              setFailures(row.original);
            }}
          >
            {row.original.pageCount}
          </button>
          {row.original.failedCount ? (
            <button
              type='button'
              className='text-destructive text-xs hover:underline'
              onClick={(event) => {
                event.stopPropagation();
                setFailures(row.original);
              }}
            >
              {t('knowledgeSources.failedPages', {
                count: row.original.failedCount,
              })}
            </button>
          ) : null}
        </span>
      ),
    },
    {
      id: 'status',
      header: t('knowledgeSources.fields.lastSync'),
      cell: ({ row }) => status(row.original),
    },
    {
      id: 'actions',
      header: () => (
        <span className='sr-only'>{t('knowledgeSources.fields.actions')}</span>
      ),
      cell: ({ row }) => (
        <div {...own} className='flex justify-end gap-1'>
          {/* What was read, for anyone who sees the list. */}
          <Button
            variant='ghost'
            size='sm'
            onClick={() => setFailures(row.original)}
          >
            <FileTextIcon data-icon='inline-start' />
            {t('knowledgeSources.readPages')}
          </Button>
          {can.can ? (
            row.original.status === 'syncing' ? (
              <Button
                variant='ghost'
                size='sm'
                onClick={() => void stop(row.original)}
              >
                <CircleStopIcon data-icon='inline-start' />
                {t('knowledgeSources.stop')}
              </Button>
            ) : (
              <Button
                variant='ghost'
                size='sm'
                onClick={() => void syncNow(row.original)}
              >
                <RefreshCwIcon data-icon='inline-start' />
                {t('knowledgeSources.syncNow')}
              </Button>
            )
          ) : null}
          {can.can ? (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant='ghost'
                    size='icon'
                    aria-label={t('knowledgeSources.actionsMenu', {
                      title: row.original.title,
                    })}
                  />
                }
              >
                <MoreHorizontalIcon />
              </DropdownMenuTrigger>
              <DropdownMenuContent align='end'>
                <DropdownMenuGroup>
                  <DropdownMenuItem
                    disabled={row.original.status === 'syncing'}
                    onClick={() => void navigate(editPath(row.original))}
                  >
                    {t('actions.edit')}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    variant='destructive'
                    disabled={row.original.status === 'syncing'}
                    onClick={() => setRemoving(row.original)}
                  >
                    {t('knowledgeSources.remove')}
                  </DropdownMenuItem>
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <PageContainer>
      <PageHeader
        title={t('knowledgeSources.title')}
        description={t('knowledgeSources.description')}
        actions={
          can.can ? (
            <Button onClick={() => void navigate('new')}>
              <PlusIcon data-icon='inline-start' />
              {t('knowledgeSources.add')}
            </Button>
          ) : null
        }
      />
      {request.error ? (
        <LoadError error={request.error} onRetry={reload} />
      ) : !sources ? (
        <TableSkeleton />
      ) : (
        <DataTable
          columns={columns}
          data={sources}
          pagination={false}
          emptyMessage={t('knowledgeSources.empty')}
          onRowClick={
            can.can ? (row) => void navigate(editPath(row.original)) : undefined
          }
        />
      )}
      <PagesDialog source={failures} onClose={() => setFailures(null)} />
      <AlertDialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open && !pending) setRemoving(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t('knowledgeSources.removeTitle', {
                title: removing?.title ?? '',
              })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t('knowledgeSources.removeDescription')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>
              {t('actions.cancel')}
            </AlertDialogCancel>
            <AlertDialogAction
              variant='destructive'
              disabled={pending}
              onClick={(event) => {
                event.preventDefault();
                if (removing) void remove(removing);
              }}
            >
              {t('knowledgeSources.remove')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <Outlet context={{ reload }} />
    </PageContainer>
  );
}

/**
 * What a source's last sync found, side by side: every page on the left, failures first, and on the right the text
 * kept of the one chosen, as agents search it. The first page is chosen on opening.
 */
function PagesDialog({
  source,
  onClose,
}: {
  readonly source: Source | null;
  readonly onClose: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const errorText = useErrorText();
  const base = `knowledgeSources/${encodeURIComponent(source?.id ?? '')}/pages`;
  const pages = useListData<{ data: SourcePage[] }>(base, {
    active: source !== null,
  });
  const [chosenId, setChosenId] = useState<string | null>(null);
  const list = pages.data?.data ?? [];
  const chosen = list.find((page) => page.id === chosenId) ?? list[0] ?? null;
  const kept = useListData<{ data: SourcePage & { content: string | null } }>(
    `${base}/${encodeURIComponent(chosen?.id ?? '')}`,
    { active: source !== null && chosen !== null },
  );
  return (
    <Dialog
      open={source !== null}
      onOpenChange={(next) => {
        if (!next) {
          setChosenId(null);
          onClose();
        }
      }}
    >
      <DialogContent className='flex h-[85vh] flex-col gap-4 sm:max-w-6xl'>
        <DialogHeader>
          <DialogTitle>
            {t('knowledgeSources.pagesTitle', { title: source?.title ?? '' })}
          </DialogTitle>
        </DialogHeader>
        {pages.error ? (
          <LoadError error={pages.error} onRetry={pages.reload} />
        ) : !pages.data ? (
          <TableSkeleton />
        ) : (
          <div className='grid min-h-0 flex-1 grid-rows-[minmax(0,2fr)_minmax(0,3fr)] gap-4 md:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] md:grid-rows-1'>
            <ul
              aria-label={t('knowledgeSources.pagesTitle', {
                title: source?.title ?? '',
              })}
              className='flex min-h-0 flex-col overflow-y-auto border-b pb-2 text-sm md:border-r md:border-b-0 md:pr-2 md:pb-0'
            >
              {list.map((page) => (
                <li key={page.id}>
                  <button
                    type='button'
                    aria-current={page.id === chosen?.id ? 'true' : undefined}
                    className='hover:bg-muted aria-[current]:bg-muted flex w-full min-w-0 flex-col gap-0.5 rounded-md px-2 py-1.5 text-left'
                    onClick={() => setChosenId(page.id)}
                  >
                    <span className='flex min-w-0 items-center gap-2'>
                      <span className='truncate font-medium'>
                        {page.docId ? page.title : page.url}
                      </span>
                      {page.error ? (
                        <StatusBadge tone='danger' size='sm'>
                          {errorText(page.error)}
                        </StatusBadge>
                      ) : null}
                    </span>
                    {page.docId ? (
                      <span className='text-muted-foreground truncate text-xs'>
                        {new URL(page.url).pathname}
                      </span>
                    ) : null}
                  </button>
                </li>
              ))}
            </ul>
            <section className='flex min-h-0 min-w-0 flex-col gap-3 overflow-y-auto'>
              {chosen ? (
                <>
                  <div className='flex min-w-0 flex-col gap-0.5'>
                    <h3 className='truncate font-medium'>
                      {chosen.docId ? chosen.title : chosen.url}
                    </h3>
                    <a
                      href={chosen.url}
                      target='_blank'
                      rel='noreferrer'
                      className='text-muted-foreground truncate text-xs hover:underline'
                    >
                      {chosen.url}
                    </a>
                  </div>
                  {kept.error ? (
                    <LoadError error={kept.error} onRetry={kept.reload} />
                  ) : !kept.data || kept.data.data.id !== chosen.id ? (
                    <TableSkeleton />
                  ) : kept.data.data.content ? (
                    <Markdown className='text-sm'>
                      {kept.data.data.content}
                    </Markdown>
                  ) : (
                    <p className='text-muted-foreground text-sm'>
                      {chosen.error
                        ? errorText(chosen.error)
                        : t('knowledgeSources.nothingKept')}
                    </p>
                  )}
                </>
              ) : (
                <p className='text-muted-foreground text-sm'>
                  {t('knowledgeSources.noPages')}
                </p>
              )}
            </section>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
