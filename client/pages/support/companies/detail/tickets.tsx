import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import type {
  OnChangeFn,
  PaginationState,
  SortingState,
} from '@tanstack/react-table';
import { TicketPlusIcon, TicketIcon } from 'lucide-react';
import { type ReactElement, useCallback, useMemo, useState } from 'react';
import {
  Link,
  Outlet,
  useLocation,
  useOutlet,
  useOutletContext,
} from 'react-router';

import { DataTable } from '#components/data-table';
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

import { LoadError } from '../../load-error.js';
import { TableSkeleton } from '../../skeletons.js';
import { type TicketColumn, useTicketColumns } from '../../tickets/columns.js';
import { TicketRowContent } from '../../tickets/detail/queue.js';
import { RefreshButton } from '../../tickets/refresh-button.js';
import { useFocusOnReturn } from '../../use-focus-on-return.js';
import type {
  TicketsOutletContext,
  TicketSummary,
} from '../../tickets/types.js';
import type { ListBody, RecordTabsContext } from '../../types.js';

const PAGE_SIZE = 20;
const DEFAULT_SORT = { id: 'updatedAt', desc: true };
const DEFAULT_SORTING: SortingState = [DEFAULT_SORT];
// Module constants, so the columns stay memoized and a re-render of the tab does not remount its cells.
const COLUMNS: readonly TicketColumn[] = [
  'number',
  'title',
  'status',
  'priority',
  'sla',
  'contact',
  'owner',
  'updatedAt',
];
// The title, contact and owner do not sort: the database does not order Chinese by pinyin, and the names live in
// other tables. Column ids are the server's `sort` values.
const SORTABLE_COLUMNS: readonly TicketColumn[] = [
  'number',
  'status',
  'priority',
  'sla',
  'updatedAt',
];

/**
 * Tab `tickets` of a company's page (design §3.6): its tickets, latest update first, 20 a page. Like the Contacts
 * tab, the page number and the sort stay in this tab's state rather than the URL, which belongs to the companies list.
 */
export default function CompanyTicketsTab(): ReactElement {
  const { t } = useTranslation();
  const location = useLocation();
  // A company's page, or a contact's: then the contact's tickets, and a new one is theirs.
  const { company, contact, reloadCompany, focusTitle } =
    useOutletContext<RecordTabsContext>();
  // Back from a ticket's page: focus its row again, or the company's name when the row is gone (A6; no search here).
  useFocusOnReturn(useOutlet() !== null, focusTitle);
  const createPermission = useCan({
    resource: { type: 'composite', id: 'support.tickets' },
    action: 'create',
  });

  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: PAGE_SIZE,
  });
  const [sorting, setSorting] = useState<SortingState>(DEFAULT_SORTING);
  // A new sort starts again from the first page; the header menu never clears it, but an empty sort falls back.
  const changeSorting: OnChangeFn<SortingState> = (next) => {
    setSorting((current) => {
      const value = typeof next === 'function' ? next(current) : next;
      return value.length > 0 ? value : DEFAULT_SORTING;
    });
    setPagination((current) => ({ ...current, pageIndex: 0 }));
  };
  const sort = sorting[0] ?? DEFAULT_SORT;
  const query = new URLSearchParams({
    ...(contact ? { contactId: contact.id } : { companyId: company.id }),
    page: String(pagination.pageIndex + 1),
    pageSize: String(PAGE_SIZE),
    sort: sort.id,
    order: sort.desc ? 'desc' : 'asc',
  });
  const request = useListData<ListBody<TicketSummary>>(`tickets?${query}`, {
    keepPreviousData: true,
  });
  const { reload, loading, error } = request;
  const rows = request.data?.data;
  const total = request.data?.meta.total;
  // A page past the end, after the last row of the last page left the result: back to the new last page. `DataTable`
  // treats an empty page of a non-empty result as still loading, and hides the pager with it.
  if (
    !request.loading &&
    !request.error &&
    rows?.length === 0 &&
    total &&
    pagination.pageIndex > 0
  )
    setPagination({
      ...pagination,
      pageIndex: Math.max(0, Math.ceil(total / PAGE_SIZE) - 1),
    });

  // A new ticket changes the tab's count, which the company's detail carries.
  const reloadAll = useCallback(() => {
    reload();
    reloadCompany();
  }, [reload, reloadCompany]);
  const outletContext = useMemo<TicketsOutletContext>(
    () => ({
      reload: reloadAll,
      fixedCompany: { id: company.id, name: company.name },
      ...(contact ? { fixedContact: contact } : {}),
    }),
    [reloadAll, company.id, company.name, contact],
  );

  const columns = useTicketColumns({
    columns: COLUMNS,
    sortable: SORTABLE_COLUMNS,
  });

  // Primary in the empty state, where it is the way forward; outline in the row above the list, a local action there.
  const createButton = (variant?: 'outline') => (
    <Button
      variant={variant}
      nativeButton={false}
      render={<Link to={{ pathname: 'new', search: location.search }} />}
    >
      <TicketPlusIcon data-icon='inline-start' />
      {t('tickets.create.action')}
    </Button>
  );
  let content: ReactElement;
  if (error) {
    content = <LoadError error={error} onRetry={reload} />;
  } else if (rows === undefined) {
    content = <TableSkeleton />;
  } else if (total === 0) {
    content = (
      <Empty className='min-h-48 border border-dashed'>
        <EmptyHeader>
          <EmptyMedia variant='icon'>
            <TicketIcon />
          </EmptyMedia>
          <EmptyTitle>{t('tickets.empty.companyTitle')}</EmptyTitle>
          <EmptyDescription>
            {createPermission.can
              ? t('tickets.empty.companyDescription')
              : t('support.noCreatePermission')}
          </EmptyDescription>
        </EmptyHeader>
        {createPermission.can ? (
          <EmptyContent>{createButton()}</EmptyContent>
        ) : null}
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
        paginationState={pagination}
        onPaginationChange={(next) =>
          setPagination((current) =>
            typeof next === 'function' ? next(current) : next,
          )
        }
        manualSorting
        sortingState={sorting}
        onSortingChange={changeSorting}
        pageSizeOptions={[PAGE_SIZE]}
        showSelectedCount={false}
        loading={loading}
        // On a phone each ticket is a card read as the tickets list's rows are, rather than a table squeezed to two
        // columns; it opens the ticket as the table's number and title do.
        renderCard={(row) => (
          <Link
            to={{
              pathname: encodeURIComponent(row.original.id),
              search: location.search,
            }}
            className='flex flex-col gap-1 rounded-lg border bg-card px-4 py-3 text-sm transition-colors outline-none hover:bg-hover focus-visible:bg-hover'
          >
            <TicketRowContent ticket={row.original} />
          </Link>
        )}
        // The phone's Sort menu, which has no column headers to read.
        getColumnLabel={(column) => t(`tickets.fields.${column.id}`)}
      />
    );
  }

  return (
    <>
      {/* The tab has no header of its own: its Refresh ends its toolbar (guideline R4). */}
      <div className='-mb-2 flex items-center justify-end gap-2'>
        {loading && rows !== undefined ? (
          <Spinner className='text-muted-foreground' />
        ) : null}
        {/* The tab's own action, once it has rows (the empty state carries it before); Refresh stays last. */}
        {(total ?? 0) > 0 && createPermission.can
          ? createButton('outline')
          : null}
        <RefreshButton loading={loading} onRefresh={reloadAll} />
      </div>
      {content}
      {/* The create dialog and the ticket page open over this tab (I9). */}
      <Outlet context={outletContext} />
    </>
  );
}
