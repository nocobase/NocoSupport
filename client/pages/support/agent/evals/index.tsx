import { useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import {
  ArrowUpRightIcon,
  InfoIcon,
  ListChecksIcon,
  PlayIcon,
  RefreshCwIcon,
} from 'lucide-react';
import { type ReactElement, useCallback, useState } from 'react';
import { Link, Outlet } from 'react-router';

import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { StatusBadge } from '#components/status-badge';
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#components/ui/table';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '#components/ui/tooltip';
import { cn } from 'cn';
import { useListData } from '#hooks/use-list-data';

import { statusOf } from '../../errors.js';
import { LoadError } from '../../load-error.js';
import { DetailSkeleton } from '../../skeletons.js';
import { useTicketFormat } from '../../tickets/format.js';
import type { SkillPlace } from '../capability-facts.js';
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
    data: { evalSet: string; runs: EvalRunSummary[] }[];
  }>('supportEvalRuns', true);
  const catalog = useListData<{ data: EvalSetInfo[] }>('supportEvalSets', true);
  // Where each skill is in the skill library, so a set's card opens the skill it evaluates.
  const skills = useListData<{ data: SkillPlace[] }>('supportAgentSkills');
  const places = skills.data?.data ?? [];
  const { reload } = request;
  // An evaluation that ends leaves the list under way: its result is among the evaluations now.
  const jobs = useEvalJobs(reload);
  const reloadAll = jobs.reloadThenSettle;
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
                place={places.find((entry) => entry.slug === set.skill)}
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

