import { useLocale, useTranslation } from '@nocobase/i18n/client';
import { MoreHorizontalIcon, Trash2Icon } from 'lucide-react';
import type { ReactElement } from 'react';
import { Link, useLocation } from 'react-router';

import { Button } from '#components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '#components/ui/dropdown-menu';
import { Skeleton } from '#components/ui/skeleton';
import { cn } from 'cn';

import { ContactFlagBadge, ContactPortalBadge } from '../badges.js';
import { CompanyLogo } from '../companies/company-logo.js';
import { TicketBlock } from '../companies/list-card.js';
import { ContactReach } from '../contact-reach.js';
import { InitialAvatar } from '../initial-avatar.js';
import { ROW_STACK, rowSkeletonClass, RULED_ROW } from '../list-row-styles.js';
import { RowTitles, SortTitle } from '../list-rows.js';
import type { ContactSummary } from '../types.js';
import { RelativeTime } from '../relative-time.js';

// A contact on the contact list, laid out as the company list's rows are: the contact, the open tickets they raised,
// their company, how to reach them and when they last changed. The whole row opens the contact through its name's link, stretched over the row;
// the company, the phone, the email and the menu sit above that link, so they keep their own clicks.

// The columns' widths, shared by the rows and the titles over them: the contact takes what is left.
const TICKETS_COLUMN = 'md:w-40';
const COMPANY_COLUMN = 'md:w-48';
const PHONE_COLUMN = 'md:w-36';
// Left out on screens narrower than xl, where the contact's name would have no room; it shows on the contact's page.
const EMAIL_COLUMN = 'md:w-64 md:max-xl:hidden';
const UPDATED_COLUMN = 'md:w-24';

