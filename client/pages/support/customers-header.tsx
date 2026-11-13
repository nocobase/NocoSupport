import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { Building2, Contact, type LucideIcon } from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';
import { Link } from 'react-router';

import { PageHeader } from '#components/page-header';
import { tabLinkClassName } from '#components/tab-link';
import { useListData } from '#hooks/use-list-data';

type CustomerList = 'companies' | 'contacts';

const TABS: readonly {
  readonly key: CustomerList;
  readonly to: string;
  readonly icon: LucideIcon;
}[] = [
  { key: 'companies', to: '/companies', icon: Building2 },
  { key: 'contacts', to: '/contacts', icon: Contact },
];

/**
 * The counts last read. The two lists are separate routes, so switching tabs mounts this heading again: it shows these
 * while it reads again, so the counts do not vanish and the tabs keep their width.
 */
const lastCounts: Partial<Record<CustomerList, number>> = {};

/**
 * The heading of the companies and the contacts lists, one sidebar entry, Customers (`customersNavigation`): its name,
 * then the two lists as tabs with how many each holds, as mail's views sit beside its name, and the list's own tools at
 * the far end. A list the person may not open is left out.
 */
export function CustomersHeader({
  current,
  actions,
}: {
  readonly current: CustomerList;
  readonly actions?: ReactNode;
}): ReactElement {
  const { t } = useTranslation();
  const companies = useCan({
    resource: { type: 'page', id: 'support.companies' },
    action: 'access',
  });
  const contacts = useCan({
    resource: { type: 'page', id: 'support.contacts' },
    action: 'access',
  });
  const allowed: Record<CustomerList, boolean> = {
    companies: companies.can,
    contacts: contacts.can,
  };
  // How many each list holds, whatever the current one is filtered by.
  const companyCount = useListData<{ meta: { total: number } }>(
    'companies?page=1&pageSize=1',
    // A list's create or delete announces itself: the count reads again.
    { active: companies.can, scopes: ['companies'] },
  );
  const contactCount = useListData<{ meta: { total: number } }>(
    'contacts?page=1&pageSize=1',
    { active: contacts.can, scopes: ['contacts'] },
  );
  const read: Record<CustomerList, number | undefined> = {
    companies: companyCount.data?.meta.total,
    contacts: contactCount.data?.meta.total,
  };
  for (const key of ['companies', 'contacts'] as const)
    if (read[key] !== undefined) lastCounts[key] = read[key];
  const counts: Record<CustomerList, number | undefined> = {
    companies: read.companies ?? lastCounts.companies,
    contacts: read.contacts ?? lastCounts.contacts,
  };
  return (
    <div className='flex flex-wrap items-center gap-x-6 gap-y-2'>
      <PageHeader title={t('navigation.customers')} />
      <nav
        aria-label={t('navigation.customers')}
        className='flex flex-wrap gap-1'
      >
        {TABS.filter((tab) => allowed[tab.key] || tab.key === current).map(
          ({ key, to, icon: Icon }) => (
            <Link
              key={key}
              aria-current={current === key ? 'page' : undefined}
              className={tabLinkClassName('default', 'gap-2')}
              to={to}
            >
              <Icon aria-hidden='true' className='size-4 shrink-0' />
              {t(`navigation.${key}`)}
              {counts[key] !== undefined ? (
                <span className='font-normal text-muted-foreground tabular-nums'>
                  {counts[key]}
                </span>
              ) : null}
            </Link>
          ),
        )}
      </nav>
      {actions ? (
        <div className='ml-auto flex flex-wrap items-center gap-1'>
          {actions}
        </div>
      ) : null}
    </div>
  );
}