/** How many evaluations a set lists before the rest are folded away. */
const RECENT_RUNS = 5;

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
}: {
  readonly evalSet: string;
  /** Null for a set this version no longer ships: only its results are left. */
  readonly info: EvalSetInfo | null;
  /** Where the skill it evaluates is in the skill library; absent when the library has no place for it. */
  readonly place?: SkillPlace;
  readonly runs: readonly EvalRunSummary[];
}): ReactElement {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const rates = useRateFormat();
  const setName = useEvalSetName();
  const skillVersion = useSkillVersionLabel();
  const environment = useEnvironmentLabel();
  const [showAll, setShowAll] = useState(false);
  const [latest] = runs;
  const shown = showAll ? runs : runs.slice(0, RECENT_RUNS);
  const texts = `agentEvals.setTexts.${evalSet}`;
  // The version alone, as written (`v6`): the label beside it or the column above it already says "skill".
  const version = (value: string | null) =>
    !value
      ? '—'
      : /^v\d+$/u.test(value)
        ? value
        : t('agentEvals.versionShipped');
  return (
    <section
      aria-label={setName(evalSet)}
      className='flex flex-col gap-4 rounded-xl bg-card p-4 text-sm ring-1 ring-foreground/10'
    >
      <header className='flex flex-wrap items-center justify-between gap-x-6 gap-y-3'>
        <h2 className='min-w-0 flex-1 text-base font-medium'>
          {setName(evalSet)}
        </h2>
        {latest ? (
          <span
            className={cn(
              'text-2xl leading-none font-semibold tabular-nums',
              LATEST_TONES[latest.status],
            )}
          >
            {latest.status === 'unverified' ? '—' : rates.rate(latest.passAll)}
          </span>
        ) : null}
      </header>
      {info ? (
        <>
          <dl className='grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-lg bg-muted/50 px-3 py-2'>
            <dt className='text-muted-foreground'>{t('agentEvals.skill')}</dt>
            <dd
              className='flex flex-wrap items-center gap-x-2'
              title={info.skillHash}
            >
              {place ? (
                <Link
                  to={`/skills/${place.skillId}`}
                  className='inline-flex items-center gap-0.5 font-medium hover:text-primary'
                >
                  {place.name}
                  <ArrowUpRightIcon
                    className='size-3 text-muted-foreground'
                    aria-hidden='true'
                  />
                </Link>
              ) : (
                <span className='font-medium'>{info.skill}</span>
              )}
              <span className='inline-flex items-center gap-1.5 tabular-nums'>
                {version(info.skillVersion)}
                <span className='text-xs text-muted-foreground'>
                  {t('agentEvals.latestSkill')}
                </span>
              </span>
            </dd>
            <dt className='text-muted-foreground'>{t('agentEvals.checks')}</dt>
            <dd>{t(`${texts}.checks`, { defaultValue: '—' })}</dd>
          </dl>
          <div className='flex flex-wrap items-center justify-between gap-x-4 gap-y-2'>
            <div className='flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground tabular-nums'>
              <span>{t('agentEvals.caseCount', { count: info.cases })}</span>
              <span aria-hidden>·</span>
              <span title={info.evalSetHash}>
                {t('agentEvals.hash', {
                  hash: info.evalSetHash.slice(0, 12),
                })}
              </span>
            </div>
            <Link
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
              to={`sets/${encodeURIComponent(evalSet)}`}
            >
              <ListChecksIcon data-icon='inline-start' />
              {t('agentEvals.viewCases')}
            </Link>
          </div>
        </>
      ) : null}
      {runs.length ? (
        <div className='flex flex-col gap-2'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('agentEvals.startedAt')}</TableHead>
                <TableHead>
                  <HeadHint
                    label={t('agentEvals.status')}
                    hint={t('agentEvals.gateHint', {
                      minPass: latest?.minPass,
                    })}
                  />
                </TableHead>
                <TableHead className='text-right'>
                  <HeadHint
                    label={t('agentEvals.attemptsHead')}
                    hint={t('agentEvals.attemptsHint')}
                  />
                </TableHead>
                <TableHead className='text-right'>
                  <HeadHint
                    label={t('agentEvals.passAll')}
                    hint={t('agentEvals.passAllHint')}
                  />
                </TableHead>
                <TableHead className='text-right'>
                  <HeadHint
                    label={t('agentEvals.passOnce')}
                    hint={t('agentEvals.passOnceHint')}
                  />
                </TableHead>
                <TableHead>{t('agentEvals.model')}</TableHead>
                <TableHead>{t('agentEvals.skill')}</TableHead>
                <TableHead>{t('agentEvals.environment')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((run) => {
                // Run with a skill other than the one a new evaluation would use: its rate is not today's skill's.
                const older =
                  info !== null &&
                  run.skillVersion !== null &&
                  run.skillVersion !== info.skillVersion;
                return (
                  <TableRow key={run.id}>
                    <TableCell>
                      <Link
                        className='font-medium tabular-nums hover:text-primary'
                        to={run.id}
                        title={format.fullDateTime(run.startedAt)}
                      >
                        {format.dateTime(run.startedAt)}
                      </Link>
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
                    <TableCell className='text-right text-muted-foreground tabular-nums'>
                      {run.runs}
                    </TableCell>
                    <TableCell className='text-right font-medium tabular-nums'>
                      {rates.rate(run.passAll)}
                    </TableCell>
                    <TableCell className='text-right text-muted-foreground tabular-nums'>
                      {rates.rate(run.passOnce)}
                    </TableCell>
                    <TableCell className='font-mono text-xs'>
                      {run.model ?? t('agentEvals.noModel')}
                    </TableCell>
                    <TableCell
                      className={older ? 'text-muted-foreground' : undefined}
                      title={skillVersion(run.skillVersion)}
                    >
                      {version(run.skillVersion)}
                      {older ? (
                        <span className='ml-1.5 text-xs'>
                          {t('agentEvals.olderSkill')}
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell className='text-muted-foreground'>
                      {environment(run)}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          {runs.length > RECENT_RUNS ? (
            <Button
              variant='ghost'
              size='sm'
              className='self-start text-muted-foreground'
              onClick={() => setShowAll((value) => !value)}
            >
              {showAll
                ? t('agentEvals.showFewerRuns')
                : t('agentEvals.showAllRuns', { count: runs.length })}
            </Button>
          ) : null}
        </div>
      ) : (
        <p className='text-muted-foreground'>{t('agentEvals.notEvaluated')}</p>
      )}
    </section>
  );
}

/** A column's name with what it means a pointer away, for a name too short to say it alone. */
function HeadHint({
  label,
  hint,
}: {
  readonly label: string;
  readonly hint: string;
}): ReactElement {
  return (
    <span className='inline-flex items-center gap-1'>
      {label}
      <Tooltip>
        <TooltipTrigger
          render={
            <button
              type='button'
              className='text-muted-foreground hover:text-foreground'
              aria-label={hint}
            />
          }
        >
          <InfoIcon aria-hidden className='size-3.5' />
        </TooltipTrigger>
        <TooltipContent className='max-w-xs'>{hint}</TooltipContent>
      </Tooltip>
    </span>
  );
}
