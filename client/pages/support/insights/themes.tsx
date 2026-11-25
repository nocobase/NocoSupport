import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';
import { MinusIcon, TrendingDownIcon, TrendingUpIcon } from 'lucide-react';
import { Link } from 'react-router';

import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from '#components/ui/empty';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '#components/ui/card';
import { useListData } from '#hooks/use-list-data';

import { CompanyLogo } from '../companies/company-logo.js';
import { LoadError } from '../load-error.js';
import type { CompanyLogo as CompanyLogoFile } from '../types.js';
import { DetailSkeleton } from '../skeletons.js';
import { useTicketFormat } from '../tickets/format.js';

/** One week as `GET /supportInsights` answers it. */
interface WeekInsight {
  readonly id: string;
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly tickets: number;
  readonly previousTickets: number;
  readonly themes: readonly {
    readonly theme: string;
    readonly note: string;
    readonly tickets: readonly {
      readonly id: string;
      readonly number: number;
      readonly title: string;
    }[];
  }[];
  readonly spikes: readonly {
    readonly company: {
      readonly id: string;
      readonly name: string;
      readonly shortName: string | null;
      readonly logo?: CompanyLogoFile | null;
    } | null;
    readonly tickets: number;
    readonly usual: number;
  }[];
}

/** The weeks shown: enough to see a trend, few enough to read. */
const WEEKS = 8;

/**
 * The Themes tab of Insights: each week of tickets summed up by the agent, newest first, the themes they ran to and
 * the companies whose tickets jumped. It was a page of its own under Agent management, `/agent-insights`, which is gone.
 */
export function InsightsThemes(): ReactElement {
  const { t } = useTranslation();
  const request = useListData<{ data: WeekInsight[] }>(
    `supportInsights?page=1&pageSize=${WEEKS}`,
  );
  const weeks = request.data?.data ?? [];
  return request.error ? (
    <LoadError error={request.error} onRetry={request.reload} />
  ) : request.loading ? (
    <DetailSkeleton />
  ) : weeks.length ? (
    <div className='flex flex-col gap-4'>
      {weeks.map((week) => (
        <Week key={week.id} week={week} />
      ))}
    </div>
  ) : (
    <Empty>
      <EmptyHeader>
        <EmptyTitle>{t('agentInsights.emptyTitle')}</EmptyTitle>
        <EmptyDescription>{t('agentInsights.empty')}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

/**
 * One week, as a card: its dates and its count against the week before, then two columns, the themes its tickets ran
 * to, each with how many tickets, what the agent says of it and its tickets as chips, and beside them the companies
 * whose tickets jumped. On a narrow screen the companies follow the themes.
 */
function Week({ week }: { readonly week: WeekInsight }): ReactElement {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const title = t('agentInsights.week', {
    start: format.date(week.periodStart),
    end: format.date(week.periodEnd),
  });
  // The change against the week before, as a whole percent; none where that week had no tickets.
  const change = week.previousTickets
    ? Math.round(
        ((week.tickets - week.previousTickets) / week.previousTickets) * 100,
      )
    : null;
  const Trend =
    change === null || change === 0
      ? MinusIcon
      : change > 0
        ? TrendingUpIcon
        : TrendingDownIcon;
  return (
    <Card role='region' aria-label={title}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription className='tabular-nums'>
          {t('agentInsights.count', {
            count: week.tickets,
            previous: week.previousTickets,
          })}
        </CardDescription>
        {change !== null ? (
          <CardAction>
            <span className='inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-xs font-medium tabular-nums'>
              <Trend aria-hidden='true' className='size-3.5' />
              {change > 0 ? `+${change}%` : `${change}%`}
            </span>
          </CardAction>
        ) : null}
      </CardHeader>
      <CardContent className='grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]'>
        <div className='flex flex-col gap-3'>
          <h3 className='text-xs font-medium text-muted-foreground'>
            {t('agentInsights.themes')}
          </h3>
          {week.themes.length ? (
            <ul className='flex flex-col divide-y'>
              {week.themes.map((theme) => (
                <li
                  key={theme.theme}
                  className='flex gap-3 py-3 first:pt-0 last:pb-0'
                >
                  {/* How many tickets, read first: the themes stand in the order of their size. */}
                  <span className='w-8 shrink-0 text-right text-lg leading-6 font-medium tabular-nums'>
                    {theme.tickets.length || '—'}
                  </span>
                  <div className='flex min-w-0 flex-col gap-1.5'>
                    <p className='font-medium'>{theme.theme}</p>
                    {theme.note ? (
                      <p className='text-sm text-muted-foreground'>
                        {theme.note}
                      </p>
                    ) : null}
                    {/* Tickets deleted since the week was summed up, as a demo dataset's reset deletes them. */}
                    {theme.tickets.length ? null : (
                      <p className='text-xs text-muted-foreground'>
                        {t('agentInsights.ticketsGone')}
                      </p>
                    )}
                    <p className='flex flex-wrap gap-1'>
                      {theme.tickets.map((ticket) => (
                        <Link
                          key={ticket.id}
                          className='rounded bg-muted px-1.5 py-0.5 text-xs tabular-nums hover:bg-accent hover:text-primary'
                          to={`/tickets/everything/${ticket.id}`}
                          title={ticket.title}
                        >
                          {format.number(ticket.number)}
                        </Link>
                      ))}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className='text-sm text-muted-foreground'>
              {t('agentInsights.noThemes')}
            </p>
          )}
        </div>
        <div className='flex flex-col gap-3'>
          <h3 className='text-xs font-medium text-muted-foreground'>
            {t('agentInsights.spikes')}
          </h3>
          {week.spikes.length ? (
            <ul className='flex flex-col gap-2'>
              {week.spikes.map((spike) => (
                <li
                  key={spike.company?.id ?? `gone:${spike.tickets}`}
                  className='flex flex-col gap-0.5 rounded-md border px-3 py-2'
                >
                  {spike.company ? (
                    // Its mark and its short name, as a ticket's row shows a company; the full name on hover.
                    <Link
                      className='flex min-w-0 items-center gap-2 text-sm font-medium hover:text-primary'
                      to={`/companies/${spike.company.id}`}
                      title={spike.company.name}
                    >
                      <CompanyLogo company={spike.company} size='sm' />
                      <span className='truncate'>
                        {spike.company.shortName || spike.company.name}
                      </span>
                    </Link>
                  ) : (
                    <span className='text-sm text-muted-foreground'>
                      {t('agentInsights.companyGone')}
                    </span>
                  )}
                  <span className='text-xs text-muted-foreground tabular-nums'>
                    {t('agentInsights.spike', {
                      tickets: spike.tickets,
                      usual: spike.usual,
                    })}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className='text-sm text-muted-foreground'>
              {t('agentInsights.noSpikes')}
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
