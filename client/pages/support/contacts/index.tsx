import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import {
  type ColumnSort,
  getCoreRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { ContactIcon, PlusIcon } from 'lucide-react';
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
import { CustomersHeader } from '../customers-header.js';
import { QuickCreateContact } from './quick-create-opener.js';
import { LoadError } from '../load-error.js';
import { companyMark } from '../option-marks.js';
import { ROW_STACK } from '../list-row-styles.js';
import type {
  CompanySummary,
  ContactSummary,
  ContactsOutletContext,
  ListBody,
  Named,
} from '../types.js';
import {
  ContactListRow,
  ContactRowsSkeleton,
  ContactRowTitles,
} from './list-row.js';

const PAGE_SIZES = [10, 20, 50] as const;
// Chinese free-text columns (name, company, job title, phone, email) do not sort: the database does not order them by
// pinyin. The ids here are the server's `sort` values.
const SORTABLE = ['primary', 'employed', 'updatedAt'] as const;
const DEFAULT_SORT: ColumnSort = { id: 'updatedAt', desc: true };
const TABLE_OPTIONS = {
  defaultPageSize: 20,
  pageSizeOptions: PAGE_SIZES,
  sortColumns: SORTABLE,
  defaultSorting: [DEFAULT_SORT],
};
// The values of the yes-or-no filters (employed, portal access), as the URL and the server take them.
const EMPLOYED = ['true', 'false'] as const;

/**
 * Route `/contacts`: every contact of the companies the viewer may see, as an address book like a company's Contacts
 * tab, paginated, searched and filtered by the server (design §3).
 */
export default function ContactsPage(): ReactElement {
  const { t } = useTranslation();
  const location = useLocation();
  const filterRef = useRef<HTMLButtonElement>(null);

  const createPermission = useCan({
    resource: { type: 'resource', id: 'support.contacts' },
    action: 'create',
  });
  const deletePermission = useCan({
    resource: { type: 'resource', id: 'support.contacts' },
    action: 'delete',
  });
  const canCreate = createPermission.can;

  const { searchParams, search, inputProps, updateParams, clear } =
    useUrlSearch({
      resetParams: ['page'],
    });
  const companyId = searchParams.get('companyId') || undefined;
  const employedParam = searchParams.get('employed');
  const employed = EMPLOYED.find((value) => value === employedParam);
  const portalParam = searchParams.get('portalAccess');
  const portalAccess = EMPLOYED.find((value) => value === portalParam);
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

  // The companies the filter offers: /companyOptions needs create permission, so without it there is no company filter
  // (design §3). It answers the first twenty; one picked beyond them is still named, from the rows.
  // The menu's search box narrows them on the server, a moment after typing stops.
  const [companyQuery, setCompanyQuery] = useState('');
  const [companySearch, setCompanySearch] = useState('');
  useEffect(() => {
    const timer = window.setTimeout(
      () => setCompanySearch(companyQuery.trim()),
      250,
    );
    return () => window.clearTimeout(timer);
  }, [companyQuery]);
  const companyOptions = useListData<{
    data: (Named & Pick<CompanySummary, 'logo'>)[];
  }>(
    companySearch
      ? `companyOptions?${new URLSearchParams({ q: companySearch })}`
      : 'companyOptions',
    { active: canCreate, keepPreviousData: true },
  );
  function clearFilters(): void {
    clear((params) => {
      params.delete('companyId');
      params.delete('employed');
      params.delete('portalAccess');
    });
    filterRef.current?.focus();
  }

  const { active } = useListLocation();
  const remote = new URLSearchParams({
    ...(search ? { q: search } : {}),
    ...(companyId ? { companyId } : {}),
    ...(employed ? { employed } : {}),
    ...(portalAccess ? { portalAccess } : {}),
    page: String(paginationState.pageIndex + 1),
    pageSize: String(paginationState.pageSize),
    sort: sort.id,
    order: sort.desc ? 'desc' : 'asc',
  });
  const request = useListData<ListBody<ContactSummary>>(`contacts?${remote}`, {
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
  const { reload: readAgain } = request;
  // Whatever re-reads the list after a create or a delete also tells the Customers tabs, whose counts read again.
  const reload = useCallback(() => {
    readAgain();
    announceDataChange({ scopes: ['contacts'] });
  }, [readAgain]);
  // A covered list reads again only once it shows (useListLocation); until then it is not loading anything.
  const loading = request.loading && active;
  const error = tableState.error ?? request.error;
  const rows = request.data?.data;
  const total = request.data?.meta.total;
  const shownQuery = new URLSearchParams(request.path.split('?')[1]);
  const rowsFiltered = ['q', 'companyId', 'employed', 'portalAccess'].some(
    (name) => shownQuery.get(name),
  );

  const selectedCompanyName = companyId
    ? rows?.find((row) => row.companyId === companyId)?.company?.name
    : undefined;

  const focusFilterAfterReloadRef = useRef(false);
  useEffect(() => {
    if (loading || !focusFilterAfterReloadRef.current) return;
    focusFilterAfterReloadRef.current = false;
    filterRef.current?.focus();
  }, [loading]);

  const outletContext = useMemo<ContactsOutletContext>(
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
  const onDelete = useCallback(
    (contact: ContactSummary) =>
      setDeletion({
        open: true,
        target: {
          name: contact.name,
          path: `contacts/${encodeURIComponent(contact.id)}`,
        },
      }),
    [],
  );
  // Who may view companies opens a contact's company from its row, in a drawer over the list.
  const companiesView = useCan({
    resource: { type: 'resource', id: 'support.companies' },
    action: 'view',
  }).can;
  // No table on screen: the instance only drives the pagination below the address book, so it reads and writes the
  // URL's page as every list does.
  // eslint-disable-next-line react-hooks/incompatible-library
  const pager = useReactTable<ContactSummary>({
    data: rows ?? [],
    columns: [],
    getCoreRowModel: getCoreRowModel(),
    manualPagination: true,
    autoResetPageIndex: false,
    rowCount: total ?? 0,
    state: { pagination: tableState.paginationState },
    onPaginationChange: tableState.onPaginationChange,
  });

  // The filters, a menu in the header, as on the company list (the keyword in its search box at the top).
  const filterDimensions: FilterDimension[] = [
    ...(canCreate
      ? [
          {
            key: 'companyId',
            label: t('contacts.fields.company'),
            options: (companyOptions.data?.data ?? []).map((company) => ({
              value: company.id,
              label: company.name,
              icon: companyMark(company),
            })),
            value: companyId ?? null,
            valueLabel: selectedCompanyName || undefined,
            onChange: (value: string | null) => changeParam('companyId', value),
            search: {
              value: companyQuery,
              onChange: setCompanyQuery,
              placeholder: t('contacts.filters.searchCompany'),
            },
          },
        ]
      : []),
    {
      key: 'employed',
      label: t('contacts.fields.employed'),
      options: [
        { value: 'true', label: t('contacts.filters.employedOnly') },
        { value: 'false', label: t('contacts.filters.leftOnly') },
      ],
      value: employed ?? null,
      onChange: (value) => changeParam('employed', value),
    },
    {
      key: 'portalAccess',
      label: t('contacts.fields.portalAccess'),
      options: [
        { value: 'true', label: t('contacts.filters.portalOn') },
        { value: 'false', label: t('contacts.filters.portalOff') },
      ],
      value: portalAccess ?? null,
      onChange: (value) => changeParam('portalAccess', value),
    },
  ];

  const createButton = (
    <Button
      render={<Link to={{ pathname: 'new', search: location.search }} />}
      nativeButton={false}
    >
      <PlusIcon data-icon='inline-start' />
      {t('contacts.create.action')}
    </Button>
  );
  // New contact, the row above the column titles, as New task heads the tasks; an empty list carries the action in its
  // empty state instead (L7).
  const quickCreate = canCreate ? (
    <QuickCreateContact onChanged={reload} />
  ) : null;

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
    content = <ContactRowsSkeleton />;
  } else if (total === 0 && !rowsFiltered) {
    content = (
      <Empty className='min-h-48 border border-dashed'>
        <EmptyHeader>
          <EmptyMedia variant='icon'>
            <ContactIcon />
          </EmptyMedia>
          <EmptyTitle>{t('contacts.empty.title')}</EmptyTitle>
          <EmptyDescription>
            {canCreate
              ? t('contacts.empty.description')
              : t('support.noCreatePermission')}
          </EmptyDescription>
        </EmptyHeader>
        {canCreate ? <EmptyContent>{createButton}</EmptyContent> : null}
      </Empty>
    );
  } else {
    content =
      rows.length === 0 ? (
        <div className='flex flex-col gap-4'>
          {quickCreate}
          <div className='flex min-h-32 flex-col items-center justify-center gap-2 rounded-lg border border-dashed text-sm text-muted-foreground'>
            <span>{t('contacts.empty.noResults')}</span>
            <Button variant='link' size='sm' onClick={clearFilters}>
              {t('support.filters.clear')}
            </Button>
          </div>
        </div>
      ) : (
        <div className='flex flex-col gap-4'>
          {/* Ruled rows under a title row, as on the company list; the rows start right under the titles' rule. */}
          {/* The container the rows' columns are laid out by (`RULED_COLUMNS_ROW`). */}
          <div className='@container flex flex-col'>
            {/* New contact above the titles, which stay with the rows they name. */}
            {quickCreate}
            <ContactRowTitles
              sort={sort.id}
              desc={sort.desc}
              // The same title again turns the order round.
              onSort={() =>
                tableState.onSortingChange([
                  {
                    id: 'updatedAt',
                    desc: sort.id === 'updatedAt' ? !sort.desc : true,
                  },
                ])
              }
              withActions={deletePermission.can}
            />
            <ul
              aria-label={t('contacts.title')}
              className={cn(
                ROW_STACK,
                'transition-opacity',
                loading && 'opacity-60',
              )}
            >
              {rows.map((contact) => (
                <ContactListRow
                  key={contact.id}
                  contact={contact}
                  companyLink={companiesView}
                  onDelete={deletePermission.can ? onDelete : undefined}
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

  const filterKeyword = {
    applied: search,
    inputProps,
    onClear: () => clear(),
    placeholder: t('listToolbar.searchIn.contacts'),
  };
  return (
    <PageContainer>
      {/* Customers, its contacts tab. */}
      <CustomersHeader
        current='contacts'
        actions={
          <>
            {loading && rows !== undefined ? (
              <Spinner className='text-muted-foreground' />
            ) : null}
            {/* The filters; New contact is the row at the list's head, as New task is. */}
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
        title={(name) => t('contacts.delete.title', { name })}
        description={t('contacts.delete.description')}
        success={(name) => t('contacts.delete.success', { name })}
        onDeleted={() => {
          setDeletion((current) => ({ ...current, open: false }));
          reload();
        }}
        onUncertain={reload}
        deletedFocusRef={filterRef}
      />

      {/* The create dialog and a contact's drawer render here, over the filtered list. */}
      <Outlet context={outletContext} />
    </PageContainer>
  );
}
