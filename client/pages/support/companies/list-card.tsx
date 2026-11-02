import { useLocale, useTranslation } from '@nocobase/i18n/client';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ChevronsUpDownIcon,
  ChevronsUpIcon,
  HistoryIcon,
  ShieldCheckIcon,
  TimerIcon,
  TimerOffIcon,
} from 'lucide-react';
import {
  type ReactElement,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react';
import { Link, type To } from 'react-router';

import { StatusBadge } from '#components/status-badge';
import { Skeleton } from '#components/ui/skeleton';
import { cn } from 'cn';

import { CompanyStatusBadge } from '../badges.js';
import { InitialAvatar } from '../initial-avatar.js';
import type { CompanyListItem, CompanyTicketStats } from '../types.js';
import { CompanyLogo } from './company-logo.js';

// A company on the company list: one card-like row, its open tickets the largest thing on it. The whole row opens the
// company through its name's link, stretched over the row; the actions menu sits above that link, so it stays its own
// button.

const UNITS: readonly (readonly [Intl.RelativeTimeFormatUnit, number])[] = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
];

/** "3 hours ago" in `locale`; "now" under a minute. */
function relativeTime(at: string, locale: string, now = Date.now()): string {
  const seconds = Math.round((new Date(at).getTime() - now) / 1000);
  const format = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  for (const [unit, size] of UNITS)
    if (Math.abs(seconds) >= size)
      return format.format(Math.round(seconds / size), unit);
  return format.format(0, 'second');
}

/** Whole days from today (the browser's calendar day) to `day`, a `YYYY-MM-DD` date. */
function daysUntil(day: string, now = new Date()): number {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((Date.UTC(y, m - 1, d) - today) / 86_400_000);
}

function TicketBlock({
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
    <div className='flex min-h-11 flex-wrap items-center gap-x-4 gap-y-1.5 py-1.5'>
      <p className='flex min-w-0 items-baseline gap-1.5'>
        <span className='text-2xl leading-none font-semibold tabular-nums'>
          {stats.openTickets}
        </span>
        {/* The column's title names the number; read out with it for screen readers. */}
        <span className='sr-only'>{t('companies.card.openTickets')}</span>
      </p>
      <ul className='flex flex-wrap gap-1.5'>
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
  let label: string;
  if (service.state === 'expiring' && service.endsAt) {
    const days = Math.max(0, daysUntil(service.endsAt));
    label =
      days === 0
        ? t('companies.card.service.expiresToday')
        : t('companies.card.service.expiresIn', { count: days });
  } else label = t(`companies.card.service.${service.state}`);
  // The strictest service by name, and how many more; all of them on hover.
  const [first, ...more] = service.services;
  const title = [service.services.join('、'), service.endsAt]
    .filter(Boolean)
    .join(' · ');
  return (
    <span
      className={cn(
        'flex min-w-0 items-center gap-1 whitespace-nowrap',
        service.state === 'expiring' && 'text-(--status-warning)',
      )}
      title={title || undefined}
    >
      <ShieldCheckIcon aria-hidden className='size-3.5 shrink-0' />
      {first ? (
        <span className='truncate text-foreground/80'>
          {first}
          {more.length ? ` +${more.length}` : ''}
          {' · '}
        </span>
      ) : null}
      {label}
    </span>
  );
}

/** The orders the column titles offer: open tickets by attention, the owner by name, the last ticket update. */
export type CompanyColumnSort = 'attention' | 'owner' | 'lastTicketActivity';

// The columns' widths, shared by the rows and the titles over them: the name takes what is left.
const TICKETS_COLUMN = 'md:w-60 md:shrink-0';
const SERVICE_COLUMN = 'md:w-44';
const OWNER_COLUMN = 'md:w-20';
const ACTIVITY_COLUMN = 'md:w-28';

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
        // heading, the fill reaching a little past it.
        'relative -mx-4 flex flex-col gap-3 border-b px-4 py-3 text-sm text-card-foreground transition-colors hover:bg-tint md:flex-row md:items-center md:gap-5',
        // The link's focus shows on the whole row it opens.
        'has-[[data-slot=company-card-link]:focus-visible]:ring-[3px] has-[[data-slot=company-card-link]:focus-visible]:ring-ring/50',
        inactive && 'bg-muted/40',
      )}
    >
      <div
        className={cn(
          'flex min-w-0 items-center gap-3 md:flex-1',
          actions && 'pr-8 md:pr-0',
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
            <span
              className={cn('truncate text-xs text-muted-foreground', dim)}
              title={second.join(' · ')}
            >
              {second.join(' · ')}
            </span>
          ) : null}
        </div>
      </div>
      <div className={cn(TICKETS_COLUMN, 'min-w-0', dim)}>
        {stats ? <TicketBlock stats={stats} /> : null}
      </div>
      {/* Three columns on wide screens: the service, the owner, the latest ticket activity. */}
      <div
        className={cn(
          'flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-muted-foreground md:shrink-0 md:flex-nowrap',
          dim,
        )}
      >
        <div className={cn(SERVICE_COLUMN, 'flex min-w-0')}>
          {company.service ? <ServiceMeta service={company.service} /> : null}
        </div>
        <div className={cn(OWNER_COLUMN, 'flex min-w-0 items-center gap-1.5')}>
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
            'flex min-w-0 items-center gap-1 whitespace-nowrap',
          )}
        >
          {lastActivity ? (
            <span
              className='flex items-center gap-1'
              title={new Date(lastActivity).toLocaleString(locale)}
            >
              <HistoryIcon aria-hidden className='size-3.5 shrink-0' />
              <span className='sr-only'>
                {t('companies.card.lastActivity')}
              </span>
              {relativeTime(lastActivity, locale)}
            </span>
          ) : stats ? (
            <span className='flex items-center gap-1'>
              <HistoryIcon aria-hidden className='size-3.5 shrink-0' />
              {t('companies.card.noTickets')}
            </span>
          ) : null}
        </div>
      </div>
      {actions ? (
        // Above the stretched link, so it opens its menu rather than the company.
        <div className='absolute top-3 right-3 z-10 md:static md:shrink-0'>
          {actions}
        </div>
      ) : null}
    </li>
  );
}

