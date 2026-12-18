import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useMemo, useCallback, useState } from 'react';
import { useLocation, useParams } from 'react-router';
import { RecordDetailShell } from '../../record-detail-shell.js';
import { useRecordDetail } from '../../use-record-detail.js';
import type {
  Company,
  CompanyDetail,
  CompanyLogo as CompanyLogoValue,
  CompanyPageOutletContext,
} from '../../types.js';
import { useListTotal } from '../../use-list-total.js';
import { CompanyLogoControl } from '../company-logo.js';
import { CompanyCard } from './company-card.js';

type TabPath = 'contacts' | 'services' | 'tickets' | 'attachments';

/** Route `/companies/:companyId`: the company's page, covering the list (design §3, T2.1). */
export default function CompanyPage(): ReactElement {
  const { companyId = '' } = useParams();
  // Keyed by id: going back or forward to another company starts the page over.
  return (
    <CompanyPageContent
      key={companyId}
      companyId={companyId}
      presentation='page'
    />
  );
}

/**
 * The same company page in a drawer, over a list that names companies (the contacts list): a record's drawer shows
 * exactly what its page shows, so it has the page's tabs, their overlays (`companyTabRoutes` in client/routes.ts) and
 * the company card, with the name and its line as the drawer's title and Delete in its footer.
 */
export function CompanyDrawerPage(): ReactElement {
  const { companyId = '' } = useParams();
  return (
    <CompanyPageContent
      key={companyId}
      companyId={companyId}
      presentation='drawer'
    />
  );
}

function CompanyPageContent({
  companyId,
  presentation,
}: {
  readonly companyId: string;
  readonly presentation: 'page' | 'drawer';
}): ReactElement {
  const { t } = useTranslation();
  // Each tab shows only to who may view its records (design §2 "Controls and permissions").
  const contactsView = useCan({
    resource: { type: 'composite', id: 'support.contacts' },
    action: 'view',
  });
  const servicesView = useCan({
    resource: { type: 'composite', id: 'support.companyServices' },
    action: 'view',
  });
  const ticketsView = useCan({
    resource: { type: 'composite', id: 'support.tickets' },
    action: 'view',
  });
  const companiesDelete = useCan({
    resource: { type: 'composite', id: 'support.companies' },
    action: 'delete',
  });
  const tabsPending =
    contactsView.isPending || servicesView.isPending || ticketsView.isPending;

  const path = `companies/${encodeURIComponent(companyId)}`;
  const {
    record: loaded,
    shell,
    onSaved,
    onNotFound,
    focusTitle,
    reload: reloadCompany,
    reloadCount,
    pagePath,
    reloadView: reloadList,
  } = useRecordDetail<Company, CompanyDetail>(path, [
    'contacts',
    'services',
    'tickets',
    'attachments',
  ]);
  const location = useLocation();
  // A logo change answers the logo alone and leaves the company's version as it was, so it is held apart.
  const [logoChange, setLogoChange] = useState<{
    readonly logo: CompanyLogoValue | null;
  }>();
  const company = useMemo<CompanyDetail | undefined>(() => {
    return loaded && logoChange ? { ...loaded, logo: logoChange.logo } : loaded;
  }, [loaded, logoChange]);
  const onLogoChange = useCallback(
    (logo: CompanyLogoValue | null) => {
      setLogoChange({ logo });
      // The list behind shows the logo too.
      reloadList();
    },
    [reloadList],
  );

  // The company detail has no file count: the Attachments tab reports it once it has read them.
  const [fileCount, setFileCount] = useState<number>();
  const reportFiles = useCallback((count: number) => setFileCount(count), []);
  const tabs: { readonly path: TabPath; readonly label: string }[] = [
    // First, so the page opens on the company's tickets.
    ...(ticketsView.can
      ? [{ path: 'tickets' as const, label: t('companies.tabs.tickets') }]
      : []),
    // No Tasks tab: a task belongs to tickets, not to the company, and opens from its ticket.
    ...(contactsView.can
      ? [{ path: 'contacts' as const, label: t('companies.tabs.contacts') }]
      : []),
    ...(servicesView.can
      ? [{ path: 'services' as const, label: t('companies.tabs.services') }]
      : []),
    // The company's own files, for everyone who sees the company (attachments design §3.8).
    { path: 'attachments' as const, label: t('companies.tabs.attachments') },
  ];
  const openTicketCount = useListTotal(
    ticketsView.can
      ? `tickets?companyId=${encodeURIComponent(companyId)}&status=unfinished&page=1&pageSize=1`
      : null,
    reloadCount,
  );
  const counts: Record<TabPath, number | null | undefined> = {
    contacts: company?.contactCount,
    services: company?.serviceCount,
    tickets: company?.ticketCount,
    attachments: fileCount,
  };
  const outletContext = useMemo<CompanyPageOutletContext | undefined>(
    () =>
      company === undefined
        ? undefined
        : { company, reloadCompany, focusTitle, reportFiles },
    [company, reloadCompany, focusTitle, reportFiles],
  );

  const shown = shell.notFound ? undefined : company;
  const canDelete = Boolean(shown?.can.delete && companiesDelete.can);

  // As the companies list names it: the short name, and under it the full name (when there is a short one) and the
  // industry. Its type, status and owner are in the side column's 资料.
  const shownName = shown ? (shown.shortName ?? shown.name) : undefined;
  const description = shown
    ? [
        shown.shortName ? shown.name : null,
        shown.industry ? t(`companies.industry.${shown.industry}`) : null,
      ]
        .filter(Boolean)
        .join(' · ') || undefined
    : undefined;

  return (
    <RecordDetailShell
      {...shell}
      kind='companies'
      presentation={presentation}
      tabs={tabs}
      counts={counts}
      tabsPending={tabsPending}
      canDelete={canDelete}
      name={shown?.name}
      title={shownName ?? t('companies.detail.title')}
      description={description}
      openTicketCount={openTicketCount}
      outletContext={outletContext}
      media={
        shown ? (
          <CompanyLogoControl
            company={shown}
            editable={shown.can.edit}
            onChange={onLogoChange}
            size='xl'
          />
        ) : undefined
      }
      drawerTitle={
        shown ? (
          // The logo before the name, as on the page; who may edit the company changes it from here too.
          <span className='flex items-center gap-2.5'>
            <CompanyLogoControl
              company={shown}
              editable={shown.can.edit}
              onChange={onLogoChange}
            />
            <span className='min-w-0'>{shownName ?? shown.name}</span>
          </span>
        ) : (
          t('companies.detail.title')
        )
      }
    >
      {shown ? (
        <CompanyCard
          company={shown}
          onSaved={onSaved}
          onNotFound={onNotFound}
          contactsTo={{
            pathname: `${pagePath.pathname}/contacts`,
            search: location.search,
          }}
        />
      ) : null}
    </RecordDetailShell>
  );
}
