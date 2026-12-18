import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useMemo } from 'react';
import { useParams } from 'react-router';
import { InitialAvatar } from '../initial-avatar.js';
import { RecordDetailShell } from '../record-detail-shell.js';
import { useRecordDetail } from '../use-record-detail.js';
import type { Contact, ContactDetail, RecordTabsContext } from '../types.js';
import { useListTotal } from '../use-list-total.js';
import { ContactCard } from './contact-card.js';

type TabPath = 'tickets';

/** Route `/contacts/:contactId`: the contact's page, covering the contacts list, as a company's page covers its list. */
export default function ContactPage(): ReactElement {
  const { contactId = '' } = useParams();
  // Keyed by id: going back or forward to another contact starts the page over.
  return (
    <ContactPageContent
      key={contactId}
      contactId={contactId}
      presentation='page'
    />
  );
}

/**
 * The same contact page in a drawer, over a company's Contacts tab: a record's drawer shows exactly what its page
 * shows, so it has the page's tabs, their overlays (`contactTabRoutes` in client/routes.ts) and the contact card, with
 * the name and its line as the drawer's title and Delete in its footer.
 */
export function ContactDrawerPage(): ReactElement {
  const { contactId = '' } = useParams();
  return (
    <ContactPageContent
      key={contactId}
      contactId={contactId}
      presentation='drawer'
    />
  );
}

function ContactPageContent({
  contactId,
  presentation,
}: {
  readonly contactId: string;
  readonly presentation: 'page' | 'drawer';
}): ReactElement {
  const { t } = useTranslation();
  // Each tab shows only to who may view its records.
  const ticketsView = useCan({
    resource: { type: 'composite', id: 'support.tickets' },
    action: 'view',
  });
  const companiesView = useCan({
    resource: { type: 'composite', id: 'support.companies' },
    action: 'view',
  });
  const deletePermission = useCan({
    resource: { type: 'composite', id: 'support.contacts' },
    action: 'delete',
  });
  const tabsPending = ticketsView.isPending;

  const path = `contacts/${encodeURIComponent(contactId)}`;
  const {
    record: contact,
    shell,
    onSaved,
    onNotFound,
    focusTitle,
    reload: reloadContact,
    reloadCount,
    currentTab,
  } = useRecordDetail<Contact, ContactDetail>(path, ['tickets']);
  const encoded = encodeURIComponent(contactId);
  const ticketCount = useListTotal(
    ticketsView.can ? `tickets?contactId=${encoded}&page=1&pageSize=1` : null,
    reloadCount,
  );
  const openTicketCount = useListTotal(
    ticketsView.can
      ? `tickets?contactId=${encoded}&status=unfinished&page=1&pageSize=1`
      : null,
    reloadCount,
  );
  const tabs: { readonly path: TabPath; readonly label: string }[] = [
    // First, so the page opens on the contact's tickets.
    ...(ticketsView.can
      ? [{ path: 'tickets' as const, label: t('contacts.tabs.tickets') }]
      : []),
    // No Tasks tab: a task belongs to tickets, not to the contact, and opens from its ticket.
  ];
  const counts: Record<TabPath, number | null> = {
    tickets: ticketCount,
  };
  const outletContext = useMemo<RecordTabsContext | undefined>(
    () =>
      contact === undefined
        ? undefined
        : {
            company: contact.company ?? { id: contact.companyId, name: '' },
            contact: { id: contact.id, name: contact.name },
            reloadCompany: reloadContact,
            focusTitle,
          },
    [contact, reloadContact, focusTitle],
  );

  const shown = shell.notFound ? undefined : contact;
  const canDelete = Boolean(shown?.can.delete && deletePermission.can);

  // Where the company's name leads, for who may view companies: on the page, the company in a drawer over the tab on
  // screen; in a drawer, which opens over the company's own page, back to that page.
  const companyTo =
    shown?.company && companiesView.can
      ? presentation === 'page' && currentTab
        ? `${currentTab}/companies/${encodeURIComponent(shown.company.id)}`
        : `/companies/${encodeURIComponent(shown.company.id)}`
      : undefined;

  // The job title under the name; the company is the first row of the contact's card beside it.
  const description = shown?.jobTitle || undefined;

  return (
    <RecordDetailShell
      {...shell}
      kind='contacts'
      presentation={presentation}
      tabs={tabs}
      counts={counts}
      tabsPending={tabsPending}
      canDelete={canDelete}
      name={shown?.name}
      title={shown?.name ?? t('contacts.detail.title')}
      description={description}
      openTicketCount={openTicketCount}
      outletContext={outletContext}
      media={
        shown ? (
          <InitialAvatar
            id={shown.id}
            name={shown.name}
            size='lg'
            // Centred on the name and the line under it; a little smaller than a company's square logo there, which
            // a circle of the same size outweighs.
            className='data-[size=lg]:size-12'
          />
        ) : undefined
      }
    >
      {shown ? (
        <ContactCard
          contact={shown}
          companyTo={companyTo}
          onSaved={onSaved}
          onNotFound={onNotFound}
        />
      ) : null}
    </RecordDetailShell>
  );
}
