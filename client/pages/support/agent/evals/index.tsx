import { Progress } from '@base-ui/react/progress';
import { useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { PlayIcon } from 'lucide-react';
import {
  type ReactElement,
  type ReactNode,
  useCallback,
  useEffect,
  useState,
} from 'react';
import { Link, Outlet } from 'react-router';

import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '#components/ui/alert-dialog';
import { Button, buttonVariants } from '#components/ui/button';
import {
  Card,
  CardContent,
  CardAction,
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
import { Tooltip, TooltipContent, TooltipTrigger } from '#components/tooltip';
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
import { Hint } from '#components/hint';
import { Spinner } from '#components/ui/spinner';

/** What the run dialog (`/settings/agent-evals/run`) is given by the page behind it. */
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
 * Route `/settings/agent-evals`: how evaluations work, every eval set with what it checks and its results, set by set, and the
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
            // With every set queued or running there is none left to start: the button stays, dimmed.
            sets.length &&
            sets.every((set) =>
              jobs.jobs.some((job) => job.evalSet === set.evalSet),
            ) ? (
              <Button disabled title={t('agentEvals.runDialog.underWay')}>
                <PlayIcon data-icon='inline-start' />
                {t('agentEvals.run')}
              </Button>
            ) : (
              <Button nativeButton={false} render={<Link to='run' />}>
                <PlayIcon data-icon='inline-start' />
                {t('agentEvals.run')}
              </Button>
            )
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
                places={places}
                runs={history.get(set.evalSet)?.runs ?? []}
                total={history.get(set.evalSet)?.total ?? 0}
                canRun={canEvaluate}
                underWay={jobs.jobs.some((job) => job.evalSet === set.evalSet)}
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
  // Every one still to stop, the queued before the one running: stopped first, the running one would hand its batch
  // on to the next before that one's cancel arrived. One that ended meanwhile (404) is not a failure.
  const [cancellingAll, setCancellingAll] = useState(false);
  // What is asked about before it is stopped: one set by name, or every one (`ALL`). Stopping discards what an
  // evaluation has called so far, which is charged, so it is asked first.
  const [asking, setAsking] = useState<string | null>(null);
  const cancellable = jobs.filter((job) => job.state !== 'cancelling');
  const cancelAll = async () => {
    setCancellingAll(true);
    let failed = false;
    for (const job of [...cancellable].sort(
      (a, b) => Number(a.state !== 'queued') - Number(b.state !== 'queued'),
    )) {
      try {
        await api.request({
          path: `supportEvalJobs/${encodeURIComponent(job.evalSet)}/cancel`,
          method: 'POST',
        });
      } catch (failure: unknown) {
        if (statusOf(failure) !== 404) failed = true;
      }
    }
    toaster.show(
      failed
        ? { type: 'error', title: t('agentEvals.jobs.cancelFailed') }
        : { type: 'success', title: t('agentEvals.jobs.cancelledAll') },
    );
    setCancellingAll(false);
    onChanged();
  };
  return (
    // On the muted ground, so what is under way stands apart from the sets' white cards below it.
    <Card
      size='sm'
      className='bg-muted/50'
      aria-label={t('agentEvals.jobs.title')}
    >
      <CardHeader>
        <CardTitle>{t('agentEvals.jobs.title')}</CardTitle>
        <CardDescription>{t('agentEvals.jobs.description')}</CardDescription>
        {canEvaluate && cancellable.length > 1 ? (
          <CardAction>
            {/* Drawn as a set card's Run is, outlined, in red: the soft fill alone read as shorter than the
                buttons beside it. */}
            <Button
              variant='outline'
              size='sm'
              className='border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive'
              disabled={cancellingAll}
              onClick={() => setAsking(ALL)}
            >
              {t('agentEvals.jobs.cancelAll')}
            </Button>
          </CardAction>
        ) : null}
      </CardHeader>
      <CardContent className='flex flex-col gap-4'>
        {jobs.map((job) => (
          <JobRow
            key={job.id}
            job={job}
            action={
              canEvaluate && job.state !== 'cancelling' ? (
                <Button
                  variant='ghost'
                  size='xs'
                  className='h-auto p-0 text-destructive hover:bg-transparent hover:text-destructive/70 dark:hover:bg-transparent'
                  disabled={cancellingAll || cancelling === job.evalSet}
                  onClick={() => setAsking(job.evalSet)}
                >
                  {t('agentEvals.jobs.cancel')}
                </Button>
              ) : null
            }
          />
        ))}
      </CardContent>
      <AlertDialog
        open={asking !== null}
        onOpenChange={(open) => {
          if (!open) setAsking(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {asking === ALL
                ? t('agentEvals.jobs.confirmAllTitle', {
                    count: cancellable.length,
                  })
                : t('agentEvals.jobs.confirmTitle', { skill: asking ?? '' })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t('agentEvals.jobs.confirmDescription')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('agentEvals.jobs.keep')}</AlertDialogCancel>
            <AlertDialogAction
              variant='destructive'
              onClick={() => {
                const which = asking;
                setAsking(null);
                if (which === ALL) void cancelAll();
                else if (which) void cancel(which);
              }}
            >
              {asking === ALL
                ? t('agentEvals.jobs.cancelAll')
                : t('agentEvals.jobs.cancel')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

/** What the confirmation asks about when it is every evaluation under way. */
const ALL = '*';

/**
 * One evaluation under way on a single line with its bar under it: the set and what it runs on, and at the line's end
 * how far it is, its state and a way to cancel it. `TaskProgress` gave each its own lines for the count, who started
 * it and the button, which stacked several evaluations up the page.
 */
function JobRow({
  job,
  action,
}: {
  readonly job: EvalJob;
  readonly action: ReactNode;
}): ReactElement {
  const { t } = useTranslation();
  // By the skill the set evaluates, as its card is headed (a set is named for its skill).
  const label = job.evalSet;
  const state = t(`agentEvals.jobs.${job.state}`);
  const percent = job.total
    ? Math.min(100, Math.floor((job.done / job.total) * 100))
    : 0;
  const count = t('taskProgress.count', {
    defaultValue: '{{processed}} of {{total}}',
    processed: job.done,
    total: job.total,
  });
  return (
    <div className='flex flex-col gap-1.5'>
      <div className='flex flex-wrap items-center gap-x-3 gap-y-1 text-sm'>
        <span className='min-w-0 font-medium wrap-anywhere'>{label}</span>
        <span className='min-w-0 flex-1 text-xs text-muted-foreground'>
          {t('agentEvals.jobs.by', {
            model: job.model,
            runs: job.runs,
            name: job.startedBy?.name ?? '—',
          })}
        </span>
        <span className='text-xs text-muted-foreground tabular-nums'>
          {count}
        </span>
        <span
          className={cn(
            'text-xs',
            job.state === 'interrupted'
              ? 'text-destructive'
              : 'text-muted-foreground',
          )}
        >
          {state}
        </span>
        {action}
      </div>
      {job.state === 'interrupted' ? null : (
        <Progress.Root
          value={percent}
          aria-label={label}
          getAriaValueText={() => `${state}, ${count}, ${percent}%`}
        >
          <Progress.Track className='relative h-1 w-full overflow-hidden rounded-full bg-foreground/8'>
            {/* A queued one has an empty track: it has not started, and a faint full bar read as most of the way. */}
            <Progress.Indicator className='h-full bg-primary motion-safe:transition-[width] motion-safe:duration-500' />
          </Progress.Track>
        </Progress.Root>
      )}
    </div>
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
  places,
  runs,
  total,
  canRun = false,
  underWay = false,
}: {
  readonly evalSet: string;
  /** Null for a set this version no longer ships: only its results are left. */
  readonly info: EvalSetInfo | null;
  /** Where the skill it evaluates is in the skill library; absent when the library has no place for it. */
  readonly place?: SkillPlace;
  /** Every skill's place in the library, for the skills evaluated with it. */
  readonly places?: readonly SkillPlace[];
  /** The set's latest evaluations, as `GET /supportEvalRuns` answers them. */
  readonly runs: readonly EvalRunSummary[];
  /** How many evaluations the set has in all. */
  readonly total: number;
  /** Whoever may evaluate starts this set alone from its card; a set no longer shipped cannot be run. */
  readonly canRun?: boolean;
  /** Queued or running now: it cannot be started again until it ends. */
  readonly underWay?: boolean;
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
      {/* The skill on the left and the score with Run on the right, on one row at any width: wrapping put them under
          the skill on a phone, a row of their own. */}
      <header className='flex items-start justify-between gap-3 sm:gap-6'>
        {/* A set is one skill's: the skill is the card's heading, where the set's own name stood, which said the
            capability's over again. A set no longer shipped has only that name left. */}
        {info ? (
          <Hint
            text={info.skillHash}
            render={
              <h2 className='flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 py-1 text-base' />
            }
          >
            <EvalSetSkill info={info} place={place} places={places} />
          </Hint>
        ) : (
          <h2 className='min-w-0 flex-1 py-1 text-base font-medium'>
            {setName(evalSet)}
          </h2>
        )}
        <div className='flex shrink-0 items-center gap-3 sm:gap-4'>
          {latest ? (
            // What the number is, is its tooltip: no line under it, at the user's request.
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    variant='link'
                    className={cn(
                      // Drawn as the number it is: the Button's box, line and press taken off.
                      'h-auto rounded-sm border-0 p-0 hover:no-underline active:not-aria-[haspopup]:translate-y-0',
                      // Smaller on a phone, where it shares the row with the skill's name.
                      'text-base leading-none font-semibold tabular-nums sm:text-xl',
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
            <div
              className={cn(
                'flex self-stretch',
                latest && 'border-l pl-3 sm:pl-4',
              )}
            >
              {/* A set queued or running cannot be started again until it ends, as the server refuses: the button
                  stays, dimmed, turning and saying it is under way. */}
              {underWay ? (
                <Button
                  variant='outline'
                  size='sm'
                  className='self-center'
                  disabled
                  data-eval-under-way
                >
                  {/* The words say it is under way: the mark is not read out as a second Loading. */}
                  <Spinner data-icon='inline-start' aria-hidden='true' />
                  {t('agentEvals.runningSet')}
                </Button>
              ) : (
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
              )}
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
          <EvalRunsTable runs={runs} />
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
