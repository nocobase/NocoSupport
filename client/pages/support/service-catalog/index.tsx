import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useLocale, useTranslation } from '@nocobase/i18n/client';
import type { ColumnDef } from '@tanstack/react-table';
import {
  LayersIcon,
  MoreHorizontalIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  Trash2Icon,
} from 'lucide-react';
import { type ReactElement, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router';

import { DataTable } from '#components/data-table';
import { DataTableColumnHeader } from '#components/data-table/column-header';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { StatusBadge } from '#components/status-badge';
import { Button } from '#components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '#components/ui/dropdown-menu';
import {
  Empty,
  EmptyContent,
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

import { ServiceEnabledBadge } from '../badges.js';
import { DeleteDialog, type DeleteTarget } from '../delete-dialog.js';
import { LoadError } from '../load-error.js';
import { TableSkeleton } from '../skeletons.js';
import { TruncatedLink, TruncatedText } from '../truncated.js';
import type { ListOutletContext, Service } from '../types.js';
import { useServiceFormat } from './use-service-format.js';

const PAGE_SIZES = [10, 20, 50] as const;
// The catalog answers whole, in its own order (sort, then name), so the browser sorts and pages it; only the company
// count sorts (design §3).
const SORTABLE = ['companyCount'] as const;

/** Route `/settings/services`: the service catalog, opened with the settings item's `read`; changes need `update`. */
export default function ServiceCatalogPage(): ReactElement {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const location = useLocation();
  const format = useServiceFormat();
  const searchRef = useRef<HTMLInputElement>(null);
  // Keep in sync with the item the server registers and its write endpoints check.
  const update = useCan({
    resource: { type: 'settings', id: 'support.services' },
    action: 'update',
  });
  const canUpdate = update.can;

  const { search, text, inputProps, clear } = useUrlSearch({
    resetParams: ['page'],
  });
  const hasFilters = text.trim() !== '';
  function clearFilters(): void {
    clear();
    searchRef.current?.focus();
  }

  const { active } = useListLocation();
  const remote = new URLSearchParams(search ? { q: search } : {});
  const request = useListData<{ data: Service[] }>(
    `services${search ? `?${remote}` : ''}`,
    { active, keepPreviousData: true },
  );
  const rows = request.data?.data;
  const tableState = useTableUrlState({
    active,
    revision: request.revision,
    defaultPageSize: 20,
    pageSizeOptions: PAGE_SIZES,
    sortColumns: SORTABLE,
    rowCount: !request.loading && !request.error ? rows?.length : undefined,
  });
  const { reload } = request;
  const loading = request.loading && active;
  const error = tableState.error ?? request.error;
  const rowsFiltered = request.path.includes('?');

  const focusSearchAfterReloadRef = useRef(false);
  useEffect(() => {
    if (loading || !focusSearchAfterReloadRef.current) return;
    focusSearchAfterReloadRef.current = false;
    searchRef.current?.focus();
  }, [loading]);
  const outletContext = useMemo<ListOutletContext>(
    () => ({
      reload,
      afterDelete: () => {
        focusSearchAfterReloadRef.current = true;
        reload();
      },
    }),
    [reload],
  );

  const [deletion, setDeletion] = useState<{
    readonly open: boolean;
    readonly target: DeleteTarget | null;
  }>({ open: false, target: null });

  const countFormat = useMemo(() => new Intl.NumberFormat(locale), [locale]);
  const columns = useMemo<ColumnDef<Service>[]>(() => {
    const list: ColumnDef<Service>[] = [
      {
        accessorKey: 'name',
        enableHiding: false,
        enableSorting: false,
        header: t('services.columns.name'),
        cell: ({ row }) => (
          <span className='flex min-w-0 items-center gap-2'>
            <TruncatedLink
              className='max-w-56'
              value={row.original.name}
              to={{
                pathname: encodeURIComponent(row.original.id),
                search: location.search,
              }}
            />
            {row.original.isDefault ? (
              <StatusBadge tone='info' size='sm'>
                {t('services.default')}
              </StatusBadge>
            ) : null}
          </span>
        ),
      },
      {
        id: 'hours',
        enableSorting: false,
        header: t('services.columns.hours'),
        cell: ({ row }) => (
          <TruncatedText
            className='max-w-64'
            value={format.hours(row.original)}
          />
        ),
      },
      {
        id: 'normalFirstResponse',
        enableSorting: false,
        header: t('services.columns.normalFirstResponse'),
        cell: ({ row }) => (
          <span className='whitespace-nowrap'>
            {format.duration(row.original.targets.normal.firstResponse)}
          </span>
        ),
      },
      {
        id: 'normalResolution',
        enableSorting: false,
        header: t('services.columns.normalResolution'),
        cell: ({ row }) => (
          <span className='whitespace-nowrap'>
            {format.duration(row.original.targets.normal.resolution)}
          </span>
        ),
      },
      {
        accessorKey: 'companyCount',
        enableHiding: false,
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            title={t('services.columns.companyCount')}
            className='justify-end text-right'
          />
        ),
        cell: ({ row }) => (
          <div className='text-right tabular-nums'>
            {countFormat.format(row.original.companyCount)}
          </div>
        ),
      },
      {
        accessorKey: 'enabled',
        enableSorting: false,
        header: t('services.columns.status'),
        cell: ({ row }) => (
          <ServiceEnabledBadge enabled={row.original.enabled} />
        ),
      },
    ];
    if (canUpdate)
      list.push({
        id: 'actions',
        enableHiding: false,
        enableSorting: false,
        header: () => (
          <span className='sr-only'>{t('support.actions.label')}</span>
        ),
        cell: ({ row }) => (
          <div className='flex justify-end'>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant='ghost'
                    size='icon-sm'
                    aria-label={t('support.actions.more', {
                      name: row.original.name,
                    })}
                  />
                }
              >
                <MoreHorizontalIcon />
              </DropdownMenuTrigger>
              <DropdownMenuContent align='end' className='w-auto min-w-40'>
                <DropdownMenuGroup>
                  <DropdownMenuItem
                    render={
                      <Link
                        to={{
                          pathname: encodeURIComponent(row.original.id),
                          search: location.search,
                        }}
                      />
                    }
                  >
                    <PencilIcon />
                    {t('support.actions.edit')}
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuItem
                    variant='destructive'
                    onClick={() =>
                      setDeletion({
                        open: true,
                        target: {
                          name: row.original.name,
                          path: `services/${encodeURIComponent(row.original.id)}`,
                        },
                      })
                    }
                  >
                    <Trash2Icon />
                    {t('support.actions.delete')}
                  </DropdownMenuItem>
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ),
      });
    return list;
  }, [canUpdate, countFormat, format, location.search, t]);

  const createButton = (
    <Button
      render={<Link to={{ pathname: 'new', search: location.search }} />}
      nativeButton={false}
    >
      <PlusIcon data-icon='inline-start' />
      {t('services.new')}
    </Button>
  );

  let content: ReactElement;
  if (error) {
    content = (
      <LoadError
        error={error}
        onRetry={() => {
          reload();
          searchRef.current?.focus();
        }}
      />
    );
  } else if (rows === undefined) {
    content = <TableSkeleton />;
  } else if (rows.length === 0 && !rowsFiltered) {
    content = (
      <Empty className='min-h-48 border border-dashed'>
        <EmptyHeader>
          <EmptyMedia variant='icon'>
            <LayersIcon />
          </EmptyMedia>
          <EmptyTitle>{t('services.empty.title')}</EmptyTitle>
          <EmptyDescription>
            {canUpdate
              ? t('services.empty.description')
              : t('support.noCreatePermission')}
          </EmptyDescription>
        </EmptyHeader>
        {canUpdate ? <EmptyContent>{createButton}</EmptyContent> : null}
      </Empty>
    );
  } else {
    content = (
      <DataTable
        {...tableState}
        columns={columns}
        data={rows}
        getRowId={(row) => row.id}
        showSelectedCount={false}
        loading={loading}
        emptyMessage={
          <div className='flex flex-col items-center gap-2'>
            <span>{t('services.empty.noResults')}</span>
            <Button variant='link' size='sm' onClick={clearFilters}>
              {t('support.filters.clear')}
            </Button>
          </div>
        }
      />
    );
  }

  return (
    <PageContainer>
      <PageHeader
        title={t('services.title')}
        description={
          <>
            {t('services.description')}
            {/* One muted line under the description for who may only look (design §2, L1). */}
            {!update.isPending && !canUpdate ? (
              <span className='block'>{t('services.readOnly')}</span>
            ) : null}
          </>
        }
        actions={
          canUpdate &&
          rows !== undefined &&
          !error &&
          (rows.length > 0 || rowsFiltered)
            ? createButton
            : null
        }
      />
      <div className='flex flex-wrap items-center gap-2'>
        <InputGroup className='w-full sm:max-w-xs'>
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <InputGroupInput
            ref={searchRef}
            {...inputProps}
            placeholder={t('services.search.placeholder')}
            aria-label={t('services.search.label')}
          />
        </InputGroup>
        {hasFilters ? (
          <Button variant='ghost' onClick={clearFilters}>
            {t('support.filters.clear')}
          </Button>
        ) : null}
        {loading && rows !== undefined ? (
          <Spinner className='text-muted-foreground' />
        ) : null}
      </div>
      {content}

      <DeleteDialog
        open={deletion.open}
        onOpenChange={(open) =>
          setDeletion((current) => ({ ...current, open }))
        }
        target={deletion.target}
        title={(name) => t('services.delete.title', { name })}
        description={t('services.delete.description')}
        success={(name) => t('services.delete.success', { name })}
        refusals={{
          SERVICE_IN_USE: t('services.delete.inUse'),
          DEFAULT_SERVICE_REQUIRED: t('services.delete.defaultRequired'),
        }}
        onDeleted={() => {
          setDeletion((current) => ({ ...current, open: false }));
          reload();
        }}
        onUncertain={reload}
        deletedFocusRef={searchRef}
      />

      {/* The service's form page covers the list here. */}
      <Outlet context={outletContext} />
    </PageContainer>
  );
}
