import { useTranslation } from '@nocobase/i18n/client';
import { ArrowUpRightIcon, LayersIcon, SquareCheckBigIcon } from 'lucide-react';
import type { ReactElement } from 'react';
import { Link, useSearchParams } from 'react-router';

import { StatusBadge } from '#components/status-badge';
import { Card, CardContent } from '#components/ui/card';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from '#components/ui/empty';
import { Skeleton } from '#components/ui/skeleton';
import { ToggleGroup, ToggleGroupItem } from '#components/ui/toggle-group';
import { useListData } from '#hooks/use-list-data';

import { LoadError } from '../load-error.js';

/** One problem as `GET /supportTopIssues` answers it: a task the tickets are linked to, or a group of them. */
interface TopIssue {
  readonly kind: 'task' | 'group';
  readonly id: string;
  readonly title: string;
  readonly number: number | null;
  readonly status: string | null;
  readonly external: {
    readonly platform: string;
    readonly key: string | null;
    readonly url: string | null;
  } | null;
  readonly recent: number;
  readonly open: number;
  readonly tickets: number;
  readonly companies: number;
  readonly sample: readonly {
    readonly id: string;
    readonly number: number;
    readonly title: string;
  }[];
}

const RANGES = ['7', '30', '90'] as const;

/**
 * The Top issues tab of Insights: the problems behind the period's tickets, as the team already follows them, a task
 * the tickets are linked to (with the GitHub, Linear or Jira issue it follows) or a group the look for the same problem
 * put them in, those most new tickets report first. Each says how many of its tickets came in over the period, are
 * still open and in all, from how many companies, and names its newest tickets.
 */
export function InsightsTopIssues(): ReactElement {
  const { t } = useTranslation();
  const [search, setSearch] = useSearchParams();
  const days = RANGES.find((one) => one === search.get('days')) ?? '30';
  const request = useListData<{ data: TopIssue[] }>(
    `supportTopIssues?days=${days}`,
  );
  const issues = request.data?.data;
  return (
    <div className='flex flex-col gap-4'>
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <p className='text-sm text-muted-foreground'>
          {t('insights.issuesTab.note')}
        </p>
        <ToggleGroup
          aria-label={t('insights.issuesTab.range')}
          variant='outline'
          size='sm'
          spacing={0}
          value={[days]}
          onValueChange={(next: string[]) => {
            const chosen = RANGES.find((one) => one === next[0]);
            if (chosen)
              setSearch(
                (now) => {
                  const then = new URLSearchParams(now);
                  then.set('days', chosen);
                  return then;
                },
                { replace: true },
              );
          }}
        >
          {RANGES.map((one) => (
            <ToggleGroupItem key={one} value={one}>
              {t(`insights.reportTab.ranges.${one}`)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      {request.error ? (
        <LoadError error={request.error} onRetry={request.reload} />
      ) : !issues ? (
        <div role='status' className='flex flex-col gap-3'>
          {[0, 1, 2].map((one) => (
            <Skeleton key={one} className='h-28' />
          ))}
        </div>
      ) : issues.length ? (
        <ol className='flex flex-col gap-3'>
          {issues.map((issue, at) => (
            <li key={`${issue.kind}:${issue.id}`}>
              <Issue issue={issue} rank={at + 1} />
            </li>
          ))}
        </ol>
      ) : (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>{t('insights.issuesTab.empty')}</EmptyTitle>
            <EmptyDescription>
              {t('insights.issuesTab.emptyNote')}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
    </div>
  );
}

function Issue({
  issue,
  rank,
}: {
  readonly issue: TopIssue;
  readonly rank: number;
}): ReactElement {
  const { t } = useTranslation();
  const Icon = issue.kind === 'task' ? SquareCheckBigIcon : LayersIcon;
  const figures = [
    t('insights.issuesTab.recent', { count: issue.recent }),
    t('insights.issuesTab.open', { count: issue.open }),
    t('insights.issuesTab.tickets', { count: issue.tickets }),
    t('insights.issuesTab.companies', { count: issue.companies }),
  ];
  return (
    <Card size='sm'>
      <CardContent className='flex gap-4'>
        <span className='w-6 shrink-0 text-right text-lg font-medium text-muted-foreground tabular-nums'>
          {rank}
        </span>
        <div className='flex min-w-0 flex-1 flex-col gap-2'>
          <div className='flex flex-wrap items-center gap-x-2 gap-y-1'>
            <span className='inline-flex items-center gap-1 text-xs text-muted-foreground'>
              <Icon aria-hidden='true' className='size-3.5' />
              {t(`insights.issuesTab.${issue.kind}`)}
            </span>
            {issue.kind === 'task' ? (
              <Link
                to={`/tasks/all/${encodeURIComponent(issue.id)}`}
                className='min-w-0 font-medium break-words hover:text-primary'
              >
                {issue.title}
              </Link>
            ) : (
              <span className='min-w-0 font-medium break-words'>
                {issue.title}
              </span>
            )}
            {issue.status ? (
              <StatusBadge
                size='sm'
                tone={issue.status === 'done' ? 'success' : 'neutral'}
              >
                {t(`insights.issuesTab.statuses.${issue.status}`, {
                  defaultValue: issue.status,
                })}
              </StatusBadge>
            ) : null}
            {issue.external?.url ? (
              <a
                href={issue.external.url}
                target='_blank'
                rel='noreferrer'
                className='inline-flex items-center gap-0.5 text-xs text-muted-foreground hover:text-primary'
              >
                {issue.external.key ?? issue.external.platform}
                <ArrowUpRightIcon aria-hidden='true' className='size-3' />
              </a>
            ) : null}
          </div>
          <p className='text-sm text-muted-foreground tabular-nums'>
            {figures.join(' · ')}
          </p>
          {/* Its newest tickets, each a way to it. */}
          <ul className='flex flex-col gap-0.5 text-sm'>
            {issue.sample.map((ticket) => (
              <li key={ticket.id} className='min-w-0 truncate'>
                <Link
                  to={`/tickets/everything/${encodeURIComponent(ticket.id)}`}
                  className='hover:text-primary'
                >
                  <span className='text-muted-foreground tabular-nums'>
                    #{ticket.number}
                  </span>{' '}
                  {ticket.title}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </CardContent>
    </Card>
  );
}
