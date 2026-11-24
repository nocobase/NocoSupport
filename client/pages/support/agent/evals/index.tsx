import { useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { PlayIcon } from 'lucide-react';
import { type ReactElement, useCallback, useEffect, useState } from 'react';
import { Link, Outlet } from 'react-router';

import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { TaskProgress } from '#components/task-progress';
import { Button, buttonVariants } from '#components/ui/button';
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
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '#components/ui/tooltip';
import { cn } from 'cn';
import { useListData } from '#hooks/use-list-data';

import { statusOf } from '../../errors.js';
import { LoadError } from '../../load-error.js';
import { settingsPage } from '../../settings-layout.js';
import { DetailSkeleton } from '../../skeletons.js';
import { useTicketFormat } from '../../tickets/format.js';
import type { SkillPlace } from '../capability-facts.js';
import { EvalRunsTable } from './runs-table.js';
import { EvalSetFacts, EvalSetSkill } from './set-facts.js';
import {
  useCanEvaluate,
  useEvalJobs,
  useEvalSetName,
  useRateFormat,
  type EvalJob,
  type EvalRunSummary,
  type EvalSetInfo,
} from './types.js';

/** What the run dialog (`/agent-evals/run`) is given by the page behind it. */
export interface EvalsOutletContext {
  readonly sets: readonly EvalSetInfo[];
  readonly jobs: readonly EvalJob[];
  /**
   * Read what is under way and then the results, as after starting an evaluation: one that ends at once (its model
   * unavailable) may be recorded before the page ever sees it under way, so the results are read only once what is
   * under way has been read.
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
    data: { evalSet: string; runs: EvalRunSummary[]; total: number }[];
  }>('supportEvalRuns', true);
  const catalog = useListData<{ data: EvalSetInfo[] }>('supportEvalSets', true);
  // Where each skill is in the skill library, so a set's card opens the skill it evaluates.
  const skills = useListData<{ data: SkillPlace[] }>('supportAgentSkills');
  const places = skills.data?.data ?? [];
  const { reload } = request;
  // An evaluation that ends leaves the list under way: its result is among the evaluations now.
  const jobs = useEvalJobs(reload);
  const reloadAll = jobs.reloadThenSettle;
  // An evaluation started elsewhere, from the command line or by someone else, is not polled for: everything is read
  // again when the page is come back to, in place of a button to press.
  const { reload: reloadCatalog } = catalog;
  const { reload: reloadJobs } = jobs;
  useEffect(() => {
    const again = () => {
      if (document.visibilityState !== 'visible') return;
      reload();
      reloadCatalog();
      reloadJobs();
    };
    document.addEventListener('visibilitychange', again);
    return () => {
      document.removeEventListener('visibilitychange', again);
    };
  }, [reload, reloadCatalog, reloadJobs]);
  const sets = catalog.data?.data ?? [];
  // Each evaluated set's latest evaluations and how many it has in all: the rest are read in its history.
  const history = new Map(
    (request.data?.data ?? []).map((set) => [set.evalSet, set]),
  );
  // A set this version no longer ships keeps its results, after the ones it ships.
  const retired = [...history.keys()].filter(
    (name) => !sets.some((set) => set.evalSet === name),
  );
  const error = request.error ?? catalog.error;
  const evaluated = history.size > 0;
  return (
    // The settings pages' centred column, at the user's request: a set's card is read down, as its facts and its
    // table of evaluations both fit in that width.
    <PageContainer className={settingsPage}>
      <PageHeader
        title={t('agentEvals.title')}
        description={t('agentEvals.description')}
        actions={
          canEvaluate ? (
            <Button nativeButton={false} render={<Link to='run' />}>
              <PlayIcon data-icon='inline-start' />
              {t('agentEvals.run')}
            </Button>
          ) : null
        }
      />
      <div className='flex flex-col gap-6'>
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
                place={places.find((entry) => entry.slug === set.skill)}
                runs={history.get(set.evalSet)?.runs ?? []}
                total={history.get(set.evalSet)?.total ?? 0}
                canRun={canEvaluate}
              />
            ))}
            {retired.map((name) => (
              <EvalSet
                key={name}
                evalSet={name}
                info={null}
                runs={history.get(name)?.runs ?? []}
                total={history.get(name)?.total ?? 0}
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

/** The latest rate takes its result's colour: the badge on the row below says the result in words. */
const LATEST_TONES: Readonly<Record<EvalRunSummary['status'], string>> = {
  passed: 'text-(--status-success)',
  belowGate: 'text-destructive',
  unverified: 'text-muted-foreground',
};

function EvalSet({
  evalSet,
  info,
  place,
  runs,
  total,
  canRun = false,
}: {
  readonly evalSet: string;
  /** Null for a set this version no longer ships: only its results are left. */
  readonly info: EvalSetInfo | null;
  /** Where the skill it evaluates is in the skill library; absent when the library has no place for it. */
  readonly place?: SkillPlace;
  /** The set's latest evaluations, as `GET /supportEvalRuns` answers them. */
  readonly runs: readonly EvalRunSummary[];
  /** How many evaluations the set has in all. */
  readonly total: number;
  /** Whoever may evaluate starts this set alone from its card; a set no longer shipped cannot be run. */
  readonly canRun?: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const rates = useRateFormat();
  const setName = useEvalSetName();
  const [latest] = runs;
  return (
    <section
      aria-label={setName(evalSet)}
      className='flex flex-col gap-4 rounded-xl bg-card p-4 text-sm ring-1 ring-foreground/10'
    >
      <header className='flex flex-wrap items-center justify-between gap-x-6 gap-y-3'>
        {/* A set is one skill's: the skill is the card's heading, where the set's own name stood, which said the
            capability's over again. A set no longer shipped has only that name left. */}
        {info ? (
          <h2
            className='flex min-w-0 flex-wrap items-center gap-x-2 text-base'
            title={info.skillHash}
          >
            <EvalSetSkill info={info} place={place} />
          </h2>
        ) : (
          <h2 className='shrink-0 text-base font-medium'>{setName(evalSet)}</h2>
        )}
        <div className='flex items-center gap-4'>
          {latest ? (
            // What the number is, is its tooltip: no line under it, at the user's request.
            <Tooltip>
              <TooltipTrigger
                render={
                  <button
                    type='button'
                    className={cn(
                      'text-xl leading-none font-semibold tabular-nums',
                      LATEST_TONES[latest.status],
                    )}
                  />
                }
              >
                {latest.status === 'unverified'
                  ? '—'
                  : rates.rate(latest.passAll)}
              </TooltipTrigger>
              <TooltipContent className='max-w-xs'>
                {latest.status === 'unverified'
                  ? t('agentEvals.latestNoScoreHint', {
                      time: format.dateTime(latest.startedAt),
                    })
                  : t('agentEvals.latestHint', {
                      time: format.dateTime(latest.startedAt),
                      minPass: latest.minPass,
                    })}
              </TooltipContent>
            </Tooltip>
          ) : null}
          {canRun && info ? (
            <div className={cn('flex self-stretch', latest && 'border-l pl-4')}>
              <Link
                className={cn(
                  buttonVariants({ variant: 'outline', size: 'sm' }),
                  'self-center border-primary/40 text-primary hover:bg-primary/10 hover:text-primary',
                )}
                to={`run?set=${encodeURIComponent(evalSet)}`}
              >
                <PlayIcon data-icon='inline-start' />
                {t('agentEvals.runSet')}
              </Link>
            </div>
          ) : null}
        </div>
      </header>
      {info ? (
        <>
          <EvalSetFacts
            info={info}
            place={place}
            casesTo={`cases/${encodeURIComponent(evalSet)}`}
            skillRow={false}
          />
        </>
      ) : null}
      {runs.length ? (
        <div className='flex flex-col gap-2'>
          <EvalRunsTable runs={runs} info={info} />
          {/* The card keeps to the latest few: the whole history opens in a drawer, a page at a time. */}
          {total > runs.length ? (
            <Link
              className='self-start text-sm text-muted-foreground hover:text-foreground'
              to={`history/${encodeURIComponent(evalSet)}`}
            >
              {t('agentEvals.showAllRuns', { count: total })}
            </Link>
          ) : null}
        </div>
      ) : (
        <p className='text-muted-foreground'>{t('agentEvals.notEvaluated')}</p>
      )}
    </section>
  );
}
