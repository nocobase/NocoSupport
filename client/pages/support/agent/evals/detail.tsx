import { usePageBreadcrumb } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { InfoIcon, TriangleAlertIcon } from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';
import { Link, useParams, useResolvedPath } from 'react-router';

import { BackButton } from '#components/back-button';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { RouteChildPage } from '#components/route-child-page';
import { StatusBadge } from '#components/status-badge';
import { Button } from '#components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#components/ui/table';
import { Tooltip, TooltipContent, TooltipTrigger } from '#components/tooltip';

import { statusOf } from '../../errors.js';
import { LoadError } from '../../load-error.js';
import { settingsPage } from '../../settings-layout.js';
import { DetailSkeleton } from '../../skeletons.js';
import { useTicketFormat } from '../../tickets/format.js';
import { useEvalRun, type EvalRunRequest } from './run-request.js';
import {
  IDENTIFIER_TAG,
  STATUS_TONES,
  useEnvironmentLabel,
  useRateFormat,
  useVersionLabel,
  type EvalAttempt,
  type EvalRunDetail,
} from './types.js';
import { Hint } from '#components/hint';

/**
 * Route `/settings/agent-evals/:runId`: one evaluation, every case's attempts and problems, and how it compares with the one
 * before. The list opens the same in a drawer over it (`./run-drawer.tsx`).
 */
export default function AgentEvalPage(): ReactElement {
  const { t } = useTranslation();
  const { runId = '' } = useParams();
  const list = useResolvedPath('..', { relative: 'path' }).pathname;
  const evaluation = useEvalRun(runId);
  // Kept while loading and on a failure, so the way back to the list is always there.
  usePageBreadcrumb([
    { label: t('agentEvals.title'), to: list },
    { label: evaluation.title },
  ]);
  return (
    <RouteChildPage>
      <EvalRunView evaluation={evaluation} />
    </RouteChildPage>
  );
}

/** An evaluation as its page shows it, on the page or in the drawer, where the drawer's close takes Back's place. */
export function EvalRunView({
  evaluation: { request, title },
  className,
}: {
  readonly evaluation: EvalRunRequest;
  /** The container's classes in a drawer. */
  readonly className?: string;
}): ReactElement {
  const { t } = useTranslation();
  const run = request.data?.data;
  const list = useResolvedPath('..', { relative: 'path' }).pathname;
  return (
    // On its own page it keeps to the settings pages' column, as the Evaluations page does; in a drawer the drawer
    // sets the width.
    <PageContainer className={className ?? settingsPage}>
      {request.error && !run ? (
        <LoadError
          error={request.error}
          notFound={statusOf(request.error) === 404}
          onRetry={request.reload}
          notFoundAction={
            className ? undefined : (
              <Button
                variant='outline'
                size='sm'
                nativeButton={false}
                render={<Link replace to={list} />}
              >
                {t('navigation.back')}
              </Button>
            )
          }
        />
      ) : !run ? (
        <DetailSkeleton />
      ) : (
        <EvalRun
          run={run}
          title={title}
          // Back on its own page; in a drawer, which closes, none.
          back={className ? undefined : <BackButton to={list} />}
        />
      )}
    </PageContainer>
  );
}

