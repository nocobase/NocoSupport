import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import {
  type ColumnSort,
  getCoreRowModel,
  useReactTable,
} from '@tanstack/react-table';
import {
  ArrowDownWideNarrowIcon,
  Building2Icon,
  ExternalLinkIcon,
  MoreHorizontalIcon,
  PlusIcon,
  SearchIcon,
  Trash2Icon,
} from 'lucide-react';
import { type ReactElement, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router';

import { DataTablePagination } from '#components/data-table';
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
import { cn } from 'cn';

import { DeleteDialog, type DeleteTarget } from '../delete-dialog.js';
import { LoadError } from '../load-error.js';
import { RemotePicker } from '../remote-picker.js';
import type {
  CompanyListItem,
  ListBody,
  ListOutletContext,
  Named,
} from '../types.js';
import { COMPANY_STATUSES, COMPANY_TYPES, isOneOf } from '../values.js';
import {
  CompanyListCard,
  CompanyRowsHeader,
  CompanyRowsSkeleton,
  ROW_STACK,
} from './list-card.js';

const PAGE_SIZES = [10, 20, 50] as const;
// The orders the sort select offers, each the server's `sort` value, always most first. The server still takes the
// earlier column sorts (`type`, `industry`, `status`); a URL naming one falls back to the default here.
const SORTS = ['attention', 'openTickets', 'updatedAt'] as const;
const DEFAULT_SORT: ColumnSort = { id: 'attention', desc: true };
const TABLE_OPTIONS = {
  defaultPageSize: 20,
  pageSizeOptions: PAGE_SIZES,
  sortColumns: SORTS,
  defaultSorting: [DEFAULT_SORT],
};
const SELECT_CONTENT =
  'w-auto max-w-[min(var(--container-sm),var(--available-width))] min-w-(--anchor-width) [&_[data-slot=select-item]>:first-child]:whitespace-normal';

/**
 * Route `/companies`: the customer companies, one card-like row each led by its open tickets, paginated and ordered by the
 * server; needing attention first by default.
 */
export default function CompaniesPage(): ReactElement {
  const { t } = useTranslation();
  const location = useLocation();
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
  const request = useListData<ListBody<CompanyListItem>>(
    `companies?${remote}`,
    {
      active,
      keepPreviousData: true,
    },
  );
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

  const sortItems = SORTS.map((value) => ({
    value,
    label: t(`companies.sort.${value}`),
  }));

  // No table on screen: the instance only drives the pagination below the rows, reading and writing the URL's page
  // as every list does.
  // eslint-disable-next-line react-hooks/incompatible-library
  const pager = useReactTable<CompanyListItem>({
    data: rows ?? [],
    columns: [],
    getCoreRowModel: getCoreRowModel(),
    manualPagination: true,
    autoResetPageIndex: false,
    rowCount: total ?? 0,
    state: { pagination: tableState.paginationState },
    onPaginationChange: tableState.onPaginationChange,
  });

  // The company opens over the list, keeping its search and page.
  const companyLink = (company: CompanyListItem) => ({
    pathname: encodeURIComponent(company.id),
    search: location.search,
  });

  // Opening is the card itself, so the menu has something to add only with Delete (design §2 "Controls and permissions").
  function actionsOf(company: CompanyListItem): ReactElement | undefined {
    if (!canDelete) return undefined;
    return (
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant='ghost'
              size='icon-sm'
              aria-label={t('support.actions.more', { name: company.name })}
            />
          }
        >
          <MoreHorizontalIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent align='end' className='w-auto min-w-40'>
          <DropdownMenuGroup>
            <DropdownMenuItem render={<Link to={companyLink(company)} />}>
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
                    name: company.name,
                    path: `companies/${encodeURIComponent(company.id)}`,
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
    );
  }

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
    content = <CompanyRowsSkeleton />;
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
    content =
      rows.length === 0 ? (
        <div className='flex min-h-32 flex-col items-center justify-center gap-2 rounded-lg border border-dashed text-sm text-muted-foreground'>
          <span>{t('companies.empty.noResults')}</span>
          <Button variant='link' size='sm' onClick={clearFilters}>
            {t('support.filters.clear')}
          </Button>
        </div>
      ) : (
        <div className='flex flex-col gap-4'>
          <div className='flex flex-col gap-2'>
            <CompanyRowsHeader
              withActions={rows.some((company) => actionsOf(company))}
              withTickets={rows.some((company) => company.ticketStats)}
            />
            <ul
              aria-label={t('companies.title')}
              className={cn(
                ROW_STACK,
                'transition-opacity',
                loading && 'opacity-60',
              )}
            >
              {rows.map((company) => (
                <CompanyListCard
                  key={company.id}
                  company={company}
                  to={companyLink(company)}
                  actions={actionsOf(company)}
                />
              ))}
            </ul>
          </div>
          <DataTablePagination
            table={pager}
            pageSizeOptions={PAGE_SIZES}
            showSelectedCount={false}
            disabled={loading}
          />
        </div>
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
            {/* The order, at the top right with the page's other controls. */}
            <Select
              items={sortItems}
              value={sort.id}
              onValueChange={(value: string | null) => {
                if (value)
                  tableState.onSortingChange([{ id: value, desc: true }]);
              }}
            >
              <SelectTrigger
                className='w-auto bg-card'
                aria-label={t('companies.sort.label')}
              >
                <ArrowDownWideNarrowIcon className='text-muted-foreground' />
                <SelectValue />
              </SelectTrigger>
              <SelectContent className={SELECT_CONTENT}>
                <SelectGroup>
                  {sortItems.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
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
