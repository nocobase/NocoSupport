import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import type {
  ColumnSort,
  OnChangeFn,
  PaginationState,
  SortingState,
} from '@tanstack/react-table';
import { ContactIcon, PlusIcon } from 'lucide-react';
import { type ReactElement, useCallback, useMemo, useState } from 'react';
import { Link, Outlet, useLocation, useOutletContext } from 'react-router';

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

import { useContactColumns } from '../../contacts/use-contact-columns.js';
import { DeleteDialog, type DeleteTarget } from '../../delete-dialog.js';
import { LoadError } from '../../load-error.js';
import { TableSkeleton } from '../../skeletons.js';
import type {
  CompanyPageOutletContext,
  ContactSummary,
  ContactsOutletContext,
  ListBody,
} from '../../types.js';

const PAGE_SIZE = 20;
// Latest update first until a header sorts; the tab has no update-time column, so no header shows this order.
const DEFAULT_SORT: ColumnSort = { id: 'updatedAt', desc: true };

/**
 * Tab `contacts` of a company's page: its contacts, latest update first, 20 a page (design §3). The page number and
 * the sort stay in this tab's state rather than the URL, whose `page` and `sort` belong to the companies list
 * underneath.
 */
export default function CompanyContactsTab(): ReactElement {
  const { t } = useTranslation();
  const location = useLocation();
  const pageContext = useOutletContext<CompanyPageOutletContext>();
  const { company, reloadCompany, focusTitle } = pageContext;
  const createPermission = useCan({
    resource: { type: 'composite', id: 'support.contacts' },
    action: 'create',
  });
  const deletePermission = useCan({
    resource: { type: 'composite', id: 'support.contacts' },
    action: 'delete',
  });

  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: PAGE_SIZE,
  });
  const [sorting, setSorting] = useState<SortingState>([]);
  const onSortingChange: OnChangeFn<SortingState> = (next) => {
    setSorting((current) =>
      typeof next === 'function' ? next(current) : next,
    );
    setPagination({ pageIndex: 0, pageSize: PAGE_SIZE });
  };
  const sort = sorting[0] ?? DEFAULT_SORT;
  const query = new URLSearchParams({
    companyId: company.id,
    page: String(pagination.pageIndex + 1),
    pageSize: String(PAGE_SIZE),
    sort: sort.id,
    order: sort.desc ? 'desc' : 'asc',
  });
  const request = useListData<ListBody<ContactSummary>>(`contacts?${query}`, {
    keepPreviousData: true,
  });
  const { reload, loading, error } = request;
  const rows = request.data?.data;
  const total = request.data?.meta.total;

  // A page past the end after a delete moves back to the last one.
  const lastPage = Math.max(0, Math.ceil((total ?? 0) / PAGE_SIZE) - 1);
  if (
    !loading &&
    !error &&
    total !== undefined &&
    pagination.pageIndex > lastPage
  )
    setPagination({ pageIndex: lastPage, pageSize: PAGE_SIZE });

  // A new or deleted contact changes the tab's count, which the company's detail carries (design §3).
  const reloadAll = useCallback(() => {
    reload();
    reloadCompany();
  }, [reload, reloadCompany]);
  const outletContext = useMemo<
    CompanyPageOutletContext & ContactsOutletContext
  >(
    () => ({
      ...pageContext,
      reload: reloadAll,
      // A contact deleted from its drawer: the drawer closes over the tab, and focus goes to the company's name.
      afterDelete: () => {
        reloadAll();
        focusTitle();
      },
      fixedCompany: { id: company.id, name: company.name },
    }),
    [pageContext, reloadAll, focusTitle, company.id, company.name],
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
  const columns = useContactColumns({
    withCompany: false,
    withUpdatedAt: false,
    onDelete: deletePermission.can ? onDelete : undefined,
  });

  const createButton = (
    <Button
      nativeButton={false}
      render={<Link to={{ pathname: 'new', search: location.search }} />}
    >
      <PlusIcon data-icon='inline-start' />
      {t('contacts.create.action')}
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
            <ContactIcon />
          </EmptyMedia>
          <EmptyTitle>{t('contacts.companyEmpty.title')}</EmptyTitle>
          <EmptyDescription>
            {createPermission.can
              ? t('contacts.companyEmpty.description')
              : t('support.noCreatePermission')}
          </EmptyDescription>
        </EmptyHeader>
        {createPermission.can ? (
          <EmptyContent>{createButton}</EmptyContent>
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
        manualSorting
        sortingState={sorting}
        onSortingChange={onSortingChange}
        onPaginationChange={(next) =>
          setPagination((current) =>
            typeof next === 'function' ? next(current) : next,
          )
        }
        pageSizeOptions={[PAGE_SIZE]}
        showSelectedCount={false}
        loading={loading}
      />
    );
  }

  return (
    <>
      {/* The tab's own action, once it has rows (the empty state carries it before); the spinner beside it. */}
      {(loading && rows !== undefined) ||
      ((total ?? 0) > 0 && createPermission.can) ? (
        <div className='flex items-center justify-end gap-2'>
          {loading && rows !== undefined ? (
            <Spinner className='text-muted-foreground' />
          ) : null}
          {(total ?? 0) > 0 && createPermission.can ? createButton : null}
        </div>
      ) : null}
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
          reloadAll();
          focusTitle();
        }}
        onUncertain={reloadAll}
      />
      {/* The new-contact dialog and a contact's drawer open over this tab (I9). */}
      <Outlet context={outletContext} />
    </>
  );
}
