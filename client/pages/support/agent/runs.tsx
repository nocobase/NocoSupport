import { useTranslation } from '@nocobase/i18n/client';
import type { ColumnDef } from '@tanstack/react-table';
import { RefreshCwIcon } from 'lucide-react';
import { type ReactElement, useState } from 'react';
import { Link } from 'react-router';

import { DataTable } from '#components/data-table';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { StatusBadge } from '#components/status-badge';
import { Button } from '#components/ui/button';
import { useListData } from '#hooks/use-list-data';

import { PriorityBadge, TagBadge } from '../badges.js';
import { LoadError } from '../load-error.js';
import { TableSkeleton } from '../skeletons.js';
import { useTicketFormat } from '../tickets/format.js';
import type { TagRef } from '../tickets/types.js';
import type { Priority } from '../values.js';
import { useLanguageName } from '../languages.js';

type Status = 'queued' | 'running' | 'succeeded' | 'failed' | 'skipped';

/** One run as `GET /supportAgentRuns` answers it. */
interface AgentRun {
  readonly id: string;
  readonly capability:
    | 'triage'
    | 'summary'
    | 'draft'
    | 'reply'
    | 'followUp'
    | 'grouping'
    | 'groupBrief'
    | 'review'
    | 'insight'
    | 'nextStep'
    | 'investigation';
  readonly status: Status;
  readonly ticket: {
    readonly id: string;
    readonly number: number;
    readonly title: string;
  } | null;
  readonly authorizedBy: { readonly name: string } | null;
  /** `v<n>`: the skill library's version it followed; else the shipped file's hash. */
  readonly skillVersion: string | null;
  readonly failureCode: string | null;
  readonly result: {
    readonly tags?: readonly {
      readonly id: string;
      readonly name: string;
      readonly color: TagRef['color'];
    }[];
    readonly priority?: Priority;
    readonly reason?: string;
    readonly text?: string;
    /** For an investigation: its conclusion. */
    readonly summary?: string;
    readonly mode?: 'test' | 'suggest' | 'auto';
    readonly sent?: boolean;
    readonly held?: 'trust' | 'personReplied' | 'notGrounded';
    /** For a grouping: the problem it found the ticket to share, and how many tickets joined its group. */
    readonly groups?: readonly {
      readonly theme: string;
      readonly tickets: number;
    }[];
    readonly proposed?: number;
    /** For one ticket's look: how many tickets it was not sure of, and whether it took the ticket out of its group. */
    readonly doubted?: number;
    readonly left?: boolean;
    /** For a review: its score from 1 to 5. */
    readonly steps?: readonly {
      readonly kind: string;
      readonly reason: string;
    }[];
    readonly score?: number;
    /** For a weekly summary: its themes, and how many companies jumped. */
    readonly themes?: readonly {
      readonly theme: string;
      readonly tickets: number;
    }[];
    readonly spikes?: number;
    readonly handoff?: {
      readonly reason: string;
      readonly note: string;
    } | null;
    /** For a translation: the language found (null for none) and any asked for; `text` is the translation. */
    readonly language?: string | null;
    readonly requested?: string | null;
  } | null;
  readonly createdAt: string;
}

const TONES: Readonly<
  Record<Status, 'neutral' | 'info' | 'success' | 'danger'>
> = {
  queued: 'neutral',
  running: 'info',
  succeeded: 'success',
  failed: 'danger',
  skipped: 'neutral',
};