/** One contact's row. `onDelete` adds its menu, for who may delete. */
export function ContactListRow({
  contact,
  companyLink,
  onDelete,
}: {
  readonly contact: ContactSummary;
  /** Whether the company opens (in a drawer over the list) or is only named. */
  readonly companyLink: boolean;
  readonly onDelete?: (contact: ContactSummary) => void;
}): ReactElement {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const location = useLocation();
  const left = !contact.employed;
  return (
    <li className={cn(RULED_ROW, left && 'text-muted-foreground')}>
      <div className='flex min-w-0 items-center gap-3 md:flex-1'>
        <InitialAvatar id={contact.id} name={contact.name} />
        <div className='flex min-w-0 flex-1 flex-col gap-0.5'>
          <div className='flex min-w-0 items-center gap-2'>
            <Link
              to={{
                pathname: encodeURIComponent(contact.id),
                search: location.search,
              }}
              className={cn(
                'truncate text-base leading-snug font-medium outline-none after:absolute after:inset-0 focus-visible:text-primary',
                !left && 'text-foreground',
              )}
            >
              {contact.name}
            </Link>
            {contact.primary ? (
              <ContactFlagBadge kind='primary' size='sm' />
            ) : null}
            {left ? <ContactFlagBadge kind='left' size='sm' /> : null}
            {contact.portal.enabled ? (
              <ContactPortalBadge portal={contact.portal} size='sm' />
            ) : null}
          </div>
          {contact.jobTitle ? (
            <span className='truncate text-xs text-muted-foreground'>
              {contact.jobTitle}
            </span>
          ) : null}
        </div>
      </div>
      {/* The open tickets, as on the company list; none open leaves the cell empty, so the few that have some stand out. */}
      <div className={cn(TICKETS_COLUMN, 'min-w-0 md:shrink-0')}>
        {contact.ticketStats?.openTickets ? (
          <TicketBlock stats={contact.ticketStats} />
        ) : null}
      </div>
      <div className={cn(COMPANY_COLUMN, 'min-w-0 md:shrink-0')}>
        {contact.company ? (
          // The logo, the short name and the full name under it, as the company list shows a company.
          <div className='flex min-w-0 items-center gap-2'>
            <CompanyLogo
              company={contact.company}
              size='sm'
              // As large as the contact's avatar, for the two lines beside it.
              className={cn(
                'size-8 rounded-md [&_svg]:size-4',
                left && 'opacity-60',
              )}
            />
            <div className='flex min-w-0 flex-col'>
              {companyLink ? (
                <Link
                  to={{
                    pathname: `companies/${encodeURIComponent(contact.company.id)}`,
                    search: location.search,
                  }}
                  className={cn(
                    'relative z-10 block truncate hover:text-primary',
                    !left && 'text-foreground',
                  )}
                >
                  {contact.company.shortName ?? contact.company.name}
                </Link>
              ) : (
                <span
                  className={cn('block truncate', !left && 'text-foreground')}
                >
                  {contact.company.shortName ?? contact.company.name}
                </span>
              )}
              {contact.company.shortName ? (
                <span className='truncate text-xs text-muted-foreground'>
                  {contact.company.name}
                </span>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
      <div className={cn(PHONE_COLUMN, 'relative z-10 min-w-0 md:shrink-0')}>
        {contact.phone ? (
          <ContactReach
            kind='phone'
            value={contact.phone}
            icon={false}
            className='max-w-full'
          />
        ) : null}
      </div>
      <div className={cn(EMAIL_COLUMN, 'relative z-10 min-w-0 md:shrink-0')}>
        {contact.email ? (
          <ContactReach
            kind='email'
            value={contact.email}
            icon={false}
            className='max-w-full'
          />
        ) : null}
      </div>
      <div
        className={cn(
          UPDATED_COLUMN,
          'text-xs whitespace-nowrap text-muted-foreground md:shrink-0',
        )}
      >
        <RelativeTime
          className='relative z-10'
          at={contact.updatedAt}
          full={new Date(contact.updatedAt).toLocaleString(locale)}
        />
      </div>
      {onDelete ? (
        // Above the stretched link, so it opens its menu rather than the contact.
        <div className='absolute top-3 right-3 z-10 md:static md:shrink-0'>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant='ghost'
                  size='icon-sm'
                  aria-label={t('support.actions.more', {
                    name: contact.name,
                  })}
                />
              }
            >
              <MoreHorizontalIcon />
            </DropdownMenuTrigger>
            <DropdownMenuContent align='end' className='w-auto min-w-40'>
              {/* The row itself opens the contact: the menu holds Delete alone. */}
              <DropdownMenuGroup>
                <DropdownMenuItem
                  variant='destructive'
                  onClick={() => onDelete(contact)}
                >
                  <Trash2Icon />
                  {t('support.actions.delete')}
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ) : null}
    </li>
  );
}

/** The titles over the contact rows; `withActions` keeps room for the rows' menu so the titles line up. */
export function ContactRowTitles({
  sort,
  desc,
  onSort,
  withActions,
}: {
  readonly sort: string;
  readonly desc: boolean;
  /** Orders the list by its last change: the latest first, clicked again the earliest. */
  readonly onSort: () => void;
  readonly withActions: boolean;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <RowTitles>
      <span className='min-w-0 md:flex-1'>{t('contacts.fields.name')}</span>
      <span className={cn(TICKETS_COLUMN, 'md:shrink-0')}>
        {t('companies.card.columns.tickets')}
      </span>
      <span className={cn(COMPANY_COLUMN, 'md:shrink-0')}>
        {t('contacts.fields.company')}
      </span>
      <span className={cn(PHONE_COLUMN, 'md:shrink-0')}>
        {t('contacts.fields.phone')}
      </span>
      <span className={cn(EMAIL_COLUMN, 'md:shrink-0')}>
        {t('contacts.fields.email')}
      </span>
      <span className={cn(UPDATED_COLUMN, 'md:shrink-0')}>
        <SortTitle
          label={t('support.fields.updatedAt')}
          active={sort === 'updatedAt'}
          desc={desc}
          onClick={onSort}
        />
      </span>
      {withActions ? <span className='w-7 shrink-0' /> : null}
    </RowTitles>
  );
}

/** The list's first load: rows shaped like the real ones (guideline S1). */
export function ContactRowsSkeleton({
  rows = 6,
}: {
  readonly rows?: number;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <div role='status' aria-label={t('status.loading')} className={ROW_STACK}>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className={rowSkeletonClass()}>
          <div className='flex items-center gap-3 md:flex-1'>
            <Skeleton className='size-8 rounded-full' />
            <div className='flex flex-1 flex-col gap-1.5'>
              <Skeleton className='h-4 w-28' />
              <Skeleton className='h-3 w-20' />
            </div>
          </div>
          <Skeleton className={cn(TICKETS_COLUMN, 'h-3')} />
          <Skeleton className={cn(COMPANY_COLUMN, 'h-3')} />
          <Skeleton className={cn(PHONE_COLUMN, 'h-3')} />
          <Skeleton className={cn(EMAIL_COLUMN, 'h-3')} />
          <Skeleton className={cn(UPDATED_COLUMN, 'h-3')} />
        </div>
      ))}
    </div>
  );
}
