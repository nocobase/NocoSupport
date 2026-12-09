import { useLocale, useTranslation } from '@nocobase/i18n/client';
import { ChevronsUpIcon, TimerIcon, TimerOffIcon } from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';
import { Link, type To } from 'react-router';

import { StatusBadge } from '#components/status-badge';
import { Skeleton } from '#components/ui/skeleton';
import { cn } from 'cn';

import { CompanyStatusBadge } from '../badges.js';
import { InitialAvatar } from '../initial-avatar.js';
import {
  ROW_STACK,
  rowSkeletonClass,
  RULED_COLUMNS_ROW,
} from '../list-row-styles.js';
import { RowTitles, SortTitle } from '../list-rows.js';
import { ServiceLine } from '../service-line.js';
import { useServiceExpiry } from '../use-service-expiry.js';
import type { CompanyListItem, CompanyTicketStats } from '../types.js';
import { CompanyLogo } from './company-logo.js';
import { RelativeTime } from '../relative-time.js';
import { Hint } from '#components/hint';

// A company on the company list: one card-like row, its open tickets the largest thing on it. The whole row opens the
// company through its name's link, stretched over the row; the actions menu sits above that link, so it stays its own
// button.

/** Open tickets, the count large and its breached, at-risk and urgent tags after it; the contact list shows the same. */
export function TicketBlock({
  stats,
}: {
  readonly stats: CompanyTicketStats;
}): ReactElement {
  const { t } = useTranslation();
  if (stats.openTickets === 0)
    return (
      <div className='flex h-11 items-center text-sm text-muted-foreground'>
        {t('companies.card.noOpenTickets')}
      </div>
    );
  const counts = [
    {
      key: 'breached',
      count: stats.breachedTickets,
      tone: 'danger',
      icon: <TimerOffIcon />,
    },
    {
      key: 'atRisk',
      count: stats.atRiskTickets,
      tone: 'warning',
      icon: <TimerIcon />,
    },
    {
      key: 'urgent',
      count: stats.urgentTickets,
      tone: 'danger',
      icon: <ChevronsUpIcon />,
    },
  ] as const;
  return (
    // The count and its tags on one line, the tags close after the count.
    // On a phone a smaller count with no room of its own around it, so the row stays compact.
    <div className='flex items-center gap-2 @[48rem]:min-h-11 @[48rem]:py-1.5'>
      <p className='flex shrink-0 items-baseline'>
        <span className='text-lg leading-none font-semibold tabular-nums @[48rem]:text-2xl'>
          {stats.openTickets}
        </span>
        {/* The column's title names the number; read out with it for screen readers. */}
        <span className='sr-only'>{t('companies.card.openTickets')}</span>
      </p>
      {/* The tags wrap inside the column rather than run into the next one: English labels are longer. */}
      <ul className='flex min-w-0 flex-wrap gap-1.5'>
        {counts
          .filter((item) => item.count > 0)
          .map((item) => (
            <li key={item.key}>
              <StatusBadge tone={item.tone} size='sm'>
                {item.icon}
                {t(`companies.card.${item.key}`, { count: item.count })}
              </StatusBadge>
            </li>
          ))}
      </ul>
    </div>
  );
}

function ServiceMeta({
  service,
}: {
  readonly service: NonNullable<CompanyListItem['service']>;
}): ReactElement {
  const { t } = useTranslation();
  const expiry = useServiceExpiry();
  const label =
    service.state === 'expiring' && service.endsAt
      ? expiry(service.endsAt)
      : t(`companies.card.service.${service.state}`);
  // The strictest service by name, and how many more; all of them on hover.
  const [first, ...more] = service.services;
  // A service in force goes without saying: only one that needs a look says how it stands.
  const shownLabel = first && service.state === 'active' ? null : label;
  const title = [service.services.join('、'), service.endsAt]
    .filter(Boolean)
    .join(' · ');
  return (
    <ServiceLine
      name={
        first ? `${first}${more.length ? ` +${more.length}` : ''}` : undefined
      }
      note={shownLabel}
      expiring={service.state === 'expiring'}
      title={title || undefined}
      stacked
    />
  );
}

/** The orders the column titles offer: open tickets by attention, the owner by name, the last ticket update. */
export type CompanyColumnSort = 'attention' | 'owner' | 'lastTicketActivity';

