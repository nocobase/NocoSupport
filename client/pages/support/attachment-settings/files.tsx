import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ColumnDef } from '@tanstack/react-table';
import {
  MoreHorizontalIcon,
  PaperclipIcon,
  SearchIcon,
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
import { useSearchParams } from 'react-router';

import { DataTable } from '#components/data-table';
import { DataTableColumnHeader } from '#components/data-table/column-header';
import { ListToolbar } from '#components/list-toolbar';
import { useListToolbar } from '#hooks/use-list-toolbar';
import { Badge } from '#components/ui/badge';
import { Button } from '#components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '#components/ui/dropdown-menu';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '#components/ui/empty';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '#components/ui/input-group';
import { Spinner } from '#components/ui/spinner';
import { useListData } from '#hooks/use-list-data';
import { useListLocation } from '#hooks/use-list-location';
import { useTableUrlState } from '#hooks/use-table-url-state';
import { useUrlSearch } from '#hooks/use-url-search';

import { formatSize, useAttachmentLocale } from '../attachments/format.js';
import { DeleteDialog, type DeleteTarget } from '../delete-dialog.js';
import { LoadError } from '../load-error.js';
import { TableSkeleton } from '../skeletons.js';
import { FilterSelect } from '../tickets/filter-select.js';
import { useTicketFormat } from '../tickets/format.js';
import { TruncatedText } from '../truncated.js';
import type { Named } from '../types.js';
import { useAttachmentSettings } from './context.js';

const OWNER_TYPES = ['ticket', 'task', 'approval', 'company'] as const;
type OwnerType = (typeof OWNER_TYPES)[number];
const OWNER_FILTERS = [...OWNER_TYPES, 'unattached'] as const;
// 50 per page, as the design's list (§3.9).
const PAGE_SIZES = [20, 50, 100];
// File names mix languages and extensions, so the name column does not sort (T1.8, design §12); the owner and the
// uploader live in other tables, so they do not sort either.
const SORTABLE = ['createdAt', 'size'];

interface FileRow {
  readonly id: string;
  readonly filename: string;
  readonly size: number;
  readonly createdAt: string;
  readonly owner: {
    readonly type: OwnerType;
    readonly id: string;
    /** Null when the viewer may not see that record. */
    readonly label: string | null;
  } | null;
  readonly uploadedBy: Named | null;
}

interface FilesBody {
  readonly data: FileRow[];
  readonly meta: { readonly total: number };
}

/**
 * Tab Files (attachments design §3.9): every stored file's metadata, server-paged, searched by name and filtered by
 * what it belongs to. Nothing opens from here (a file opens on its record's page); the record is named only when the
 * viewer may see it. Unattached uploads can be deleted with `update`.
 */
export default function AttachmentFilesTab(): ReactElement {
  const { t } = useTranslation();
  const locale = useAttachmentLocale();
  const format = useTicketFormat();
  const { revision, reportLoading } = useAttachmentSettings();
  const update = useCan({
    resource: { type: 'settings', id: 'support.attachments' },
    action: 'update',
  });
  const canDelete = update.can;
  const searchRef = useRef<HTMLInputElement>(null);
  const [params] = useSearchParams();
  const { search, text, inputProps, clear, updateParams } = useUrlSearch({
    resetParams: ['page'],
  });
  const owner = OWNER_FILTERS.find((value) => value === params.get('owner'));
  const hasFilters = text.trim() !== '' || owner !== undefined;
  // The filter toggle and its panel, the search first; the toggle in the row above the list.
  const toolbar = useListToolbar({
    searchRef,
    activeCount: (search ? 1 : 0) + (owner ? 1 : 0),
  });
  function clearFilters(): void {
    clear((next) => next.delete('owner'));
    searchRef.current?.focus();
  }

  const { active } = useListLocation();
  // The request reads the page and the order from the URL as the table writes them (`page`, `pageSize`, `sort`,
  // `order`), so the table can be told the total the request answers.
  const page = Math.max(1, Number(params.get('page')) || 1);
  const pageSize = PAGE_SIZES.includes(Number(params.get('pageSize')))
    ? Number(params.get('pageSize'))
    : 50;
  const sort = SORTABLE.includes(params.get('sort') ?? '')
    ? (params.get('sort') ?? 'createdAt')
    : 'createdAt';
  const order = params.get('order') === 'asc' ? 'asc' : 'desc';
  const query = new URLSearchParams({
    sort,
    order: params.get('sort') ? order : 'desc',
    page: String(page),
    pageSize: String(pageSize),
  });
  if (search) query.set('q', search);
  if (owner) query.set('owner', owner);
  const request = useListData<FilesBody>(`attachments?${query}`, {
    active,
    keepPreviousData: true,
  });
  const { reload } = request;
  const loading = request.loading && active;
  const rows = request.data?.data;
  const total = request.data?.meta.total;
  // A page past the end (rows deleted meanwhile) moves back to the last one.
  const tableState = useTableUrlState({
    active,
    revision: request.revision,
    rowCount: !request.loading && !request.error ? total : undefined,
    defaultPageSize: 50,
    pageSizeOptions: PAGE_SIZES,
    sortColumns: SORTABLE,
    defaultSorting: [{ id: 'createdAt', desc: true }],
  });
  const error = tableState.error ?? request.error;

  const firstRef = useRef(true);
  useEffect(() => {
    if (firstRef.current) {
      firstRef.current = false;
      return;
    }
    reload();
  }, [revision, reload]);
  useEffect(() => {
    reportLoading(loading);
  }, [loading, reportLoading]);

  const [deletion, setDeletion] = useState<{
    readonly open: boolean;
    readonly target: DeleteTarget | null;
    readonly next: string | null;
  }>({ open: false, target: null, next: null });
  // After a delete: the next row's menu, else the search box (A6).
  const afterDeleteRef = useMemo<{ readonly current: HTMLElement | null }>(
    () => ({
      get current() {
        const id = nextRef.current;
        return (
          (id
            ? document.querySelector<HTMLElement>(
                `[data-file-menu="${CSS.escape(id)}"]`,
              )
            : null) ?? searchRef.current
        );
      },
    }),
    [],
  );
  const nextRef = useRef<string | null>(null);

  const ownerLabel = useCallback(
    (type: OwnerType | 'unattached'): string =>
      t(`attachmentSettings.files.ownerType.${type}`),
    [t],
  );

  const columns = useMemo<ColumnDef<FileRow>[]>(() => {
    const list: ColumnDef<FileRow>[] = [
      {
        accessorKey: 'filename',
        enableHiding: false,
        enableSorting: false,
        header: t('attachmentSettings.files.columns.name'),
        cell: ({ row }) => (
          <TruncatedText className='max-w-64' value={row.original.filename} />
        ),
      },
      {
        id: 'owner',
        enableSorting: false,
        header: t('attachmentSettings.files.columns.owner'),
        cell: ({ row }) => {
          const value = row.original.owner;
          return (
            <span className='flex max-w-72 min-w-0 items-center gap-2'>
              <Badge variant='outline' className='shrink-0'>
                {ownerLabel(value?.type ?? 'unattached')}
              </Badge>
              {value ? (
                value.label ? (
                  <TruncatedText className='min-w-0' value={value.label} />
                ) : (
                  <span className='truncate text-muted-foreground'>
                    {t('attachmentSettings.files.ownerHidden')}
                  </span>
                )
              ) : null}
            </span>
          );
        },
      },
      {
        id: 'uploadedBy',
        enableSorting: false,
        header: t('attachmentSettings.files.columns.uploadedBy'),
        cell: ({ row }) => (
          <TruncatedText
            className='max-w-40'
            value={row.original.uploadedBy?.name ?? '—'}
          />
        ),
      },
      {
        accessorKey: 'size',
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            title={t('attachmentSettings.files.columns.size')}
            className='justify-end text-right'
          />
        ),
        cell: ({ row }) => (
          <div className='text-right whitespace-nowrap tabular-nums'>
            {formatSize(row.original.size, locale)}
          </div>
        ),
      },
      {
        accessorKey: 'createdAt',
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            title={t('attachmentSettings.files.columns.createdAt')}
          />
        ),
        cell: ({ row }) => (
          <time
            dateTime={row.original.createdAt}
            title={format.fullDateTime(row.original.createdAt)}
            className='whitespace-nowrap'
          >
            {format.dateTime(row.original.createdAt)}
          </time>
        ),
      },
    ];
    if (canDelete)
      list.push({
        id: 'actions',
        enableHiding: false,
        enableSorting: false,
        header: () => (
          <span className='sr-only'>{t('support.actions.label')}</span>
        ),
        cell: ({ row }) =>
          // Only an upload nobody attached can be deleted here (design §3.9); attached files have no actions.
          row.original.owner === null ? (
            <div className='flex justify-end'>
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant='ghost'
                      size='icon-sm'
                      data-file-menu={row.original.id}
                      aria-label={t('attachmentSettings.files.rowActions', {
                        name: row.original.filename,
                      })}
                    />
                  }
                >
                  <MoreHorizontalIcon />
                </DropdownMenuTrigger>
                <DropdownMenuContent align='end' className='w-auto min-w-40'>
                  <DropdownMenuGroup>
                    <DropdownMenuItem
                      variant='destructive'
                      onClick={() => {
                        const index = (rows ?? []).findIndex(
                          (item) => item.id === row.original.id,
                        );
                        const after = (rows ?? [])
                          .slice(index + 1)
                          .find((item) => item.owner === null);
                        setDeletion({
                          open: true,
                          next: after?.id ?? null,
                          target: {
                            name: row.original.filename,
                            path: `attachments/${encodeURIComponent(row.original.id)}`,
                          },
                        });
                      }}
                    >
                      <Trash2Icon />
                      {t('support.actions.delete')}
                    </DropdownMenuItem>
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          ) : null,
      });
    return list;
  }, [canDelete, format, locale, ownerLabel, rows, t]);

  let content: ReactElement;
  if (error && !rows)
    content = (
      <LoadError
        error={error}
        onRetry={() => {
          reload();
          searchRef.current?.focus();
        }}
      />
    );
  else if (rows === undefined) content = <TableSkeleton />;
  else if (rows.length === 0 && !hasFilters)
    content = (
      <Empty className='min-h-48 border border-dashed'>
        <EmptyHeader>
          <EmptyMedia variant='icon'>
            <PaperclipIcon />
          </EmptyMedia>
          <EmptyTitle>{t('attachmentSettings.files.empty')}</EmptyTitle>
          <EmptyDescription>
            {t('attachmentSettings.files.emptyHint')}
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  else
    content = (
      <DataTable
        {...tableState}
        columns={columns}
        data={rows}
        getRowId={(row) => row.id}
        showSelectedCount={false}
        loading={loading}
        manualPagination
        rowCount={total ?? 0}
        manualSorting
        emptyMessage={
          <div className='flex flex-col items-center gap-2'>
            <span>{t('attachmentSettings.files.noResults')}</span>
            <Button variant='link' size='sm' onClick={clearFilters}>
              {t('support.filters.clear')}
            </Button>
          </div>
        }
      />
    );

  return (
    <div className='flex flex-col gap-4'>
      <ListToolbar
        state={toolbar}
        search={
          <InputGroup className='w-full sm:max-w-xs'>
            <InputGroupAddon>
              <SearchIcon />
            </InputGroupAddon>
            <InputGroupInput
              ref={searchRef}
              {...inputProps}
              placeholder={t('attachmentSettings.files.search')}
              aria-label={t('attachmentSettings.files.search')}
            />
          </InputGroup>
        }
        filters={
          <>
            <FilterSelect
              value={owner}
              allLabel={t('attachmentSettings.files.ownerAll')}
              groups={[
                {
                  options: OWNER_FILTERS.map((value) => ({
                    value,
                    label: ownerLabel(value),
                  })),
                },
              ]}
              onChange={(value) =>
                updateParams((next) => {
                  if (value) next.set('owner', value);
                  else next.delete('owner');
                  next.delete('page');
                })
              }
              aria-label={t('attachmentSettings.files.owner')}
            />
            {hasFilters ? (
              <Button variant='ghost' onClick={clearFilters}>
                {t('support.filters.clear')}
              </Button>
            ) : null}
          </>
        }
        embedded={{
          actions:
            loading && rows !== undefined ? (
              <Spinner className='text-muted-foreground' />
            ) : null,
        }}
      />
      {content}
      <DeleteDialog
        open={deletion.open}
        onOpenChange={(open) =>
          setDeletion((current) => ({ ...current, open }))
        }
        target={deletion.target}
        title={(name) => t('attachmentSettings.files.deleteTitle', { name })}
        description={t('attachmentSettings.files.deleteDescription')}
        success={(name) => t('attachmentSettings.files.deleted', { name })}
        refusals={{
          ATTACHMENT_IN_USE: t('attachmentSettings.files.inUse'),
        }}
        onDeleted={() => {
          nextRef.current = deletion.next;
          setDeletion((current) => ({ ...current, open: false }));
          reload();
        }}
        onUncertain={reload}
        deletedFocusRef={afterDeleteRef}
      />
    </div>
  );
}
