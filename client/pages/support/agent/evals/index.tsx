import { useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { ListChecksIcon, PlayIcon, RefreshCwIcon } from 'lucide-react';
import { type ReactElement, useCallback, useState } from 'react';
import { Link, Outlet } from 'react-router';

import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { StatusBadge } from '#components/status-badge';
import { TaskProgress } from '#components/task-progress';
import { Button } from '#components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '#components/ui/card';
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

import { statusOf } from '../../errors.js';
import { LoadError } from '../../load-error.js';
import { DetailSkeleton } from '../../skeletons.js';
import { useTicketFormat } from '../../tickets/format.js';
import {
  STATUS_TONES,
  useCanEvaluate,
  useEnvironmentLabel,
  useEvalJobs,
  useEvalSetName,
  useRateFormat,
  useSkillVersionLabel,
  type EvalJob,
  type EvalRunSummary,
  type EvalSetInfo,
} from './types.js';

/** What the run dialog (`/agent-evals/run`) is given by the page behind it. */
export interface EvalsOutletContext {
  readonly sets: readonly EvalSetInfo[];
  readonly jobs: readonly EvalJob[];
  /**
   * Read what is under way and the results again, as after starting an evaluation: one that ends at once (its model
   * unavailable) may be recorded before the page ever sees it under way.
   */
  readonly reloadAll: () => void;
}

/**
 * Route `/agent-evals`: how evaluations work, every eval set with what it checks and its results, set by set, and the
 * evaluations started here that are under way. Whoever has the Agent settings' `evaluate` may start one (`run`) and
 * cancel one; they run in the background through the same path as the eval commands (ai/evals/README.md).
 */
export default function AgentEvalsPage(): ReactElement {
  const { t } = useTranslation();
  const canEvaluate = useCanEvaluate();
  const request = useListData<{
    data: { evalSet: string; runs: EvalRunSummary[] }[];
  }>('supportEvalRuns', true);
  const catalog = useListData<{ data: EvalSetInfo[] }>('supportEvalSets', true);
  const { reload } = request;
  // An evaluation that ends leaves the list under way: its result is among the evaluations now.
  const jobs = useEvalJobs(reload);
  const { reload: reloadJobs } = jobs;
  const reloadAll = useCallback(() => {
    reloadJobs();
    reload();
  }, [reloadJobs, reload]);
  const sets = catalog.data?.data ?? [];
  const history = new Map(
    (request.data?.data ?? []).map((set) => [set.evalSet, set.runs]),
  );
  // A set this version no longer ships keeps its results, after the ones it ships.
  const retired = [...history.keys()].filter(
    (name) => !sets.some((set) => set.evalSet === name),
  );
  const error = request.error ?? catalog.error;
  const evaluated = history.size > 0;
  return (
    <PageContainer>
      <PageHeader
        title={t('agentEvals.title')}
        description={t('agentEvals.description')}
        actions={
          <>
            <Button
              variant='outline'
              onClick={() => {
                request.reload();
                catalog.reload();
                jobs.reload();
              }}
            >
              <RefreshCwIcon data-icon='inline-start' />
              {t('agentRuns.refresh')}
            </Button>
            {canEvaluate ? (
              <Button nativeButton={false} render={<Link to='run' />}>
                <PlayIcon data-icon='inline-start' />
                {t('agentEvals.run')}
              </Button>
            ) : null}
          </>
        }
      />
      <div className='flex flex-col gap-6'>
        <EvalGuide />
        {jobs.jobs.length ? (
          <Jobs
            jobs={jobs.jobs}
            canEvaluate={canEvaluate}
            onChanged={reloadAll}
          />
        ) : null}
        {error ? (
          <LoadError
            error={error}
            onRetry={() => {
              request.reload();
              catalog.reload();
            }}
          />
        ) : !request.data || !catalog.data ? (
          <DetailSkeleton />
        ) : (
          <>
            {evaluated || jobs.jobs.length ? null : (
              <Empty className='border'>
                <EmptyHeader>
                  <EmptyTitle>{t('agentEvals.emptyTitle')}</EmptyTitle>
                  <EmptyDescription>
                    {t(
                      canEvaluate
                        ? 'agentEvals.emptyCanRun'
                        : 'agentEvals.empty',
                    )}
                  </EmptyDescription>
                </EmptyHeader>
                <code className='rounded-md bg-muted px-2 py-1 text-xs'>
                  pnpm nocobase app eval-triage --runs 3
                </code>
              </Empty>
            )}
            {sets.map((set) => (
              <EvalSet
                key={set.evalSet}
                evalSet={set.evalSet}
                info={set}
                runs={history.get(set.evalSet) ?? []}
              />
            ))}
            {retired.map((name) => (
              <EvalSet
                key={name}
                evalSet={name}
                info={null}
                runs={history.get(name) ?? []}
              />
            ))}
          </>
        )}
      </div>
      <Outlet
        context={
          {
            sets,
            jobs: jobs.jobs,
            reloadAll,
          } satisfies EvalsOutletContext
        }
      />
    </PageContainer>
  );
}

/** What an evaluation is, when to run one, how it passes, what it costs and when two do not compare. */
function EvalGuide(): ReactElement {
  const { t } = useTranslation();
  return (
    <Card size='sm'>
      <CardHeader>
        <CardTitle>{t('agentEvals.guide.title')}</CardTitle>
      </CardHeader>
      <CardContent>
        <dl className='grid gap-x-8 gap-y-3 text-sm md:grid-cols-2'>
          {(['what', 'when', 'pass', 'cost', 'compare'] as const).map((key) => (
            <div key={key} className='flex flex-col gap-1'>
              <dt className='font-medium'>{t(`agentEvals.guide.${key}`)}</dt>
              <dd className='text-muted-foreground'>
                {t(`agentEvals.guide.${key}Text`)}
              </dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}

/** The evaluations started here that are queued or running, with their progress and a way to cancel them. */
function Jobs({
  jobs,
  canEvaluate,
  onChanged,
}: {
  readonly jobs: readonly EvalJob[];
  readonly canEvaluate: boolean;
  readonly onChanged: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const setName = useEvalSetName();
  const [cancelling, setCancelling] = useState<string | null>(null);
  const cancel = useCallback(
    async (evalSet: string) => {
      setCancelling(evalSet);
      try {
        await api.request({
          path: `supportEvalJobs/${encodeURIComponent(evalSet)}/cancel`,
          method: 'POST',
        });
        toaster.show({
          type: 'success',
          title: t('agentEvals.jobs.cancelled'),
        });
      } catch (failure: unknown) {
        toaster.show({
          type: 'error',
          // It ended first: its result is recorded, so it was not cancelled.
          title:
            statusOf(failure) === 404
              ? t('agentEvals.jobs.alreadyEnded')
              : t('agentEvals.jobs.cancelFailed'),
        });
      } finally {
        setCancelling(null);
        onChanged();
      }
    },
    [api, toaster, t, onChanged],
  );
  return (
    <Card size='sm' aria-label={t('agentEvals.jobs.title')}>
      <CardHeader>
        <CardTitle>{t('agentEvals.jobs.title')}</CardTitle>
        <CardDescription>{t('agentEvals.jobs.description')}</CardDescription>
      </CardHeader>
      <CardContent className='flex flex-col gap-4'>
        {jobs.map((job) => (
          <TaskProgress
            key={job.id}
            status={
              job.state === 'queued'
                ? 'queued'
                : job.state === 'interrupted'
                  ? 'failed'
                  : 'running'
            }
            statusLabel={t(`agentEvals.jobs.${job.state}`)}
            label={t('agentEvals.jobs.label', {
              set: setName(job.evalSet),
              model: job.model,
            })}
            processed={job.done}
            total={job.total}
            message={t('agentEvals.jobs.by', {
              runs: job.runs,
              name: job.startedBy?.name ?? '—',
            })}
            actions={
              canEvaluate && job.state !== 'cancelling' ? (
                <Button
                  variant='outline'
                  size='sm'
                  disabled={cancelling === job.evalSet}
                  onClick={() => void cancel(job.evalSet)}
                >
                  {t('agentEvals.jobs.cancel')}
                </Button>
              ) : null
            }
          />
        ))}
      </CardContent>
    </Card>
  );
}

function EvalSet({
  evalSet,
  info,
  runs,
}: {
  readonly evalSet: string;
  /** Null for a set this version no longer ships: only its results are left. */
  readonly info: EvalSetInfo | null;
  readonly runs: readonly EvalRunSummary[];
}): ReactElement {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const rates = useRateFormat();
  const setName = useEvalSetName();
  const skillVersion = useSkillVersionLabel();
  const environment = useEnvironmentLabel();
  const [latest] = runs;
  const texts = `agentEvals.setTexts.${evalSet}`;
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
      {info ? (
        <>
          <dl className='grid gap-x-8 gap-y-2 text-sm md:grid-cols-2'>
            <div className='flex flex-col gap-0.5'>
              <dt className='text-muted-foreground'>
                {t('agentEvals.capability')}
              </dt>
              <dd>{t(`${texts}.capability`, { defaultValue: '—' })}</dd>
            </div>
            <div className='flex flex-col gap-0.5'>
              <dt className='text-muted-foreground'>
                {t('agentEvals.checks')}
              </dt>
              <dd>{t(`${texts}.checks`, { defaultValue: '—' })}</dd>
            </div>
          </dl>
          <div className='flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground tabular-nums'>
            <span>{t('agentEvals.caseCount', { count: info.cases })}</span>
            <span title={info.evalSetHash}>
              {t('agentEvals.hash', { hash: info.evalSetHash.slice(0, 12) })}
            </span>
            <span title={info.skillHash}>
              {t('agentEvals.skillNow', {
                version: skillVersion(info.skillVersion),
              })}
            </span>
            <Link
              className='inline-flex items-center gap-1 font-medium text-foreground hover:text-primary'
              to={`sets/${encodeURIComponent(evalSet)}`}
            >
              <ListChecksIcon className='size-3.5' />
              {t('agentEvals.viewCases')}
            </Link>
          </div>
        </>
      ) : null}
      {runs.length ? (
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
                  {run.status === 'unverified' && run.failureCode ? (
                    <span className='ml-2 text-xs text-muted-foreground'>
                      {t(`agentEvals.failureReasons.${run.failureCode}`, {
                        defaultValue: run.failureCode,
                      })}
                    </span>
                  ) : null}
                </TableCell>
                <TableCell className='text-right tabular-nums'>
                  {rates.rate(run.passAll)}
                </TableCell>
                <TableCell className='text-right tabular-nums'>
                  {rates.rate(run.passOnce)}
                </TableCell>
                <TableCell>{run.model ?? t('agentEvals.noModel')}</TableCell>
                <TableCell>{skillVersion(run.skillVersion)}</TableCell>
                <TableCell>{environment(run)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <p className='text-sm text-muted-foreground'>
          {t('agentEvals.notEvaluated')}
        </p>
      )}
    </section>
  );
}