// The columns' widths, shared by the rows and the titles over them: the name takes what is left.
const TICKETS_COLUMN = '@[48rem]:w-64 @[48rem]:shrink-0';
// Wide enough for a service's name with how soon it ends ("企业版优先支持 · 6 天后到期").
const SERVICE_COLUMN = '@[48rem]:w-60';
// The owner and the last update join the columns only from 60rem, so a narrower list keeps room for the name.
const OWNER_COLUMN = '@[48rem]:w-20 @max-[60rem]:hidden';
const ACTIVITY_COLUMN = '@[48rem]:w-28 @max-[60rem]:hidden';

/** One company's row. `actions` is its menu, or nothing without one. */
export function CompanyListCard({
  company,
  to,
  actions,
}: {
  readonly company: CompanyListItem;
  readonly to: To;
  readonly actions?: ReactNode;
}): ReactElement {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const title = company.shortName ?? company.name;
  // The second line: the full name under a short one, then the industry.
  const second = [
    company.shortName ? company.name : null,
    company.industry ? t(`companies.industry.${company.industry}`) : null,
  ].filter((part): part is string => Boolean(part));
  const stats = company.ticketStats;
  const lastActivity = stats?.lastTicketActivityAt;
  const inactive = company.status === 'inactive';
  const dim = inactive && 'opacity-60';

  // Desktop: the company on the left, its tickets in the middle, the particulars and the menu on the right. Narrow
  // screens stack the three, the menu staying in the top corner.
  return (
    <li
      className={cn(
        // No frame: a rule under each row, the light blue-grey under the pointer; its content in line with the page's
        // heading, the rule and the fill reaching the page's edges.
        RULED_COLUMNS_ROW,
        // On a phone two lines: the company, then its tickets with its service after them on one line.
        '@max-[48rem]:grid @max-[48rem]:grid-cols-[auto_minmax(0,1fr)] @max-[48rem]:gap-x-3 @max-[48rem]:gap-y-2',
        // The link's focus shows on the whole row it opens.
        'has-[[data-slot=company-card-link]:focus-visible]:ring-[3px] has-[[data-slot=company-card-link]:focus-visible]:ring-ring/50',
        inactive && 'bg-muted/40',
      )}
    >
      <div
        className={cn(
          'flex min-w-0 items-center gap-3 @max-[48rem]:col-span-2 @[48rem]:flex-1',
          actions && 'pr-8 @[48rem]:pr-0',
        )}
      >
        <CompanyLogo company={company} size='lg' className={cn(dim)} />
        <div className='flex min-w-0 flex-1 flex-col gap-0.5'>
          <div className='flex min-w-0 items-center gap-2'>
            <Link
              to={to}
              data-slot='company-card-link'
              className={cn(
                'truncate text-base leading-snug font-medium outline-none after:absolute after:inset-0',
                dim,
              )}
            >
              {title}
            </Link>
            {inactive ? (
              <span className='shrink-0'>
                <CompanyStatusBadge status='inactive' />
              </span>
            ) : null}
          </div>
          {second.length ? (
            <Hint
              text={second.join(' · ')}
              render={
                <span
                  className={cn('truncate text-xs text-muted-foreground', dim)}
                />
              }
            >
              {second.join(' · ')}
            </Hint>
          ) : null}
        </div>
      </div>
      <div className={cn(TICKETS_COLUMN, 'min-w-0', dim)}>
        {stats ? <TicketBlock stats={stats} /> : null}
      </div>
      {/* Three columns on wide screens: the service, the owner, the latest ticket activity. */}
      <div
        className={cn(
          'flex min-w-0 items-center gap-x-3 gap-y-1 text-xs text-muted-foreground @[48rem]:shrink-0 @[48rem]:gap-x-5',
          dim,
        )}
      >
        <div className={cn(SERVICE_COLUMN, 'flex min-w-0 @max-[48rem]:shrink')}>
          {company.service ? <ServiceMeta service={company.service} /> : null}
        </div>
        <div
          className={cn(
            OWNER_COLUMN,
            // Not on a phone, as the activity: the line keeps to the tickets and the service.
            'flex min-w-0 items-center gap-1.5 @max-[48rem]:hidden',
          )}
        >
          {company.owner ? (
            <>
              <InitialAvatar
                id={company.owner.id}
                name={company.owner.name}
                size='sm'
              />
              <span className='sr-only'>{t('companies.fields.owner')}</span>
              <span className='truncate'>{company.owner.name}</span>
            </>
          ) : null}
        </div>
        <div
          className={cn(
            ACTIVITY_COLUMN,
            // Not on a phone, where the line keeps to the tickets and the service.
            'flex min-w-0 items-center gap-1 whitespace-nowrap @max-[48rem]:hidden',
          )}
        >
          {lastActivity ? (
            <span className='flex items-center gap-1'>
              <span className='sr-only'>
                {t('companies.card.lastActivity')}
              </span>
              <RelativeTime
                className='relative z-10'
                at={lastActivity}
                full={new Date(lastActivity).toLocaleString(locale)}
              />
            </span>
          ) : stats ? (
            <span className='flex items-center gap-1'>
              {t('companies.card.noTickets')}
            </span>
          ) : null}
        </div>
      </div>
      {actions ? (
        // Above the stretched link, so it opens its menu rather than the company. Drawn in closer than the gap between
        // columns, as the button's own padding already parts it from the times.
        <div className='absolute top-3 right-2.5 z-10 sm:right-4.5 md:right-6.5 @[48rem]:static @[48rem]:-mr-1.5 @[48rem]:-ml-3 @[48rem]:shrink-0'>
          {actions}
        </div>
      ) : null}
    </li>
  );
}