function EvalRun({
  run,
  title,
  back,
}: {
  readonly run: EvalRunDetail;
  readonly title: string;
  readonly back?: ReactNode;
}): ReactElement {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const rates = useRateFormat();
  const version = useVersionLabel();
  const environment = useEnvironmentLabel();
  const short = (value: string | null) => (value ? value.slice(0, 12) : '—');
  const { i18n } = useTranslation();
  // The time of day alone, as the language writes it.
  const timeOf = (iso: string) =>
    new Date(iso).toLocaleTimeString(i18n.language, {
      hour: 'numeric',
      minute: '2-digit',
    });
  return (
    <div className='flex flex-col gap-6'>
      <PageHeader
        back={back}
        title={title}
        titleBadge={
          <StatusBadge tone={STATUS_TONES[run.status]} size='sm'>
            {t(`agentEvals.statuses.${run.status}`)}
          </StatusBadge>
        }
        // Only an evaluation with no score says why under its title; a scored one's rates stand just below it, and
        // the gate is the result column's hint.
        description={
          run.status === 'unverified'
            ? t(
                run.failureCode === 'NO_MODEL'
                  ? 'agentEvals.unverifiedNoModel'
                  : 'agentEvals.unverified',
              )
            : undefined
        }
      />
      {/* Its columns are not even, the last widest, where a model's name, a time or a case's id runs long; the
          comparison has the same, so the two blocks' columns line up. */}
      {/* As the comparison under it is drawn: a heading, then one grey block of named figures, four to a row, its skill
          version and set hash drawn as the tags a set's table draws them as. */}
      <section className='flex flex-col gap-2'>
        <h2 className='font-medium'>{t('agentEvals.overview')}</h2>
        <dl className='grid grid-cols-1 gap-x-6 gap-y-2 rounded-lg bg-muted/50 px-3 py-2.5 text-sm sm:grid-cols-2 sm:gap-y-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,3fr)_minmax(0,4fr)_minmax(0,5fr)]'>
          <Fact
            label={t('agentEvals.passRate')}
            hint={t('agentEvals.passAllHint', { minPass: run.minPass })}
          >
            <span className='font-medium'>{rates.rate(run.passAll)}</span>
          </Fact>
          <Fact
            label={t('agentEvals.passOnce')}
            hint={t('agentEvals.passOnceHint')}
          >
            {rates.rate(run.passOnce)}
          </Fact>
          <Fact label={t('agentEvals.size')}>
            {t('agentEvals.sizeValue', { cases: run.cases, runs: run.runs })}
          </Fact>
          <Fact label={t('agentEvals.model')}>
            <span className='font-mono text-xs'>
              {run.model ?? t('agentEvals.noModel')}
            </span>
          </Fact>
          <Fact label={t('agentEvals.skill')}>
            <Hint
              text={run.skillHash ?? undefined}
              render={<span className={IDENTIFIER_TAG} />}
            >
              {/* As a set's table writes it (`v6`), the label already saying it is the skill's. */}
              {version(run.skillVersion)}
            </Hint>
          </Fact>
          <Fact label={t('agentEvals.evalSetHash')}>
            <Hint
              text={run.evalSetHash ?? undefined}
              render={<span className={IDENTIFIER_TAG} />}
            >
              {short(run.evalSetHash)}
            </Hint>
          </Fact>
          <Fact label={t('agentEvals.environment')}>{environment(run)}</Fact>
          <Fact label={t('agentEvals.time')}>
            {/* An evaluation that started and ended on one day names the day once. */}
            {format.date(run.startedAt) === format.date(run.finishedAt)
              ? t('agentEvals.timeValue', {
                  start: format.dateTime(run.startedAt),
                  end: timeOf(run.finishedAt),
                })
              : t('agentEvals.timeValue', {
                  start: format.dateTime(run.startedAt),
                  end: format.dateTime(run.finishedAt),
                })}
          </Fact>
        </dl>
      </section>
      <Comparison run={run} />
      <section className='flex flex-col gap-2'>
        {/* Named for what it shows, each case's result attempt by attempt, where it said Cases over a column of the
            same name; the cases are numbered as on the set's page. */}
        {/* With how many of its cases passed every attempt beside it, small, as the comparison's heading has its
            date: the count the rows below are read against. */}
        <h2 className='font-medium'>
          {t('agentEvals.caseResults')}{' '}
          <span className='text-sm font-normal text-muted-foreground'>
            {t('agentEvals.caseResultsCount', {
              passed: run.outcomes.filter(
                (outcome) => outcome.passed === outcome.runs,
              ).length,
              total: run.outcomes.length,
            })}
          </span>
        </h2>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className='w-8 text-muted-foreground'>#</TableHead>
              <TableHead>{t('agentEvals.case')}</TableHead>
              {Array.from({ length: run.runs }, (_, index) => (
                <TableHead key={index}>
                  {t('agentEvals.attempt', { number: index + 1 })}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {run.outcomes.map((outcome, index) => (
              <TableRow key={outcome.id}>
                <TableCell className='w-8 align-top text-muted-foreground tabular-nums'>
                  {index + 1}
                </TableCell>
                <TableCell className='align-top font-medium'>
                  {outcome.id}
                </TableCell>
                {outcome.attempts.map((attempt) => (
                  <TableCell key={attempt.attempt} className='align-top'>
                    <Attempt attempt={attempt} />
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>
    </div>
  );
}

function Fact({
  label,
  hint,
  children,
}: {
  readonly label: string;
  /** What the name means, a pointer away: for the two rates, the one place the single-attempt rate is read. */
  readonly hint?: string;
  readonly children: ReactNode;
}): ReactElement {
  return (
    // On a phone the name beside its value, a row each, as a card's facts read elsewhere; above it from sm up.
    <div className='grid grid-cols-[6.5rem_minmax(0,1fr)] items-baseline gap-x-3 sm:flex sm:flex-col sm:gap-0.5'>
      <dt className='text-sm text-muted-foreground sm:text-xs'>
        {/* What the name means, behind a mark beside it. The name and the mark together are what is pointed at, and
            it opens at once: the mark alone was a small target behind the default delay. */}
        {hint ? (
          <Tooltip>
            <TooltipTrigger
              delay={0}
              render={
                // Drawn as the name it is: the Button's box, colour, line, weight and press taken off.
                <Button
                  variant='link'
                  className='h-auto cursor-help gap-1 rounded-sm border-0 p-0 font-normal whitespace-normal text-inherit hover:text-foreground hover:no-underline active:not-aria-[haspopup]:translate-y-0 sm:text-xs'
                  aria-description={hint}
                />
              }
            >
              {label}
              <InfoIcon aria-hidden className='size-3.5' />
            </TooltipTrigger>
            <TooltipContent className='max-w-xs'>{hint}</TooltipContent>
          </Tooltip>
        ) : (
          label
        )}
      </dt>
      <dd className='tabular-nums'>{children}</dd>
    </div>
  );
}

function Attempt({ attempt }: { readonly attempt: EvalAttempt }): ReactElement {
  const { t } = useTranslation();
  if (attempt.notRun)
    return (
      <StatusBadge tone='neutral' size='sm'>
        {t('agentEvals.attempts.notRun')}
      </StatusBadge>
    );
  if (!attempt.problems.length)
    return (
      <StatusBadge tone='success' size='sm'>
        {t('agentEvals.attempts.passed')}
      </StatusBadge>
    );
  return (
    <div className='flex w-56 flex-col gap-1'>
      <StatusBadge tone='danger' size='sm' className='self-start'>
        {t('agentEvals.attempts.failed')}
      </StatusBadge>
      <ul className='flex flex-col gap-0.5 text-xs whitespace-normal text-muted-foreground'>
        {attempt.problems.map((problem) => (
          <li key={problem}>{problem}</li>
        ))}
      </ul>
    </div>
  );
}

function Comparison({ run }: { readonly run: EvalRunDetail }): ReactElement {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const rates = useRateFormat();
  const comparison = run.comparison;
  if (!comparison)
    return (
      <section className='flex flex-col gap-2'>
        <h2 className='font-medium'>{t('agentEvals.comparison')}</h2>
        <p className='text-sm text-muted-foreground'>{t('agentEvals.first')}</p>
      </section>
    );
  const cases = (ids: readonly string[]) =>
    ids.length ? ids.join(', ') : t('agentEvals.none');
  // One block: what it is compared with on its heading, then on one grey ground whether the two compare and the four
  // changes, so the warning reads as part of the comparison rather than a card of its own above it.
  return (
    <section className='flex flex-col gap-2'>
      <h2 className='font-medium'>
        {t('agentEvals.comparison')}{' '}
        <Link
          className='text-sm font-normal text-muted-foreground hover:text-primary'
          to={`../${comparison.previous.id}`}
          relative='path'
        >
          {t('agentEvals.previous', {
            time: format.dateTime(comparison.previous.startedAt),
          })}
        </Link>
      </h2>
      <div className='overflow-hidden rounded-lg bg-muted/50 text-sm'>
        {comparison.comparable ? null : (
          // A thin strip across the block's top, on the warning's own pale ground and in small type: a caveat on the
          // figures under it, not a second heading competing with them.
          <p className='flex items-start gap-1.5 bg-(--status-warning-background) px-3 py-1.5 text-xs text-(--status-warning)'>
            <TriangleAlertIcon
              aria-hidden
              className='mt-px size-3.5 shrink-0'
            />
            {/* One sentence: what changed, then what that means for the figures below. */}
            <span>
              {t('agentEvals.differs', {
                fields: comparison.differences
                  .map((field) => t(`agentEvals.differences.${field}`))
                  .join(t('agentEvals.listSeparator')),
              })}
            </span>
          </p>
        )}
        <dl className='grid grid-cols-1 gap-x-6 gap-y-2 px-3 py-2.5 sm:grid-cols-2 sm:gap-y-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,3fr)_minmax(0,4fr)_minmax(0,5fr)]'>
          <Fact label={t('agentEvals.passRate')}>
            {rates.change(comparison.passAllChange)}
          </Fact>
          <Fact label={t('agentEvals.passOnceChange')}>
            {rates.change(comparison.passOnceChange)}
          </Fact>
          <Fact label={t('agentEvals.newlyFailing')}>
            {cases(comparison.newlyFailing)}
          </Fact>
          <Fact label={t('agentEvals.fixed')}>{cases(comparison.fixed)}</Fact>
        </dl>
      </div>
    </section>
  );
}