/** The stack the rows sit in. */
export const ROW_STACK = 'flex flex-col';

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
  const ref = useRef<HTMLDivElement>(null);
  const [stuck, setStuck] = useState(false);
  // Stuck once the page has scrolled it to the top of its scrolling area.
  useEffect(() => {
    const element = ref.current;
    // The page's scrolling area (`app-scroll`, the layout's), else the nearest element that scrolls vertically.
    let scroller: HTMLElement | null =
      element?.closest<HTMLElement>('.app-scroll') ?? null;
    if (!scroller) {
      scroller = element?.parentElement ?? null;
      while (
        scroller &&
        !/auto|scroll/u.test(getComputedStyle(scroller).overflowY)
      )
        scroller = scroller.parentElement;
    }
    if (!element || !scroller) return;
    const area = scroller;
    const update = (): void =>
      setStuck(
        area.scrollTop > 0 &&
          element.getBoundingClientRect().top <=
            area.getBoundingClientRect().top + 0.5,
      );
    update();
    area.addEventListener('scroll', update, { passive: true });
    return () => area.removeEventListener('scroll', update);
  }, []);
  // A column title that orders the list by it, the most first; clicked again, the least first. The arrow marks the
  // current order and its direction.
  const sortable = (id: CompanyColumnSort, label: string): ReactElement => (
    <button
      type='button'
      onClick={() => onSort(id)}
      aria-pressed={sort === id}
      className='-ml-1.5 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 whitespace-nowrap transition-colors outline-none hover:text-primary focus-visible:ring-[3px] focus-visible:ring-ring/50'
    >
      {label}
      {sort === id ? (
        desc ? (
          <ArrowDownIcon aria-hidden className='size-3.5' />
        ) : (
          <ArrowUpIcon aria-hidden className='size-3.5' />
        )
      ) : (
        <ChevronsUpDownIcon aria-hidden className='size-3.5' />
      )}
    </button>
  );
  return (
    // Pinned to the top while the page scrolls, so the titles (and their sorting) stay in view down the list; its band
    // spans the whole width (pulled over the side padding, 2rem from `md`), its titles kept in line with the rows, and it
    // sits a little closer under the page's heading than the page's section gap. It is clear over the page until it
    // sticks, then takes the page's ground so the rows pass under it. Layered above the rows but under a record's page
    // opened over the list (`RouteChildPage`, z-10).
    <div
      ref={ref}
      data-stuck={stuck || undefined}
      className='sticky top-0 z-[5] hidden items-center gap-5 border-b px-4 pt-3 pb-2 text-xs font-medium text-muted-foreground transition-colors data-stuck:bg-background md:-mx-8 md:-mt-4 md:flex md:px-8'
    >
      <span className='min-w-0 md:flex-1'>
        {t('companies.card.columns.company')}
      </span>
      <span className={TICKETS_COLUMN}>
        {withTickets
          ? sortable('attention', t('companies.card.columns.tickets'))
          : null}
      </span>
      <span className={cn(SERVICE_COLUMN, 'md:shrink-0')}>
        {t('companies.card.columns.service')}
      </span>
      <span className={cn(OWNER_COLUMN, 'md:shrink-0')}>
        {sortable('owner', t('companies.card.columns.owner'))}
      </span>
      <span className={cn(ACTIVITY_COLUMN, 'truncate md:shrink-0')}>
        {withTickets
          ? sortable('lastTicketActivity', t('companies.card.columns.activity'))
          : t('companies.card.columns.activity')}
      </span>
      {withActions ? <span className='w-8 shrink-0' /> : null}
    </div>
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
    <div role='status' aria-label={t('status.loading')} className={ROW_STACK}>
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          className='-mx-4 flex flex-col gap-3 border-b px-4 py-3 md:flex-row md:items-center md:gap-5'
        >
          <div className='flex items-center gap-3 md:flex-1'>
            <Skeleton className='size-10 rounded-md' />
            <div className='flex flex-1 flex-col gap-1.5'>
              <Skeleton className='h-4 w-32' />
              <Skeleton className='h-3 w-44' />
            </div>
          </div>
          <Skeleton className={cn(TICKETS_COLUMN, 'h-6 rounded-md')} />
          <div className='flex flex-col gap-1.5 md:w-[25rem]'>
            <Skeleton className='h-3 w-24' />
            <Skeleton className='h-3 w-32' />
          </div>
        </div>
      ))}
    </div>
  );
}