export { ROW_STACK } from '../list-row-styles.js';

/**
 * The titles over the rows' three parts, on wide screens where the parts sit side by side; `withActions` keeps room
 * for the rows' menu so the titles line up.
 */
export function CompanyRowsHeader({
  sort,
  desc,
  onSort,
  withActions,
  withTickets,
}: {
  /** The list's order: `attention` (open tickets), `owner` or `lastTicketActivity` (the last ticket update). */
  readonly sort: string;
  /** Whether the order runs from the most (the default) or, clicked again, from the least. */
  readonly desc: boolean;
  readonly onSort: (sort: CompanyColumnSort) => void;
  readonly withActions: boolean;
  /** False when the caller may not view tickets: the rows have no ticket block, so the column has no title. */
  readonly withTickets: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const sortable = (id: CompanyColumnSort, label: string): ReactElement => (
    <SortTitle
      label={label}
      active={sort === id}
      desc={desc}
      onClick={() => onSort(id)}
    />
  );
  return (
    <RowTitles columns>
      <span className='min-w-0 @[48rem]:flex-1'>
        {t('companies.card.columns.company')}
      </span>
      <span className={TICKETS_COLUMN}>
        {withTickets
          ? sortable('attention', t('companies.card.columns.tickets'))
          : null}
      </span>
      <span className={cn(SERVICE_COLUMN, '@[48rem]:shrink-0')}>
        {t('companies.card.columns.service')}
      </span>
      <span className={cn(OWNER_COLUMN, '@[48rem]:shrink-0')}>
        {sortable('owner', t('companies.card.columns.owner'))}
      </span>
      <span className={cn(ACTIVITY_COLUMN, 'truncate @[48rem]:shrink-0')}>
        {withTickets
          ? sortable('lastTicketActivity', t('companies.card.columns.activity'))
          : t('companies.card.columns.activity')}
      </span>
      {withActions ? <span className='-mr-1.5 -ml-3 w-7 shrink-0' /> : null}
    </RowTitles>
  );
}

/** The list's first load: rows shaped like the real ones (guideline S1). */
export function CompanyRowsSkeleton({
  rows = 5,
}: {
  readonly rows?: number;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <div
      role='status'
      aria-label={t('status.loading')}
      className={cn(ROW_STACK, '@container')}
    >
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className={rowSkeletonClass(undefined, true)}>
          <div className='flex items-center gap-3 @[48rem]:flex-1'>
            <Skeleton className='size-10 rounded-md' />
            <div className='flex flex-1 flex-col gap-1.5'>
              <Skeleton className='h-4 w-32' />
              <Skeleton className='h-3 w-44' />
            </div>
          </div>
          <Skeleton className={cn(TICKETS_COLUMN, 'h-6 rounded-md')} />
          <div className='flex flex-col gap-1.5 @[48rem]:w-[25rem]'>
            <Skeleton className='h-3 w-24' />
            <Skeleton className='h-3 w-32' />
          </div>
        </div>
      ))}
    </div>
  );
}
