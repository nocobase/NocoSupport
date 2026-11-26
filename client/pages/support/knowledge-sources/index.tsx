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
  SearchIcon,
  XIcon,
} from 'lucide-react';
import {
  Fragment,
  type ReactElement,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from 'react';
import { Outlet, useNavigate } from 'react-router';

import { DataTable } from '#components/data-table';
import { Markdown } from '#components/markdown';
import { PageContainer } from '#components/page-container';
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
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '#components/ui/empty';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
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
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '#components/ui/input-group';
import { Spinner } from '#components/ui/spinner';
import { useListData } from '#hooks/use-list-data';

import { statusOf } from '../errors.js';
import { KnowledgeHeader } from '../knowledge-header.js';
import { LoadError } from '../load-error.js';
import { settingsPage } from '../settings-layout.js';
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

// A row's actions: on hover only their colour changes, with no background, as the header's Add source.
const QUIET_ACTION =
  'hover:bg-transparent hover:text-primary dark:hover:bg-transparent';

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
 * daily or weekly. Anyone who reads the knowledge base sees them; changing them needs its `edit.all`. The External docs
 * tab of the knowledge base (`KnowledgeHeader`).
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
            // Its own words' width: the rest of the line opens the row, as everywhere else on it.
            className='text-muted-foreground max-w-80 self-start truncate text-xs hover:text-primary'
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
          : t('knowledgeSources.frequency.manual'),
    },
    {
      id: 'pages',
      header: t('knowledgeSources.fields.pages'),
      cell: ({ row }) => (
        <span className='flex items-center gap-2'>
          <button
            type='button'
            className='text-primary hover:text-primary/80'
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
              className='text-destructive text-xs hover:text-destructive/80'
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
            className={QUIET_ACTION}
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
                className={QUIET_ACTION}
                onClick={() => void stop(row.original)}
              >
                <CircleStopIcon data-icon='inline-start' />
                {t('knowledgeSources.stop')}
              </Button>
            ) : (
              <Button
                variant='ghost'
                size='sm'
                className={QUIET_ACTION}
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
    <PageContainer className={settingsPage}>
      <KnowledgeHeader
        current='sources'
        description={t('knowledgeSources.description')}
        actions={
          can.can ? (
            // Quiet, as the header's other tools are: the plus and its name in the text's colour, no fill, under the
            // pointer too, where only its colour changes.
            <Button
              variant='ghost'
              className='hover:bg-transparent hover:text-primary dark:hover:bg-transparent'
              onClick={() => void navigate('new')}
            >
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

/** The name the marked words go by in the page's styles (`::highlight(knowledge-search)` in client/styles.css). */
const MARKED = 'knowledge-search';

/**
 * Marks the searched words in rendered text without touching it, through the browser's highlight registry, and brings
 * the first into view; a browser without one shows the text unmarked. Read again when the text changes.
 */
function useMarkedText(
  ref: RefObject<HTMLElement | null>,
  words: string,
  text: unknown,
): void {
  useEffect(() => {
    const root = ref.current;
    const registry = typeof CSS === 'undefined' ? undefined : CSS.highlights;
    const terms = words.toLowerCase().split(/\s+/u).filter(Boolean);
    if (!root || !registry || typeof Highlight === 'undefined' || !terms.length)
      return;
    const ranges: Range[] = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const value = (node.textContent ?? '').toLowerCase();
      for (const term of terms)
        for (
          let at = value.indexOf(term);
          at !== -1;
          at = value.indexOf(term, at + term.length)
        ) {
          const range = document.createRange();
          range.setStart(node, at);
          range.setEnd(node, at + term.length);
          ranges.push(range);
        }
    }
    registry.set(MARKED, new Highlight(...ranges));
    ranges[0]?.startContainer.parentElement?.scrollIntoView({
      block: 'center',
    });
    return () => {
      registry.delete(MARKED);
    };
  }, [ref, words, text]);
}

/** Text cut at each match, each piece with where it starts in the text; every other piece is a match. */
function piecesOf(
  text: string,
  pattern: RegExp,
): { part: string; at: number; matched: boolean }[] {
  let at = 0;
  return text.split(pattern).map((part, index) => {
    const piece = { part, at, matched: index % 2 === 1 };
    at += part.length;
    return piece;
  });
}

/** Text with each of the searched words marked, ignoring case. */
function Highlighted({
  text,
  words,
}: {
  readonly text: string;
  readonly words: string;
}): ReactElement {
  const terms = words
    .split(/\s+/u)
    .filter(Boolean)
    .map((term) => term.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&'));
  if (!terms.length) return <>{text}</>;
  const parts = piecesOf(text, new RegExp(`(${terms.join('|')})`, 'giu'));
  return (
    <>
      {parts.map(({ part, at: start, matched }) =>
        matched ? (
          <mark
            key={start}
            className='bg-primary/15 text-foreground rounded-sm'
          >
            {part}
          </mark>
        ) : (
          <Fragment key={start}>{part}</Fragment>
        ),
      )}
    </>
  );
}

/** An address as people read it; as it is when it does not decode. */
function readable(url: string): string {
  try {
    return decodeURI(url);
  } catch {
    return url;
  }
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
  const format = useTicketFormat();
  const base = `knowledgeSources/${encodeURIComponent(source?.id ?? '')}/pages`;
  const pages = useListData<{ data: SourcePage[] }>(base, {
    active: source !== null,
  });
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  // Searched a moment after typing stops: titles and addresses, then the pages' text as agents search it.
  const [searched, setSearched] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setSearched(query.trim()), 250);
    return () => clearTimeout(timer);
  }, [query]);
  const found = useListData<{ data: SourcePage[] }>(
    `${base}?q=${encodeURIComponent(searched)}`,
    { active: source !== null && searched !== '', keepPreviousData: true },
  );
  const all = pages.data?.data ?? [];
  const list = searched ? (found.data?.data ?? []) : all;
  // A page stays shown on the right while the list narrows.
  const chosen =
    [...all, ...list].find((page) => page.id === chosenId) ?? list[0] ?? null;
  const contentRef = useRef<HTMLDivElement>(null);
  const kept = useListData<{ data: SourcePage & { content: string | null } }>(
    `${base}/${encodeURIComponent(chosen?.id ?? '')}`,
    { active: source !== null && chosen !== null },
  );
  // The searched words marked in the page's text too, the first brought into view.
  useMarkedText(contentRef, searched, kept.data);
  return (
    <Dialog
      open={source !== null}
      onOpenChange={(next) => {
        if (!next) {
          setChosenId(null);
          setQuery('');
          setSearched('');
          onClose();
        }
      }}
    >
      <DialogContent
        showCloseButton={false}
        className='flex h-[85vh] flex-col gap-4 sm:max-w-6xl'
      >
        <DialogHeader style={{ paddingRight: 0 }}>
          {/* The title with the count and time of its sync close beneath it; the search (the whole dialog's: titles and
              text) and the close button centred beside them, as the dialog's own close button in its corner would not be. */}
          <div className='flex flex-wrap items-center gap-3'>
            <div className='flex min-w-0 flex-1 flex-col gap-0.5'>
              <DialogTitle className='truncate'>
                {t('knowledgeSources.pagesTitle', {
                  title: source?.title ?? '',
                })}
              </DialogTitle>
              {pages.data ? (
                <DialogDescription style={{ lineHeight: 1.4 }}>
                  {t('knowledgeSources.pagesSummary', { count: all.length })}
                  {source?.lastSyncAt
                    ? ` · ${t('knowledgeSources.syncedAt', {
                        time: format.dateTime(source.lastSyncAt),
                      })}`
                    : ''}
                </DialogDescription>
              ) : null}
            </div>
            <InputGroup className='order-3 w-full sm:order-2 sm:w-80'>
              <InputGroupAddon>
                <SearchIcon />
              </InputGroupAddon>
              <InputGroupInput
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                type='search'
                autoComplete='off'
                placeholder={t('knowledgeSources.searchPages')}
                aria-label={t('knowledgeSources.searchPages')}
              />
            </InputGroup>
            <DialogClose
              render={
                <Button
                  variant='ghost'
                  size='icon-sm'
                  className='order-2 sm:order-3'
                  aria-label={t('actions.close')}
                />
              }
            >
              <XIcon />
            </DialogClose>
          </div>
        </DialogHeader>
        {pages.error ? (
          <LoadError error={pages.error} onRetry={pages.reload} />
        ) : !pages.data ? (
          <TableSkeleton />
        ) : searched && found.data && list.length === 0 ? (
          // Nothing to list or read: one message over the whole dialog, not two empty panes.
          <Empty className='flex-1'>
            <EmptyHeader>
              <EmptyMedia variant='icon'>
                <SearchIcon />
              </EmptyMedia>
              <EmptyTitle>
                {t('knowledgeSources.noMatch', { q: searched })}
              </EmptyTitle>
              <EmptyDescription>
                {t('knowledgeSources.noMatchHint')}
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button
                variant='outline'
                onClick={() => {
                  setQuery('');
                  setSearched('');
                }}
              >
                {t('knowledgeSources.clearSearch')}
              </Button>
            </EmptyContent>
          </Empty>
        ) : (
          <div className='grid min-h-0 flex-1 grid-rows-[minmax(0,2fr)_minmax(0,3fr)] gap-4 md:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] md:grid-rows-1'>
            <div className='flex min-h-0 flex-col gap-2 border-b pb-2 md:border-r md:border-b-0 md:pr-2 md:pb-0'>
              <ul
                aria-label={t('knowledgeSources.pagesTitle', {
                  title: source?.title ?? '',
                })}
                className='-ml-2 flex min-h-0 flex-col overflow-y-auto text-sm'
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
                          <Highlighted
                            text={page.docId ? page.title : page.url}
                            words={searched}
                          />
                        </span>
                        {page.error ? (
                          <StatusBadge tone='danger' size='sm'>
                            {errorText(page.error)}
                          </StatusBadge>
                        ) : null}
                      </span>
                      {page.docId ? (
                        <span className='text-muted-foreground truncate text-xs'>
                          <Highlighted
                            text={readable(new URL(page.url).pathname)}
                            words={searched}
                          />
                        </span>
                      ) : null}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
            <section className='flex min-h-0 min-w-0 flex-col gap-3 overflow-y-auto'>
              {chosen ? (
                <>
                  {/* The page's own title, above the headings of its text, and where it was read from. */}
                  <div className='flex min-w-0 flex-col gap-1 border-b pb-3'>
                    <h3 className='truncate text-xl font-semibold'>
                      {chosen.docId ? chosen.title : chosen.url}
                    </h3>
                    <a
                      href={chosen.url}
                      target='_blank'
                      rel='noreferrer'
                      className='text-muted-foreground truncate text-xs hover:text-primary'
                    >
                      {chosen.url}
                    </a>
                  </div>
                  {kept.error ? (
                    <LoadError error={kept.error} onRetry={kept.reload} />
                  ) : !kept.data || kept.data.data.id !== chosen.id ? (
                    <TableSkeleton />
                  ) : kept.data.data.content ? (
                    <div ref={contentRef}>
                      <Markdown className='text-sm'>
                        {kept.data.data.content}
                      </Markdown>
                    </div>
                  ) : (
                    <p className='text-muted-foreground text-sm'>
                      {chosen.error
                        ? errorText(chosen.error)
                        : t('knowledgeSources.nothingKept')}
                    </p>
                  )}
                </>
              ) : all.length === 0 ? (
                <p className='text-muted-foreground text-sm'>
                  {t('knowledgeSources.noPages')}
                </p>
              ) : null}
            </section>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
