import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useLocale, useTranslation } from '@nocobase/i18n/client';
import type { ColumnDef, ColumnSort } from '@tanstack/react-table';
import {
  Building2Icon,
  ExternalLinkIcon,
  MoreHorizontalIcon,
  PlusIcon,
  SearchIcon,
  Trash2Icon,
} from 'lucide-react';
import { type ReactElement, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router';

import { DataTable } from '#components/data-table';
import { DataTableColumnHeader } from '#components/data-table/column-header';
import { ListToolbar } from '#components/list-toolbar';
import { useListToolbar } from '#hooks/use-list-toolbar';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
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
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#components/ui/select';
import { Spinner } from '#components/ui/spinner';
import { useListData } from '#hooks/use-list-data';
import { useListLocation } from '#hooks/use-list-location';
import {
  readTableUrlState,
  useTableUrlState,
} from '#hooks/use-table-url-state';
import { useUrlSearch } from '#hooks/use-url-search';

import { CompanyStatusBadge, CompanyTypeBadge } from '../badges.js';
import { DeleteDialog, type DeleteTarget } from '../delete-dialog.js';
import { LoadError } from '../load-error.js';
import { RemotePicker } from '../remote-picker.js';
import { TableSkeleton } from '../skeletons.js';
import { TruncatedLink, TruncatedText } from '../truncated.js';
import type {
  CompanySummary,
  ListBody,
  ListOutletContext,
  Named,
} from '../types.js';
import { useRegions } from '../use-regions.js';
import { COMPANY_STATUSES, COMPANY_TYPES, isOneOf } from '../values.js';
import { CompanyLogo } from './company-logo.js';

const PAGE_SIZES = [10, 20, 50] as const;
// Chinese free-text columns (name, short name, region, owner) do not sort: the database does not order them by pinyin.
// Codes sort by their stored value, so the server must accept each id here as `sort`.
const SORTABLE = ['type', 'industry', 'status', 'updatedAt'] as const;
const DEFAULT_SORT: ColumnSort = { id: 'updatedAt', desc: true };
const TABLE_OPTIONS = {
  defaultPageSize: 20,
  pageSizeOptions: PAGE_SIZES,
  sortColumns: SORTABLE,
  defaultSorting: [DEFAULT_SORT],
};
const SELECT_CONTENT =
  'w-auto max-w-[min(var(--container-sm),var(--available-width))] min-w-(--anchor-width) [&_[data-slot=select-item]>:first-child]:whitespace-normal';

/** Route `/companies`: the customer companies, paginated by the server. */
export default function CompaniesPage(): ReactElement {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const location = useLocation();
  const regions = useRegions();
  const searchRef = useRef<HTMLInputElement>(null);

  const createPermission = useCan({
    resource: { type: 'composite', id: 'support.companies' },
    action: 'create',
  });
  const editPermission = useCan({
    resource: { type: 'composite', id: 'support.companies' },
    action: 'edit',
  });
  const deletePermission = useCan({
    resource: { type: 'composite', id: 'support.companies' },
    action: 'delete',
  });
  const canCreate = createPermission.can;
  const canDelete = deletePermission.can;
  // The owner filter lists people through /supportAssignees, which needs create or edit.
  const canPickOwner = createPermission.can || editPermission.can;

  const { searchParams, search, text, inputProps, updateParams, clear } =
    useUrlSearch({ resetParams: ['page'] });
  const typeParam = searchParams.get('type');
  const type = isOneOf(COMPANY_TYPES, typeParam) ? typeParam : undefined;
  const statusParam = searchParams.get('status');
  const status = isOneOf(COMPANY_STATUSES, statusParam)
    ? statusParam
    : undefined;
  const ownerId = searchParams.get('ownerId') || undefined;
  const { paginationState, sortingState } = readTableUrlState(
    searchParams,
    TABLE_OPTIONS,
  );
  const sort = sortingState[0] ?? DEFAULT_SORT;

  function changeParam(name: string, value: string | null): void {
    updateParams((params) => {
      if (value && value !== 'all') params.set(name, value);
      else params.delete(name);
      params.delete('page');
    });
  }

  // The owner picked in this visit, for its name; after a reload the rows name it.
  const [pickedOwner, setPickedOwner] = useState<Named | null>(null);

  const hasFilters = text.trim() !== '' || Boolean(type || status || ownerId);
  // The filter toggle: in the header before the create button; the panel, with the search first, under it.
  const toolbar = useListToolbar({
    searchRef,
    activeCount: [search, type, status, ownerId].filter(Boolean).length,
  });
  function clearFilters(): void {
    clear((params) => {
      params.delete('type');
      params.delete('status');
      params.delete('ownerId');
    });
    setPickedOwner(null);
    searchRef.current?.focus();
  }

  const { active } = useListLocation();
  const remote = new URLSearchParams({
    ...(search ? { q: search } : {}),
    ...(type ? { type } : {}),
    ...(status ? { status } : {}),
    ...(ownerId ? { ownerId } : {}),
    page: String(paginationState.pageIndex + 1),
    pageSize: String(paginationState.pageSize),
    sort: sort.id,
    order: sort.desc ? 'desc' : 'asc',
  });
  const request = useListData<ListBody<CompanySummary>>(`companies?${remote}`, {
    active,
    keepPreviousData: true,
  });
  const tableState = useTableUrlState({
    ...TABLE_OPTIONS,
    active,
    revision: request.revision,
    rowCount:
      !request.loading && !request.error ? request.data?.meta.total : undefined,
  });
  const { reload } = request;
  // A covered list reads again only once it shows (useListLocation); until then it is not loading anything.
  const loading = request.loading && active;
  const error = tableState.error ?? request.error;
  const rows = request.data?.data;
  const total = request.data?.meta.total;
  const shownQuery = new URLSearchParams(request.path.split('?')[1]);
  const rowsFiltered = ['q', 'type', 'status', 'ownerId'].some((name) =>
    shownQuery.get(name),
  );

  const selectedOwner: Named | null = ownerId
    ? pickedOwner?.id === ownerId
      ? pickedOwner
      : (rows?.find((row) => row.ownerId === ownerId)?.owner ?? {
          id: ownerId,
          name: '',
        })
    : null;

  // After a delete from the company's page, its row goes once the list refreshes: then focus the search box (A6).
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

  const dateFormat = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        dateStyle: 'medium',
        timeStyle: 'short',
      }),
    [locale],
  );

  const typeItems = [
    { value: 'all', label: t('companies.filters.allTypes') },
    ...COMPANY_TYPES.map((value) => ({
      value,
      label: t(`companies.type.${value}`),
    })),
  ];
  const statusItems = [
    { value: 'all', label: t('companies.filters.allStatuses') },
    ...COMPANY_STATUSES.map((value) => ({
      value,
      label: t(`companies.status.${value}`),
    })),
  ];

  const columns = useMemo<ColumnDef<CompanySummary>[]>(
    () => [
      {
        accessorKey: 'name',
        enableHiding: false,
        enableSorting: false,
        header: t('companies.fields.name'),
        cell: ({ row }) => (
          // The logo, or a building icon without one, before its name.
          <span className='flex min-w-0 items-center gap-2'>
            <CompanyLogo company={row.original} size='sm' />
            <TruncatedLink
              value={row.original.name}
              to={{
                pathname: encodeURIComponent(row.original.id),
                search: location.search,
              }}
            />
          </span>
        ),
      },
      {
        accessorKey: 'shortName',
        enableSorting: false,
        header: t('companies.fields.shortName'),
        cell: ({ row }) => (
          <TruncatedText className='max-w-40' value={row.original.shortName} />
        ),
      },
      {
        accessorKey: 'type',
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            title={t('companies.fields.type')}
          />
        ),
        cell: ({ row }) => <CompanyTypeBadge type={row.original.type} />,
      },
      {
        accessorKey: 'industry',
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            title={t('companies.fields.industry')}
          />
        ),
        cell: ({ row }) => (
          <TruncatedText
            className='max-w-40'
            value={
              row.original.industry
                ? t(`companies.industry.${row.original.industry}`)
                : null
            }
          />
        ),
      },
      {
        id: 'region',
        enableSorting: false,
        header: t('companies.fields.region'),
        cell: ({ row }) => {
          const { country, state, city } = row.original;
          const parts = [
            country ? regions.nameOf(country) : null,
            city ?? state,
          ].filter(Boolean);
          return (
            <TruncatedText
              className='max-w-48'
              value={parts.length ? parts.join(' · ') : null}
            />
          );
        },
      },
      {
        id: 'owner',
        enableSorting: false,
        header: t('companies.fields.owner'),
        cell: ({ row }) => (
          <TruncatedText
            className='max-w-32'
            value={row.original.owner?.name}
          />
        ),
      },
      {
        accessorKey: 'status',
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            title={t('companies.fields.status')}
          />
        ),
        cell: ({ row }) => <CompanyStatusBadge status={row.original.status} />,
      },
      {
        accessorKey: 'updatedAt',
        enableHiding: false,
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            title={t('support.fields.updatedAt')}
          />
        ),
        cell: ({ row }) => (
          <span className='whitespace-nowrap text-muted-foreground'>
            {dateFormat.format(new Date(row.original.updatedAt))}
          </span>
        ),
      },
      // Opening is the name's link, so the menu has something to add only with Delete (design §2 "Controls and permissions").
      ...(canDelete
        ? [
            {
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
                    <DropdownMenuContent
                      align='end'
                      className='w-auto min-w-40'
                    >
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
                          <ExternalLinkIcon />
                          {t('support.actions.open')}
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
                                path: `companies/${encodeURIComponent(row.original.id)}`,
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
            } satisfies ColumnDef<CompanySummary>,
          ]
        : []),
    ],
    [canDelete, dateFormat, location.search, regions, t],
  );

  const createButton = (
    <Button
      render={<Link to={{ pathname: 'new', search: location.search }} />}
      nativeButton={false}
    >
      <PlusIcon data-icon='inline-start' />
      {t('companies.create.action')}
    </Button>
  );

  // Check in the order "failed → first load → empty → data or no results" (table.md §7).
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
  } else if (total === 0 && !rowsFiltered) {
    content = (
      <Empty className='min-h-48 border border-dashed'>
        <EmptyHeader>
          <EmptyMedia variant='icon'>
            <Building2Icon />
          </EmptyMedia>
          <EmptyTitle>{t('companies.empty.title')}</EmptyTitle>
          <EmptyDescription>
            {canCreate
              ? t('companies.empty.description')
              : t('support.noCreatePermission')}
          </EmptyDescription>
        </EmptyHeader>
        {/* While the list is empty the primary action is only here (guideline L7). */}
        {canCreate ? <EmptyContent>{createButton}</EmptyContent> : null}
      </Empty>
    );
  } else {
    content = (
      <DataTable
        columns={columns}
        data={rows}
        getRowId={(row) => row.id}
        manualPagination
        rowCount={total ?? 0}
        paginationState={tableState.paginationState}
        onPaginationChange={tableState.onPaginationChange}
        manualSorting
        sortingState={tableState.sortingState}
        onSortingChange={tableState.onSortingChange}
        pageSizeOptions={PAGE_SIZES}
        showSelectedCount={false}
        loading={loading}
        emptyMessage={
          rowsFiltered ? (
            <div className='flex flex-col items-center gap-2'>
              <span>{t('companies.empty.noResults')}</span>
              <Button variant='link' size='sm' onClick={clearFilters}>
                {t('support.filters.clear')}
              </Button>
            </div>
          ) : null
        }
      />
    );
  }

  return (
    <PageContainer>
      <PageHeader
        title={t('companies.title')}
        actions={
          <>
            {loading && rows !== undefined ? (
              <Spinner className='text-muted-foreground' />
            ) : null}
            {toolbar.toggle}
            {
              // Decided from loaded data: none while loading, none while the empty state carries it (L7).
              canCreate &&
              rows !== undefined &&
              !error &&
              ((total ?? 0) > 0 || rowsFiltered)
                ? createButton
                : null
            }
          </>
        }
      />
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
              placeholder={t('companies.search.placeholder')}
              aria-label={t('companies.search.label')}
            />
          </InputGroup>
        }
        filters={
          <>
            <Select
              items={typeItems}
              value={type ?? 'all'}
              onValueChange={(value: string | null) =>
                changeParam('type', value)
              }
            >
              <SelectTrigger
                className='w-full sm:w-40'
                aria-label={t('companies.filters.type')}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent className={SELECT_CONTENT}>
                <SelectGroup>
                  {typeItems.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
            <Select
              items={statusItems}
              value={status ?? 'all'}
              onValueChange={(value: string | null) =>
                changeParam('status', value)
              }
            >
              <SelectTrigger
                className='w-full sm:w-40'
                aria-label={t('companies.filters.status')}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent className={SELECT_CONTENT}>
                <SelectGroup>
                  {statusItems.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
            {canPickOwner ? (
              <div className='w-full sm:w-48'>
                <RemotePicker
                  path='supportAssignees'
                  value={selectedOwner}
                  onChange={(owner) => {
                    setPickedOwner(owner);
                    changeParam('ownerId', owner?.id ?? null);
                  }}
                  placeholder={t('companies.filters.allOwners')}
                  aria-label={t('companies.filters.owner')}
                />
              </div>
            ) : null}
            {hasFilters ? (
              <Button variant='ghost' onClick={clearFilters}>
                {t('support.filters.clear')}
              </Button>
            ) : null}
          </>
        }
      />
      {content}

      <DeleteDialog
        open={deletion.open}
        onOpenChange={(open) =>
          setDeletion((current) => ({ ...current, open }))
        }
        target={deletion.target}
        title={(name) => t('companies.delete.title', { name })}
        description={t('companies.delete.description')}
        success={(name) => t('companies.delete.success', { name })}
        refusals={{ COMPANY_IN_USE: t('companies.delete.inUse') }}
        onDeleted={() => {
          setDeletion((current) => ({ ...current, open: false }));
          reload();
        }}
        onUncertain={reload}
        deletedFocusRef={searchRef}
      />

      {/* The create dialog and the company's page render here and refresh the list through its context. */}
      <Outlet context={outletContext} />
    </PageContainer>
  );
}
