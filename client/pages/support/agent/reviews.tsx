import { useTranslation } from '@nocobase/i18n/client';
import type { ColumnDef } from '@tanstack/react-table';
import { type ReactElement, useState } from 'react';
import { Link, Navigate } from 'react-router';

import { DataTable } from '#components/data-table';
import { StatusBadge } from '#components/status-badge';
import { Checkbox } from '#components/ui/checkbox';
import { Label } from '#components/ui/label';
import { useListData } from '#hooks/use-list-data';

import { LoadError } from '../load-error.js';
import { TableSkeleton } from '../skeletons.js';
import { useTicketFormat } from '../tickets/format.js';

type IssueKind = 'unanswered' | 'wrong' | 'promise' | 'tone';

/** One review as `GET /supportReplyReviews` answers it. */
interface Review {
  readonly id: string;
  readonly ticket: {
    readonly id: string;
    readonly number: number;
    readonly title: string;
  } | null;
  readonly author: {
    readonly type: 'person' | 'agent';
    readonly name: string | null;
  };
  readonly excerpt: string;
  readonly score: number;
  readonly issues: readonly {
    readonly kind: IssueKind;
    readonly note: string;
  }[];
  readonly createdAt: string;
}
interface ReviewList {
  readonly data: Review[];
  readonly meta: {
    readonly total: number;
    readonly average: {
      readonly person: number | null;
      readonly agent: number | null;
    };
  };
}

/** At or under this a review counts as poor, as the server counts it. */
const POOR = 2;

const toneOf = (score: number): 'success' | 'warning' | 'danger' =>
  score <= POOR ? 'danger' : score === 3 ? 'warning' : 'success';

/**
 * Route `/agent-reviews`: the page the reviews had in the sidebar, until they were listed on the automatic reply's
 * page on Agent settings, above its runs. It goes there, so an old link keeps working.
 */
export default function LegacyReplyReviewsRedirect(): ReactElement {
  return <Navigate replace to='/agent-settings/results/customerAgent' />;
}

/**
 * What the review after sending found of the replies the automatic reply sent customers, for the team only: each
 * reply's score and what was wrong with it, narrowable to the poor ones, with the average of the last 30 days. Only
 * its replies are reviewed now, so the list asks for them alone: a colleague's reply reviewed before that is not shown.
 */
export function ReplyReviews(): ReactElement {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const [poor, setPoor] = useState(false);
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize: 20 });
  const query = new URLSearchParams({
    page: String(pagination.pageIndex + 1),
    pageSize: String(pagination.pageSize),
    author: 'agent',
    ...(poor ? { poor: 'true' } : {}),
  });
  const request = useListData<ReviewList>(`supportReplyReviews?${query}`);
  const average = request.data?.meta.average;
  const columns: ColumnDef<Review>[] = [
    {
      id: 'ticket',
      header: t('replyReviews.ticket'),
      cell: ({ row }) => {
        const { ticket } = row.original;
        if (!ticket)
          return (
            <span className='text-muted-foreground'>
              {t('agentRuns.ticketGone')}
            </span>
          );
        return (
          <Link
            className='font-medium hover:text-primary'
            to={`/tickets/everything/${ticket.id}`}
          >
            {format.number(ticket.number)} {ticket.title}
          </Link>
        );
      },
    },
    {
      id: 'reply',
      header: t('replyReviews.reply'),
      cell: ({ row }) => (
        <p className='line-clamp-2 w-64 text-xs whitespace-normal text-muted-foreground'>
          {row.original.excerpt}
        </p>
      ),
    },
    {
      id: 'score',
      header: t('replyReviews.score'),
      cell: ({ row }) => (
        <StatusBadge tone={toneOf(row.original.score)} size='sm'>
          {t('replyReviews.scoreValue', { score: row.original.score })}
        </StatusBadge>
      ),
    },
    {
      id: 'issues',
      header: t('replyReviews.issues'),
      cell: ({ row }) =>
        row.original.issues.length ? (
          <ul className='flex w-80 flex-col gap-1 text-xs whitespace-normal'>
            {row.original.issues.map((issue) => (
              <li key={`${issue.kind}:${issue.note}`}>
                <span className='font-medium'>
                  {t(`replyReviews.kinds.${issue.kind}`)}
                </span>{' '}
                <span className='text-muted-foreground'>{issue.note}</span>
              </li>
            ))}
          </ul>
        ) : (
          <span className='text-xs text-muted-foreground'>
            {t('replyReviews.noIssues')}
          </span>
        ),
    },
    {
      id: 'createdAt',
      header: t('replyReviews.createdAt'),
      cell: ({ row }) => format.dateTime(row.original.createdAt),
    },
  ];
  return (
    <div className='flex flex-col gap-4'>
      <div className='flex flex-wrap items-center gap-x-6 gap-y-3'>
        <div className='flex items-center gap-2'>
          <Checkbox
            id='reviews-poor'
            checked={poor}
            onCheckedChange={(checked) => {
              setPoor(checked === true);
              setPagination((current) => ({ ...current, pageIndex: 0 }));
            }}
          />
          <Label htmlFor='reviews-poor'>{t('replyReviews.poorOnly')}</Label>
        </div>
        {/* No average until something was reviewed: a dash for a score says nothing. */}
        {average?.agent != null ? (
          <p className='text-sm text-muted-foreground tabular-nums'>
            {t('replyReviews.average', { score: average.agent })}
          </p>
        ) : null}
      </div>
      {request.error ? (
        <LoadError error={request.error} onRetry={request.reload} />
      ) : request.loading ? (
        <TableSkeleton />
      ) : (
        <DataTable
          columns={columns}
          data={request.data?.data ?? []}
          manualPagination
          rowCount={request.data?.meta.total ?? 0}
          paginationState={pagination}
          onPaginationChange={setPagination}
          pageSizeOptions={[20, 50, 100]}
          emptyMessage={t('replyReviews.empty')}
          // Nothing here is selected: the pager says nothing of a selection.
          showSelectedCount={false}
        />
      )}
    </div>
  );
}
