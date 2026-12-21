import { NamespaceScope, useTranslation } from '@nocobase/i18n/client';
import {
  UserCreatedAt,
  UserName,
  UserStatus,
  type ManagedUser,
} from '@nocobase/app-plugin-users/client';
import { useContext, type ReactElement, type ReactNode } from 'react';
import { Link } from 'react-router';

import { RecordLink } from '#components/record-link';
import { tabLinkClassName } from '#components/tab-link';
import { useListLocation } from '#hooks/use-list-location';

import {
  ACCOUNT_VIEWS,
  APP_NAMESPACE,
  CustomerContactsContext,
  withView,
  type AccountView,
  type CustomerContacts,
} from './account-views.js';
import { SettingsError } from './shared.js';

// What the overridden Users list shows of its two tabs (`account-views.ts`).

/** The two tabs; changing one keeps the search and status and starts at the first page, without the other's role filter. */
export function AccountViewTabs({
  view,
}: {
  readonly view: AccountView;
}): ReactElement {
  const { t } = useTranslation(APP_NAMESPACE);
  const { params } = useListLocation();
  const base = new URLSearchParams(params);
  base.delete('page');
  return (
    <nav
      aria-label={t('settings.userViews.label')}
      className='-mt-2 flex gap-1 border-b pb-2'
    >
      {ACCOUNT_VIEWS.map((option) => (
        <Link
          key={option}
          aria-current={view === option ? 'page' : undefined}
          className={tabLinkClassName()}
          to={{ search: `?${withView(base, option)}` }}
          replace
        >
          {t(`settings.userViews.${option}`)}
        </Link>
      ))}
    </nav>
  );
}

export function CustomerContactsError({
  contacts,
}: {
  readonly contacts: CustomerContacts;
}): ReactElement {
  return (
    <NamespaceScope ns={APP_NAMESPACE}>
      <SettingsError error={contacts.error} retry={contacts.reload} />
    </NamespaceScope>
  );
}

/** The company a customer account belongs to, opening the contact it was given on. */
export function CustomerCompany({
  userId,
}: {
  readonly userId: string;
}): ReactElement {
  const contact = useContext(CustomerContactsContext)?.of(userId);
  return contact?.company ? (
    <RecordLink
      to={`/companies/${encodeURIComponent(contact.company.id)}/contacts/${encodeURIComponent(contact.id)}`}
    >
      {contact.company.name}
    </RecordLink>
  ) : (
    <span className='text-muted-foreground'>—</span>
  );
}

/** One customer account as a phone card: the plugin's `UserCard` with the company in place of the roles. */
export function CustomerCard({
  user,
  actions,
}: {
  readonly user: ManagedUser;
  readonly actions: ReactNode;
}): ReactElement {
  const { t } = useTranslation(APP_NAMESPACE);
  const { t: tUsers } = useTranslation('@nocobase/app-plugin-users');
  return (
    <article
      aria-label={user.name}
      className='flex items-start gap-3 rounded-lg border p-4'
    >
      <div className='flex min-w-0 flex-1 flex-col gap-2'>
        <div className='flex flex-wrap items-center gap-2'>
          <UserName user={user} />
          <UserStatus user={user} />
        </div>
        <dl className='grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm'>
          <dt className='text-muted-foreground'>
            {tUsers('management.email')}
          </dt>
          <dd className='min-w-0 truncate'>{user.email}</dd>
          <dt className='text-muted-foreground'>
            {t('settings.customerCompany')}
          </dt>
          <dd className='min-w-0 truncate'>
            <CustomerCompany userId={user.id} />
          </dd>
          <dt className='text-muted-foreground'>
            {tUsers('management.createdAt')}
          </dt>
          <dd>
            <UserCreatedAt user={user} />
          </dd>
        </dl>
      </div>
      {actions}
    </article>
  );
}
