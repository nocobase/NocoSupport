import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { ContactIcon, PlusIcon, SearchIcon } from 'lucide-react';
import {
  type ReactElement,
  useCallback,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Link, Outlet, useLocation, useOutletContext } from 'react-router';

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

import { DeleteDialog, type DeleteTarget } from '../../delete-dialog.js';
import { LoadError } from '../../load-error.js';
import { TableSkeleton } from '../../skeletons.js';
import type {
  CompanyPageOutletContext,
  ContactSummary,
  ContactsOutletContext,
  ListBody,
} from '../../types.js';
import { ContactDirectory } from './contact-directory.js';

// A company has a handful of contacts: the tab reads them in one request, up to the list's largest page, and links
// to the full list for a company with more.
const LIMIT = 100;

/**
 * Tab `contacts` of a company's page: its contacts as an address book (`ContactDirectory`), the primary contact first,
 * those who have left folded away. The full contacts list keeps the table, for searching across companies.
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

  const query = new URLSearchParams({
    companyId: company.id,
    page: '1',
    pageSize: String(LIMIT),
    // The primary contact is then among those read, however many there are.
    sort: 'primary',
    order: 'desc',
  });
  const request = useListData<ListBody<ContactSummary>>(`contacts?${query}`, {
    keepPreviousData: true,
  });
  const { reload, loading, error } = request;
  const rows = request.data?.data;
  const total = request.data?.meta.total;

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
      fixedCompany: {
        id: company.id,
        name: company.name,
        owner: company.owner,
      },
    }),
    [
      pageContext,
      reloadAll,
      focusTitle,
      company.id,
      company.name,
      company.owner,
    ],
  );

  // The address book is read whole, so the search filters it here, as it is typed.
  const [search, setSearch] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);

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

  // Primary in the empty state, where it is the way forward; quiet in the list's head, a local action there.
  const createButton = (variant?: 'ghost') => (
    <Button
      variant={variant}
      size={variant ? 'sm' : undefined}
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
          <EmptyContent>{createButton()}</EmptyContent>
        ) : null}
      </Empty>
    );
  } else {
    content = (
      <>
        <ContactDirectory
          contacts={rows}
          // The card's head: a search that reads as part of the list, and New contact beside it.
          header={
            <>
              <SearchIcon
                aria-hidden
                className='ml-1.5 size-4 shrink-0 text-muted-foreground'
              />
              <input
                ref={searchRef}
                type='search'
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape' && search) {
                    event.preventDefault();
                    setSearch('');
                  }
                }}
                placeholder={t('contacts.directory.searchPlaceholder')}
                aria-label={t('contacts.directory.search')}
                className='h-8 min-w-0 flex-1 bg-transparent text-base outline-none md:text-sm placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden'
              />
              {loading ? <Spinner className='text-muted-foreground' /> : null}
              {createPermission.can ? createButton('ghost') : null}
            </>
          }
          query={search}
          onClearQuery={() => {
            setSearch('');
            searchRef.current?.focus();
          }}
          onDelete={deletePermission.can ? onDelete : undefined}
        />
        {(total ?? 0) > rows.length ? (
          <Button
            variant='link'
            className='self-start px-0'
            nativeButton={false}
            render={
              <Link
                to={{
                  pathname: '/contacts',
                  search: `?${new URLSearchParams({ companyId: company.id })}`,
                }}
              />
            }
          >
            {t('contacts.directory.viewAll', { count: total })}
          </Button>
        ) : null}
      </>
    );
  }

  return (
    <>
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