/** What came of a run: what it found, or why it found nothing. */
function Outcome({ run }: { readonly run: AgentRun }): ReactElement | null {
  const { t } = useTranslation();
  const languageName = useLanguageName();
  if (run.result && 'language' in run.result)
    return (
      <p className='w-72 text-xs whitespace-normal text-muted-foreground'>
        {run.result.language
          ? t('agentRuns.translation.language', {
              language: languageName(run.result.language),
            })
          : t('agentRuns.translation.noWords')}
        {run.result.requested
          ? ` · ${t('agentRuns.translation.requested', {
              language: languageName(run.result.requested),
            })}`
          : ''}
        {run.result.text ? ` · ${run.result.text}` : ''}
      </p>
    );
  if (run.result?.themes)
    return (
      <p className='w-72 text-xs whitespace-normal text-muted-foreground'>
        {t('agentRuns.insight', {
          themes: run.result.themes.length,
          spikes: run.result.spikes ?? 0,
        })}
      </p>
    );
  if (typeof run.result?.score === 'number')
    return (
      <p className='text-xs text-muted-foreground'>
        {t('replyReviews.scoreValue', { score: run.result.score })}
      </p>
    );
  if (run.result?.steps)
    return (
      <ul className='flex w-72 flex-col gap-0.5 text-xs whitespace-normal text-muted-foreground'>
        {run.result.steps.length ? (
          run.result.steps.map((step) => (
            <li key={step.kind}>
              {t(`ticketAgent.nextStep.kinds.${step.kind}`)} · {step.reason}
            </li>
          ))
        ) : (
          <li>{t('ticketAgent.nextStep.nothing')}</li>
        )}
      </ul>
    );
  if (run.result?.groups)
    return (
      <ul className='flex w-72 flex-col gap-0.5 text-xs whitespace-normal text-muted-foreground'>
        {run.result.groups.length ? (
          run.result.groups.map((group) => (
            <li key={group.theme}>
              {t('agentRuns.group', {
                theme: group.theme,
                count: group.tickets,
              })}
            </li>
          ))
        ) : run.result.doubted || run.result.left ? null : (
          <li>{t('agentRuns.noGroups')}</li>
        )}
        {/* What a look did besides grouping: it is why a ticket shows no group, or lost one. */}
        {run.result.left ? <li>{t('agentRuns.leftGroup')}</li> : null}
        {run.result.doubted ? (
          <li>{t('agentRuns.doubted', { count: run.result.doubted })}</li>
        ) : null}
      </ul>
    );
  if (run.result?.handoff)
    return (
      <p className='w-72 text-xs whitespace-normal text-muted-foreground'>
        {t('ticketAgent.handoffTitle', {
          reason: t(`ticketAgent.handoffReasons.${run.result.handoff.reason}`, {
            defaultValue: t('ticketAgent.handoffReasons.noKnowledge'),
          }),
        })}
        {run.result.mode === 'test' ? ` · ${t('agentRuns.testMode')}` : ''}
      </p>
    );
  if (run.capability === 'investigation' && run.result?.summary)
    return (
      <p className='w-72 text-xs whitespace-normal text-muted-foreground'>
        {run.result.summary}
      </p>
    );
  if (run.result?.text)
    return (
      <p className='w-72 text-xs whitespace-normal text-muted-foreground'>
        {run.result.text}
        {run.result.mode === 'test' ? ` · ${t('agentRuns.testMode')}` : ''}
        {run.result.sent ? ` · ${t('agentRuns.sent')}` : ''}
        {run.result.held ? ` · ${t(`agentRuns.held.${run.result.held}`)}` : ''}
      </p>
    );
  if (run.result?.priority)
    return (
      // Wide enough for its one sentence to read as a sentence: the table scrolls before it squeezes this.
      <div className='flex w-72 flex-col gap-1'>
        <div className='flex flex-wrap items-center gap-x-3 gap-y-1'>
          <PriorityBadge priority={run.result.priority} />
          {run.result.tags?.length ? (
            run.result.tags.map((tag) => <TagBadge key={tag.id} tag={tag} />)
          ) : (
            <span className='text-xs text-muted-foreground'>
              {t('agentRuns.noTags')}
            </span>
          )}
        </div>
        <p className='text-xs whitespace-normal text-muted-foreground'>
          {run.result.reason}
        </p>
      </div>
    );
  if (!run.failureCode) return null;
  return (
    <p className='text-xs whitespace-normal text-muted-foreground'>
      {t(`agentRuns.failure.${run.failureCode}`, {
        defaultValue: t('agentRuns.failure.unknown'),
      })}
    </p>
  );
}

