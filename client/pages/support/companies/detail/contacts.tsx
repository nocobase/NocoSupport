import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { ContactIcon } from 'lucide-react';
import { type ReactElement, useCallback, useMemo, useState } from 'react';
import { Link, Outlet, useOutletContext } from 'react-router';

import { Button } from '#components/ui/button';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '#components/ui/empty';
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
import { QuickCreateContact } from '../../contacts/quick-create-opener.js';

// A company has a handful of contacts: the tab reads them in one request, up to the list's largest page, and links
// to the full list for a company with more.
const LIMIT = 100;

/**
 * Tab `contacts` of a company's page: its contacts as an address book (`ContactDirectory`), the primary contact first,
 * those who have left folded away. The full contacts list keeps the table, for searching across companies.
 */
export default function CompanyContactsTab(): ReactElement {
  const { t } = useTranslation();
  const pageContext = useOutletContext<CompanyPageOutletContext>();
  const { company, reloadCompany, focusTitle } = pageContext;
  const createPermission = useCan({
    resource: { type: 'resource', id: 'support.contacts' },
    action: 'create',
  });
  const deletePermission = useCan({
    resource: { type: 'resource', id: 'support.contacts' },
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
  const { reload, error } = request;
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

  let content: ReactElement;
  if (error) {
    content = <LoadError error={error} onRetry={reload} />;
  } else if (rows === undefined) {
    content = <TableSkeleton />;
  } else if (total === 0) {
    content = (
      <>
        {/* Even with none yet, a new contact is made in place, not in a dialog. */}
        {createPermission.can ? (
          <div className='[&>[data-slot=quick-create]]:border-t-0 max-md:[&>[data-slot=quick-create]]:-mt-4'>
            <QuickCreateContact
              onChanged={reloadAll}
              company={{ id: company.id, name: company.name }}
            />
          </div>
        ) : null}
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
        </Empty>
      </>
    );
  } else {
    content = (
      <>
        {/* New contact in place, as on the Contacts page, the company already chosen; under the tabs' own rule it
            draws none above it. */}
        {createPermission.can ? (
          <div className='[&>[data-slot=quick-create]]:border-t-0 max-md:[&>[data-slot=quick-create]]:-mt-4'>
            <QuickCreateContact
              onChanged={reloadAll}
              company={{ id: company.id, name: company.name }}
            />
          </div>
        ) : null}
        <ContactDirectory
          contacts={rows}
          ruledAbove={createPermission.can}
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
