import { useTranslation } from '@nocobase/i18n/client';
import { RefreshCwIcon } from 'lucide-react';
import type { ReactElement } from 'react';
import { Link, Outlet } from 'react-router';

import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { StatusBadge } from '#components/status-badge';
import { Button } from '#components/ui/button';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from '#components/ui/empty';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#components/ui/table';
import { useListData } from '#hooks/use-list-data';

import { LoadError } from '../../load-error.js';
import { DetailSkeleton } from '../../skeletons.js';
import { useTicketFormat } from '../../tickets/format.js';
import {
  STATUS_TONES,
  useEvalSetName,
  useRateFormat,
  useSkillVersionLabel,
  type EvalRunSummary,
} from './types.js';

/**
 * Route `/agent-evals`: the agents' evaluations by eval set, each set's latest first and its history under it. Read
 * only: evaluations are run from the command line, which writes what they came to (ai/evals/README.md).
 */
export default function AgentEvalsPage(): ReactElement {
  const { t } = useTranslation();
  const request = useListData<{
    data: { evalSet: string; runs: EvalRunSummary[] }[];
  }>('supportEvalRuns');
  const sets = request.data?.data ?? [];
  return (
    <PageContainer>
      <PageHeader
        title={t('agentEvals.title')}
        description={t('agentEvals.description')}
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
      ) : sets.length ? (
        <div className='flex flex-col gap-6'>
          {sets.map((set) => (
            <EvalSet key={set.evalSet} evalSet={set.evalSet} runs={set.runs} />
          ))}
        </div>
      ) : (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>{t('agentEvals.emptyTitle')}</EmptyTitle>
            <EmptyDescription>{t('agentEvals.empty')}</EmptyDescription>
          </EmptyHeader>
          <code className='rounded-md bg-muted px-2 py-1 text-xs'>
            pnpm nocobase app eval-triage --runs 3
          </code>
        </Empty>
      )}
      <Outlet />
    </PageContainer>
  );
}

function EvalSet({
  evalSet,
  runs,
}: {
  readonly evalSet: string;
  readonly runs: readonly EvalRunSummary[];
}): ReactElement {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const rates = useRateFormat();
  const setName = useEvalSetName();
  const skillVersion = useSkillVersionLabel();
  const [latest] = runs;
  return (
    <section
      aria-label={setName(evalSet)}
      className='flex flex-col gap-3 rounded-lg border p-4'
    >
      <header className='flex flex-wrap items-baseline justify-between gap-2'>
        <h2 className='font-medium'>
          {setName(evalSet)}{' '}
          <span className='text-xs font-normal text-muted-foreground'>
            {evalSet}
          </span>
        </h2>
        {latest ? (
          <p className='text-sm text-muted-foreground tabular-nums'>
            {latest.status === 'unverified'
              ? t('agentEvals.latestUnverified', {
                  time: format.dateTime(latest.startedAt),
                })
              : t('agentEvals.latest', {
                  passAll: rates.rate(latest.passAll),
                  minPass: latest.minPass,
                  time: format.dateTime(latest.startedAt),
                })}
          </p>
        ) : null}
      </header>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('agentEvals.startedAt')}</TableHead>
            <TableHead>{t('agentEvals.status')}</TableHead>
            <TableHead className='text-right'>
              {t('agentEvals.passAll')}
            </TableHead>
            <TableHead className='text-right'>
              {t('agentEvals.passOnce')}
            </TableHead>
            <TableHead>{t('agentEvals.model')}</TableHead>
            <TableHead>{t('agentEvals.skill')}</TableHead>
            <TableHead>{t('agentEvals.environment')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {runs.map((run, index) => (
            <TableRow key={run.id}>
              <TableCell>
                <Link
                  className='font-medium hover:text-primary'
                  to={run.id}
                  title={format.fullDateTime(run.startedAt)}
                >
                  {format.dateTime(run.startedAt)}
                </Link>
                {index === 0 ? (
                  <span className='ml-2 text-xs text-muted-foreground'>
                    {t('agentEvals.latestTag')}
                  </span>
                ) : null}
              </TableCell>
              <TableCell>
                <StatusBadge tone={STATUS_TONES[run.status]} size='sm'>
                  {t(`agentEvals.statuses.${run.status}`)}
                </StatusBadge>
              </TableCell>
              <TableCell className='text-right tabular-nums'>
                {rates.rate(run.passAll)}
              </TableCell>
              <TableCell className='text-right tabular-nums'>
                {rates.rate(run.passOnce)}
              </TableCell>
              <TableCell>{run.model ?? t('agentEvals.noModel')}</TableCell>
              <TableCell>{skillVersion(run.skillVersion)}</TableCell>
              <TableCell>{run.environment}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}
