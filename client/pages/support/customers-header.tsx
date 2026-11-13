import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { Building2, Contact, type LucideIcon } from 'lucide-react';
import { type ReactElement, type ReactNode, useEffect } from 'react';

import { useListData } from '#hooks/use-list-data';

import { SectionHeader } from './section-header.js';

type CustomerList = 'companies' | 'contacts';

const TABS: readonly {
  readonly key: CustomerList;
  readonly to: string;
  readonly icon: LucideIcon;
  readonly iconClassName: string;
}[] = [
  {
    key: 'companies',
    to: '/companies',
    icon: Building2,
    iconClassName: 'text-primary',
  },
  {
    key: 'contacts',
    to: '/contacts',
    icon: Contact,
    iconClassName: 'text-(--tag-teal)',
  },
];

/**
 * The counts last read. The two lists are separate routes, so switching tabs mounts this heading again: it shows these
 * while it reads again, so the counts do not vanish and the tabs keep their width.
 */
const lastCounts: Partial<Record<CustomerList, number>> = {};

/**
 * The heading of the companies and the contacts lists, one sidebar entry, Customers (`customersNavigation`): the two
 * lists as tabs with how many each holds (`SectionHeader`). A list the person may not open is left out.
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
  useEffect(() => {
    if (read.companies !== undefined) lastCounts.companies = read.companies;
    if (read.contacts !== undefined) lastCounts.contacts = read.contacts;
  }, [read.companies, read.contacts]);
  const counts: Record<CustomerList, number | undefined> = {
    companies: read.companies ?? lastCounts.companies,
    contacts: read.contacts ?? lastCounts.contacts,
  };
  return (
    <SectionHeader
      title={t('navigation.customers')}
      current={current}
      actions={actions}
      tabs={TABS.filter((tab) => allowed[tab.key] || tab.key === current).map(
        ({ key, to, icon, iconClassName }) => ({
          key,
          to,
          icon,
          iconClassName,
          label: t(`navigation.${key}`),
          count: counts[key],
        }),
      )}
    />
  );
}
