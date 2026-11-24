import { useTranslation } from '@nocobase/i18n/client';
import { RefreshCwIcon } from 'lucide-react';
import type { ReactElement } from 'react';
import { Link } from 'react-router';

import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { Button } from '#components/ui/button';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from '#components/ui/empty';
import { useListData } from '#hooks/use-list-data';

import { LoadError } from '../load-error.js';
import { settingsPage } from '../settings-layout.js';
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
    readonly company: { readonly id: string; readonly name: string } | null;
    readonly tickets: number;
    readonly usual: number;
  }[];
}

/** The weeks shown: enough to see a trend, few enough to read. */
const WEEKS = 8;

/** Route `/agent-insights`: each week of tickets summed up for the team, newest first. */
export default function InsightsPage(): ReactElement {
  const { t } = useTranslation();
  const request = useListData<{ data: WeekInsight[] }>(
    `supportInsights?page=1&pageSize=${WEEKS}`,
  );
  const weeks = request.data?.data ?? [];
  return (
    <PageContainer className={settingsPage}>
      <PageHeader
        title={t('agentInsights.title')}
        description={t('agentInsights.description')}
        actions={
          <Button variant='outline' onClick={request.reload}>
            <RefreshCwIcon data-icon='inline-start' />
            {t('agentRuns.refresh')}
          </Button>
        }
      />
      {request.error ? (
        <LoadError error={request.error} onRetry={request.reload} />
      ) : request.loading ? (
        <DetailSkeleton />
      ) : weeks.length ? (
        <div className='flex max-w-3xl flex-col gap-6'>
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
      )}
    </PageContainer>
  );
}

function Week({ week }: { readonly week: WeekInsight }): ReactElement {
  const { t } = useTranslation();
  const format = useTicketFormat();
  return (
    <section
      aria-label={t('agentInsights.week', {
        start: format.date(week.periodStart),
        end: format.date(week.periodEnd),
      })}
      className='flex flex-col gap-4 rounded-lg border p-4'
    >
      <header className='flex flex-wrap items-baseline justify-between gap-2'>
        <h2 className='font-medium'>
          {t('agentInsights.week', {
            start: format.date(week.periodStart),
            end: format.date(week.periodEnd),
          })}
        </h2>
        <p className='text-sm text-muted-foreground tabular-nums'>
          {t('agentInsights.count', {
            count: week.tickets,
            previous: week.previousTickets,
          })}
        </p>
      </header>
      <div className='flex flex-col gap-2'>
        <h3 className='text-xs font-medium text-muted-foreground'>
          {t('agentInsights.themes')}
        </h3>
        {week.themes.length ? (
          <ul className='flex flex-col gap-3'>
            {week.themes.map((theme) => (
              <li key={theme.theme} className='flex flex-col gap-1'>
                <p className='text-sm font-medium'>
                  {t('agentInsights.theme', {
                    theme: theme.theme,
                    count: theme.tickets.length,
                  })}
                </p>
                {theme.note ? (
                  <p className='text-sm text-muted-foreground'>{theme.note}</p>
                ) : null}
                <p className='flex flex-wrap gap-x-3 gap-y-1 text-xs'>
                  {theme.tickets.map((ticket) => (
                    <Link
                      key={ticket.id}
                      className='hover:text-primary'
                      to={`/tickets/everything/${ticket.id}`}
                      title={ticket.title}
                    >
                      {format.number(ticket.number)}
                    </Link>
                  ))}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className='text-sm text-muted-foreground'>
            {t('agentInsights.noThemes')}
          </p>
        )}
      </div>
      {week.spikes.length ? (
        <div className='flex flex-col gap-2'>
          <h3 className='text-xs font-medium text-muted-foreground'>
            {t('agentInsights.spikes')}
          </h3>
          <ul className='flex flex-col gap-1 text-sm'>
            {week.spikes.map((spike) => (
              <li key={spike.company?.id ?? `gone:${spike.tickets}`}>
                {spike.company ? (
                  <Link
                    className='font-medium hover:text-primary'
                    to={`/companies/${spike.company.id}`}
                  >
                    {spike.company.name}
                  </Link>
                ) : (
                  t('agentInsights.companyGone')
                )}{' '}
                <span className='text-muted-foreground'>
                  {t('agentInsights.spike', {
                    tickets: spike.tickets,
                    usual: spike.usual,
                  })}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
