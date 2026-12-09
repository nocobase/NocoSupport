import { useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ColumnDef, flexRender } from '@tanstack/react-table';
import { MoreHorizontalIcon } from 'lucide-react';
import { type ReactElement, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';

import { DataTable } from '#components/data-table';
import { RecordLink } from '#components/record-link';
import { cn } from 'cn';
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '#components/ui/dropdown-menu';
import { useListData } from '#hooks/use-list-data';

import { CompanyLogo } from '../companies/company-logo.js';
import { InitialAvatar } from '../initial-avatar.js';
import { LoadError } from '../load-error.js';
import { settingsCard } from '../settings-layout.js';
import { TableSkeleton } from '../skeletons.js';
import type { ImGroup } from './types.js';

const GROUPS_READ_EVERY_MS = 10_000;

/**
 * The groups a channel's bot was mentioned in, and which company each is. A channel gives its own words for what it
 * calls them. On a person channel's settings page it is a card under its title; on a group channel's groups page under
 * Service > Channels it is the page's table (`bare`).
 */
export function ImGroupsSection({
  request,
  editable,
  base,
  title,
  hint,
  showKind = true,
  nameLabel,
  bare = false,
  rows,
  filtered = false,
  onClearFilters,
}: {
  readonly request: ReturnType<typeof useListData<{ data: ImGroup[] }>>;
  readonly editable: boolean;
  /** The channel's path under the API, such as `supportFeishu`. */
  readonly base: string;
  readonly title?: string;
  readonly hint?: string;
  /** Whether internal and external mean anything here. */
  readonly showKind?: boolean;
  /** The first column's title, when "Name" says too little: a group's name, or a channel's. */
  readonly nameLabel?: string;
  /** The table alone, without the card and its heading: the page's own content. */
  readonly bare?: boolean;
  /** The groups to show, when a page filters them; every group otherwise. */
  readonly rows?: readonly ImGroup[];
  /** Whether filters are applied, so an empty table says nothing matches and offers to clear them. */
  readonly filtered?: boolean;
  readonly onClearFilters?: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const location = useLocation();
  const navigate = useNavigate();
  // Unbinding and removing ask first, in the same dialog.
  const [confirming, setConfirming] = useState<{
    readonly group: ImGroup;
    readonly action: 'unbind' | 'remove';
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const nameOf = (group: ImGroup) => group.name ?? t('imChannel.unnamed');
  // A group appears, and its waiting count changes, without anyone on this page: read again while it is in view.
  const { reload } = request;
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') reload();
    }, GROUPS_READ_EVERY_MS);
    return () => window.clearInterval(timer);
  }, [reload]);

  async function confirm(
    group: ImGroup,
    action: 'unbind' | 'remove',
  ): Promise<void> {
    setBusy(true);
    try {
      await api.request({
        path: `${base}/groups/${encodeURIComponent(group.id)}${
          action === 'unbind' ? '/binding' : ''
        }`,
        method: 'DELETE',
      });
      setConfirming(null);
    } catch {
      toaster.show({ type: 'error', title: t('supportEdit.saveFailed') });
    } finally {
      setBusy(false);
      request.reload();
    }
  }

  async function retry(group: ImGroup): Promise<void> {
    try {
      await api.request({
        path: `${base}/groups/${encodeURIComponent(group.id)}/retry`,
        method: 'POST',
      });
      toaster.show({ type: 'success', title: t('imChannel.retried') });
    } catch {
      toaster.show({ type: 'error', title: t('supportEdit.saveFailed') });
    } finally {
      request.reload();
    }
  }

  const openBinding = (group: ImGroup) =>
    void navigate({
      pathname: `groups/${group.id}/binding`,
      search: location.search,
    });
  const columns: ColumnDef<ImGroup>[] = [
    {
      id: 'name',
      header: nameLabel ?? t('imChannel.fields.name'),
      cell: ({ row }) => (
        <span className='font-medium'>{nameOf(row.original)}</span>
      ),
    },
    ...(showKind
      ? [
          {
            id: 'kind',
            header: t('imChannel.fields.kind'),
            cell: ({ row }) =>
              t(
                row.original.external
                  ? 'imChannel.external'
                  : 'imChannel.internal',
              ),
          } satisfies ColumnDef<ImGroup>,
        ]
      : []),
    {
      id: 'company',
      header: t('imChannel.fields.company'),
      cell: ({ row }) =>
        row.original.company ? (
          // The company opens in a drawer over the page, rather than the group's binding as the rest of the row does.
          <RecordLink
            to={`companies/${encodeURIComponent(row.original.company.id)}`}
            className='inline-flex items-center gap-2 font-normal'
            onClick={(event) => event.stopPropagation()}
          >
            <CompanyLogo
              company={row.original.company}
              size='sm'
              className='size-5 [&_svg]:size-3'
            />
            {row.original.company.name}
          </RecordLink>
        ) : (
          // Its messages wait until it is bound: something to do, so in the warning tone.
          <StatusBadge size='sm' tone='warning'>
            {t('imChannel.unbound')}
          </StatusBadge>
        ),
    },
    {
      id: 'contact',
      header: t('imChannel.fields.contact'),
      // Its avatar and name, opening the contact in a drawer over the page, as the company does.
      cell: ({ row }) =>
        row.original.contact ? (
          <RecordLink
            to={`contacts/${encodeURIComponent(row.original.contact.id)}`}
            className='inline-flex items-center gap-2 font-normal'
            onClick={(event) => event.stopPropagation()}
          >
            <InitialAvatar
              id={row.original.contact.id}
              name={row.original.contact.name}
              size='sm'
              className='data-[size=sm]:size-5'
            />
            {row.original.contact.name}
          </RecordLink>
        ) : (
          '—'
        ),
    },
    {
      // What the group has brought: the tickets not yet done, then how many in all, quieter. The whole of it opens All
      // tickets narrowed to the group, where what is not done comes first; a click opens the list, not the group's
      // binding as the rest of the row does.
      id: 'tickets',
      header: t('imChannel.fields.tickets'),
      cell: ({ row }) => {
        if (!row.original.tickets) return '—';
        return (
          <Link
            to={`/tickets/everything?imGroup=${encodeURIComponent(row.original.id)}`}
            // One link: under the pointer the whole of it turns, its quieter part with it.
            className='group/tickets whitespace-nowrap hover:text-primary'
            onClick={(event) => event.stopPropagation()}
          >
            {row.original.openTickets
              ? t('imChannel.ticketsOpen', {
                  count: row.original.openTickets,
                })
              : null}
            <span
              className={
                row.original.openTickets
                  ? 'text-muted-foreground group-hover/tickets:text-primary'
                  : undefined
              }
            >
              {row.original.openTickets ? ' / ' : ''}
              {t('imChannel.ticketsTotal', { count: row.original.tickets })}
            </span>
          </Link>
        );
      },
    },
    {
      id: 'messages',
      header: t('imChannel.fields.messages'),
      cell: ({ row }) => (
        <span className='flex flex-col'>
          {row.original.waiting ? (
            <span>
              {t('imChannel.waiting', { count: row.original.waiting })}
            </span>
          ) : null}
          {row.original.failed ? (
            <span className='text-destructive'>
              {t('imChannel.failed', { count: row.original.failed })}
            </span>
          ) : null}
          {!row.original.waiting && !row.original.failed ? '—' : null}
        </span>
      ),
    },
    ...(editable
      ? [
          {
            id: 'actions',
            header: () => (
              <span className='sr-only'>{t('imChannel.fields.actions')}</span>
            ),
            cell: ({ row }) => (
              // The menu's own clicks, its items rendered elsewhere included, are not the row's.
              <div
                className='flex justify-end'
                onClick={(event) => event.stopPropagation()}
              >
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button
                        variant='ghost'
                        size='icon'
                        className='-mr-2'
                        aria-label={nameOf(row.original)}
                      />
                    }
                  >
                    <MoreHorizontalIcon />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align='end'>
                    <DropdownMenuGroup>
                      <DropdownMenuItem
                        onClick={() => openBinding(row.original)}
                      >
                        {t(
                          row.original.company
                            ? 'imChannel.rebind'
                            : 'imChannel.bind',
                        )}
                      </DropdownMenuItem>
                      {row.original.failed ? (
                        <DropdownMenuItem
                          onClick={() => void retry(row.original)}
                        >
                          {t('imChannel.retry')}
                        </DropdownMenuItem>
                      ) : null}
                      {row.original.company ? (
                        <DropdownMenuItem
                          variant='destructive'
                          onClick={() =>
                            setConfirming({
                              group: row.original,
                              action: 'unbind',
                            })
                          }
                        >
                          {t('imChannel.unbind')}
                        </DropdownMenuItem>
                      ) : null}
                      <DropdownMenuItem
                        variant='destructive'
                        onClick={() =>
                          setConfirming({
                            group: row.original,
                            action: 'remove',
                          })
                        }
                      >
                        {t('imChannel.remove')}
                      </DropdownMenuItem>
                    </DropdownMenuGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            ),
          } satisfies ColumnDef<ImGroup>,
        ]
      : []),
  ];

  const content = (
    <>
      {request.error ? (
        <LoadError error={request.error} onRetry={request.reload} />
      ) : request.loading && !request.data ? (
        <TableSkeleton />
      ) : (
        <DataTable
          columns={columns}
          data={[...(rows ?? request.data?.data ?? [])]}
          // A page at a time, the groups read in one go and paged here, as the filters work on them all.
          pageSize={20}
          pageSizeOptions={[20, 50, 100]}
          showSelectedCount={false}
          // On its page it is the page's list, ruled as the mail list is; in a settings card it keeps its frame.
          variant={bare ? 'ruled' : 'framed'}
          listState={filtered && rows?.length === 0 ? 'no-results' : undefined}
          onClearFilters={onClearFilters}
          // A group opens its binding from anywhere on its row, as the mailbox and pending mail lists open.
          onRowClick={editable ? (row) => openBinding(row.original) : undefined}
          // On a phone each group is a few lines rather than a table wider than the screen: its name, with its kind
          // and its menu; then its company, what waits after it when anything does, and its tickets at the right. Its
          // default contact is left to the table and the binding.
          // On its page the rows are ruled as the mail list's are; in a settings card each keeps a frame.
          renderCard={(row, card) => {
            const cell = (id: string) => {
              const found = row
                .getVisibleCells()
                .find((each) => each.column.id === id);
              return found
                ? flexRender(found.column.columnDef.cell, found.getContext())
                : null;
            };
            const group = row.original;
            const waits = Boolean(group.waiting || group.failed);
            return (
              <div
                className={cn(
                  'flex flex-col gap-1.5 py-3 text-sm',
                  bare
                    ? 'border-b px-4 sm:px-6'
                    : 'rounded-lg border bg-card px-4',
                  editable && 'cursor-pointer transition-colors hover:bg-tint',
                )}
                onClick={
                  editable
                    ? (event) => {
                        if (
                          (event.target as HTMLElement).closest(
                            'a,button,[role=menuitem]',
                          )
                        )
                          return;
                        openBinding(group);
                      }
                    : undefined
                }
              >
                <div className='flex min-w-0 items-center gap-2'>
                  <span className='min-w-0 flex-1 truncate font-medium'>
                    {nameOf(group)}
                    {showKind ? (
                      <span className='text-xs font-normal text-muted-foreground'>
                        {' '}
                        {t(
                          group.external
                            ? 'imChannel.external'
                            : 'imChannel.internal',
                        )}
                      </span>
                    ) : null}
                  </span>
                  {card.actions ? (
                    <span className='-my-1.5 -mr-2 shrink-0'>
                      {card.actions}
                    </span>
                  ) : null}
                </div>
                <div className='flex min-w-0 items-center gap-3'>
                  <span className='flex min-w-0 flex-1 items-center gap-2'>
                    <span className='min-w-0 truncate'>{cell('company')}</span>
                    {waits ? (
                      <span className='shrink-0 text-xs'>
                        {cell('messages')}
                      </span>
                    ) : null}
                  </span>
                  {group.tickets ? (
                    <span className='shrink-0 text-xs'>{cell('tickets')}</span>
                  ) : null}
                </div>
              </div>
            );
          }}
        />
      )}
      <AlertDialog
        open={confirming !== null}
        onOpenChange={(open) => {
          if (!open && !busy) setConfirming(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirming
                ? t(`imChannel.${confirming.action}Title`, {
                    name: nameOf(confirming.group),
                  })
                : null}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirming
                ? t(`imChannel.${confirming.action}Description`)
                : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>
              {t('actions.cancel')}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              variant='destructive'
              onClick={(event) => {
                event.preventDefault();
                if (confirming)
                  void confirm(confirming.group, confirming.action);
              }}
            >
              {confirming ? t(`imChannel.${confirming.action}`) : null}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
  return bare ? (
    content
  ) : (
    <section className={settingsCard}>
      <div className='flex flex-col gap-1.5'>
        <h2 className='text-base font-medium'>{title}</h2>
        <p className='text-sm text-muted-foreground'>{hint}</p>
      </div>
      {content}
    </section>
  );
}
