import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import {
  type ColumnSort,
  getCoreRowModel,
  useReactTable,
} from '@tanstack/react-table';
import {
  Building2Icon,
  EllipsisVerticalIcon,
  PlusIcon,
  ShieldCheckIcon,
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
import { Link, Outlet, useLocation } from 'react-router';

import { DataTablePagination } from '#components/data-table';
import { PageContainer } from '#components/page-container';
import {
  AppliedFiltersBar,
  type FilterDimension,
  FilterMenu,
} from '#components/filter-menu';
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
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '#components/ui/empty';
import { Spinner } from '#components/ui/spinner';
import { useListData } from '#hooks/use-list-data';
import { announceDataChange } from '#hooks/use-data-changes';
import { useListLocation } from '#hooks/use-list-location';
import {
  readTableUrlState,
  useTableUrlState,
} from '#hooks/use-table-url-state';
import { useUrlSearch } from '#hooks/use-url-search';
import { cn } from 'cn';

import { DeleteDialog, type DeleteTarget } from '../delete-dialog.js';
import { InitialAvatar } from '../initial-avatar.js';
import { CustomersHeader } from '../customers-header.js';
import { QuickCreateCompany } from './quick-create-opener.js';
import { LoadError } from '../load-error.js';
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
// The orders the column titles offer, each the server's `sort` value, most first and then, clicked again, least first:
// the open tickets column by attention, the owner column by name (pinyin), the last ticket update column by that time. The server still takes `openTickets`, `updatedAt` and the
// earlier column sorts; a URL naming one falls back to the default here.
const SORTS = ['attention', 'owner', 'lastTicketActivity'] as const;
const DEFAULT_SORT: ColumnSort = { id: 'attention', desc: true };
const TABLE_OPTIONS = {
  defaultPageSize: 20,
  pageSizeOptions: PAGE_SIZES,
  sortColumns: SORTS,
  defaultSorting: [DEFAULT_SORT],
};

/**
 * Route `/companies`: the customer companies, one card-like row each led by its open tickets, paginated and ordered by the
 * server; needing attention first by default.
 */
const SERVICE_STATES = ['active', 'expiring', 'expired', 'none'] as const;

export default function CompaniesPage(): ReactElement {
  const { t } = useTranslation();
  const location = useLocation();
  const filterRef = useRef<HTMLButtonElement>(null);

  const createPermission = useCan({
    resource: { type: 'resource', id: 'support.companies' },
    action: 'create',
  });
  const servicesView = useCan({
    resource: { type: 'resource', id: 'support.companyServices' },
    action: 'view',
  });
  const editPermission = useCan({
    resource: { type: 'resource', id: 'support.companies' },
    action: 'edit',
  });
  const deletePermission = useCan({
    resource: { type: 'resource', id: 'support.companies' },
    action: 'delete',
  });
  const canCreate = createPermission.can;
  const canDelete = deletePermission.can;
  // The owner filter lists people through /supportAssignees, which needs create or edit.
  const canPickOwner = createPermission.can || editPermission.can;
  // The people a company may belong to, for the owner filter.
  const assignees = useListData<{ data: Named[] }>('supportAssignees', {
    active: canPickOwner,
  });

  const { searchParams, search, inputProps, updateParams, clear } =
    useUrlSearch({
      resetParams: ['page'],
    });
  const typeParam = searchParams.get('type');
  const type = isOneOf(COMPANY_TYPES, typeParam) ? typeParam : undefined;
  const statusParam = searchParams.get('status');
  const status = isOneOf(COMPANY_STATUSES, statusParam)
    ? statusParam
    : undefined;
  const ownerId = searchParams.get('ownerId') || undefined;
  const serviceParam = searchParams.get('service');
  const service = isOneOf(SERVICE_STATES, serviceParam)
    ? serviceParam
    : undefined;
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

  function clearFilters(): void {
    clear((params) => {
      params.delete('type');
      params.delete('status');
      params.delete('ownerId');
      params.delete('service');
    });
    setPickedOwner(null);
    filterRef.current?.focus();
  }

  const { active } = useListLocation();
  const remote = new URLSearchParams({
    ...(search ? { q: search } : {}),
    ...(type ? { type } : {}),
    ...(status ? { status } : {}),
    ...(ownerId ? { ownerId } : {}),
    ...(service && servicesView.can ? { service } : {}),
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
  const { reload: readAgain } = request;
  // Whatever re-reads the list after a create or a delete also tells the Customers tabs, whose counts read again.
  const reload = useCallback(() => {
    readAgain();
    announceDataChange({ scopes: ['companies'] });
  }, [readAgain]);
  // A covered list reads again only once it shows (useListLocation); until then it is not loading anything.
  const loading = request.loading && active;
  const error = tableState.error ?? request.error;
  const rows = request.data?.data;
  const total = request.data?.meta.total;
  const shownQuery = new URLSearchParams(request.path.split('?')[1]);
  const rowsFiltered = ['q', 'type', 'status', 'ownerId', 'service'].some(
    (name) => shownQuery.get(name),
  );

  const selectedOwner: Named | null = ownerId
    ? pickedOwner?.id === ownerId
      ? pickedOwner
      : (rows?.find((row) => row.ownerId === ownerId)?.owner ?? {
          id: ownerId,
          name: '',
        })
    : null;

  // After a delete from the company's page, its row goes once the list refreshes: then focus the filter button (A6).
  const focusFilterAfterReloadRef = useRef(false);
  useEffect(() => {
    if (loading || !focusFilterAfterReloadRef.current) return;
    focusFilterAfterReloadRef.current = false;
    filterRef.current?.focus();
  }, [loading]);

  const outletContext = useMemo<ListOutletContext>(
    () => ({
      reload,
      afterDelete: () => {
        focusFilterAfterReloadRef.current = true;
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
          <EllipsisVerticalIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent align='end' className='w-auto min-w-40'>
          {/* The row itself opens the company: the menu holds Delete alone. */}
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

  // New company, the row above the column titles, as New task heads the tasks; an empty list carries the action in its
  // empty state instead (L7).
  const quickCreate = canCreate ? (
    <QuickCreateCompany onChanged={reload} />
  ) : null;

  // Check in the order "failed → first load → empty → data or no results" (table.md §7).
  let content: ReactElement;
  if (error) {
    content = (
      <LoadError
        error={error}
        onRetry={() => {
          reload();
          filterRef.current?.focus();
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
        <div className='flex flex-col gap-4'>
          {quickCreate}
          <div className='flex min-h-32 flex-col items-center justify-center gap-2 rounded-lg border border-dashed text-sm text-muted-foreground'>
            <span>{t('companies.empty.noResults')}</span>
            <Button variant='link' size='sm' onClick={clearFilters}>
              {t('support.filters.clear')}
            </Button>
          </div>
        </div>
      ) : (
        <div className='flex flex-col gap-4'>
          {/* The rows start right under the titles' rule. */}
          {/* The container the rows' columns are laid out by (`RULED_COLUMNS_ROW`). */}
          <div className='@container flex flex-col'>
            {/* New company above the titles, which stay with the rows they name. */}
            {quickCreate}
            <CompanyRowsHeader
              sort={sort.id}
              desc={sort.desc}
              // The same column again turns the order round; another starts from the most.
              onSort={(id) =>
                tableState.onSortingChange([
                  { id, desc: sort.id === id ? !sort.desc : true },
                ])
              }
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

  // The filters, a menu beside the page's name in the header (the keyword in its search box at the top).
  const filterDimensions: FilterDimension[] = [
    {
      key: 'type',
      label: t('companies.fields.type'),
      options: typeItems.filter((item) => item.value !== 'all'),
      value: type ?? null,
      onChange: (value) => changeParam('type', value),
    },
    {
      key: 'status',
      label: t('companies.fields.status'),
      options: statusItems.filter((item) => item.value !== 'all'),
      value: status ?? null,
      onChange: (value) => changeParam('status', value),
    },
    ...(canPickOwner
      ? [
          {
            key: 'ownerId',
            label: t('companies.fields.owner'),
            options: (assignees.data?.data ?? []).map((person) => ({
              value: person.id,
              label: person.name,
              // As the tickets' owner filter shows people: their avatar, in their colour everywhere.
              icon: (
                <InitialAvatar
                  id={person.id}
                  name={person.name}
                  size='sm'
                  className='data-[size=sm]:size-5'
                />
              ),
            })),
            value: ownerId ?? null,
            valueLabel: selectedOwner?.name || undefined,
            onChange: (value: string | null) => {
              setPickedOwner(null);
              changeParam('ownerId', value);
            },
          },
        ]
      : []),
    // Where each company's service stands, as its row shows it; only for who may see services.
    ...(servicesView.can
      ? [
          {
            key: 'service',
            label: t('companies.card.columns.service'),
            options: SERVICE_STATES.map((value) => ({
              value,
              label: t(`companies.filters.service.${value}`),
              // The shield the rows show by a company's service, in the warning colour when it is about to end.
              icon: (
                <ShieldCheckIcon
                  aria-hidden
                  className={cn(
                    'size-3.5 shrink-0',
                    value === 'expiring'
                      ? 'text-(--status-warning)'
                      : 'text-muted-foreground',
                  )}
                />
              ),
            })),
            value: service ?? null,
            onChange: (value: string | null) => changeParam('service', value),
          },
        ]
      : []),
  ];

  const filterKeyword = {
    applied: search,
    inputProps,
    onClear: () => clear(),
    placeholder: t('listToolbar.searchIn.companies'),
  };
  return (
    <PageContainer>
      {/* Customers, its companies tab, the filter toggle at the far end. */}
      <CustomersHeader
        current='companies'
        actions={
          <>
            {loading && rows !== undefined ? (
              <Spinner className='text-muted-foreground' />
            ) : null}
            {/* The filters; New company is the row at the list's head, as New task is. */}
            <FilterMenu
              triggerRef={filterRef}
              edge
              dimensions={filterDimensions}
              keyword={filterKeyword}
              onClear={clearFilters}
            />
          </>
        }
      />
      {/* The filters applied, at the top of the list. */}
      <AppliedFiltersBar
        dimensions={filterDimensions}
        keyword={filterKeyword}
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
        deletedFocusRef={filterRef}
      />

      {/* The create dialog and the company's page render here and refresh the list through its context. */}
      <Outlet context={outletContext} />
    </PageContainer>
  );
}