/**
 * What the agents did, newest first: all of it on the runs page, or one capability's on that capability's own page.
 * The page around it asks again by giving it another `key`.
 */
export function AgentRunsTable({
  capability,
}: {
  readonly capability?: AgentRun['capability'];
}): ReactElement {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize: 20 });
  const request = useListData<{ data: AgentRun[]; meta: { total: number } }>(
    `supportAgentRuns?page=${pagination.pageIndex + 1}&pageSize=${pagination.pageSize}${
      capability ? `&capability=${capability}` : ''
    }`,
  );
  const columns: ColumnDef<AgentRun>[] = [
    {
      id: 'ticket',
      header: t('agentRuns.ticket'),
      cell: ({ row }) => {
        const { ticket, capability } = row.original;
        // A weekly summary reads the tickets at large, as a grouping did before each ticket looked for its own.
        // And a group's description is of the group's tickets, not of one.
        if (
          (capability === 'grouping' && !ticket) ||
          capability === 'insight' ||
          capability === 'groupBrief'
        )
          return (
            <span className='text-muted-foreground'>
              {t(
                capability === 'insight'
                  ? 'agentRuns.weekTickets'
                  : capability === 'groupBrief'
                    ? 'agentRuns.groupTickets'
                    : 'agentRuns.openTickets',
              )}
            </span>
          );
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
            {/* The number set back, as the lists of tickets draw it: the title is what is read. */}
            <span className='mr-1.5 font-normal text-muted-foreground tabular-nums'>
              {format.number(ticket.number)}
            </span>
            {ticket.title}
          </Link>
        );
      },
    },
    {
      id: 'capability',
      header: t('agentRuns.capability'),
      cell: ({ row }) => {
        const version = row.original.skillVersion;
        return (
          <div className='flex flex-col'>
            <span>
              {t(`agentRuns.capabilities.${row.original.capability}`)}
            </span>
            {version ? (
              // Which version of its skill it worked by: a library version, or the method as shipped.
              <span className='text-xs text-muted-foreground'>
                {/^v\d+$/u.test(version)
                  ? t('agentRuns.skillVersion', { version: version.slice(1) })
                  : t('agentRuns.skillShipped')}
              </span>
            ) : null}
          </div>
        );
      },
    },
    {
      id: 'status',
      header: t('agentRuns.status'),
      cell: ({ row }) => (
        <StatusBadge tone={TONES[row.original.status]} size='sm'>
          {t(`agentRuns.statuses.${row.original.status}`)}
        </StatusBadge>
      ),
    },
    {
      id: 'result',
      header: t('agentRuns.result'),
      cell: ({ row }) => <Outcome run={row.original} />,
    },
    {
      id: 'authorizedBy',
      header: t('agentRuns.authorizedBy'),
      cell: ({ row }) => row.original.authorizedBy?.name ?? '—',
    },
    {
      id: 'createdAt',
      header: t('agentRuns.createdAt'),
      cell: ({ row }) => format.dateTime(row.original.createdAt),
    },
  ];
  return request.error ? (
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
      emptyMessage={t('agentRuns.empty')}
      // No run is selected for anything: the pager says nothing of a selection.
      showSelectedCount={false}
    />
  );
}

/** Route `/agent-runs`: everything the agents did, newest first. */
export default function AgentRunsPage(): ReactElement {
  const { t } = useTranslation();
  const [reloadKey, setReloadKey] = useState(0);
  return (
    <PageContainer>
      <PageHeader
        title={t('agentRuns.title')}
        description={t('agentRuns.description')}
        actions={
          <Button
            variant='outline'
            onClick={() => setReloadKey((key) => key + 1)}
          >
            <RefreshCwIcon data-icon='inline-start' />
            {t('agentRuns.refresh')}
          </Button>
        }
      />
      <AgentRunsTable key={reloadKey} />
    </PageContainer>
  );
}
