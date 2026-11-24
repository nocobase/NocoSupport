import { usePageBreadcrumb } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { TriangleAlertIcon } from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';
import { Link, useParams, useResolvedPath } from 'react-router';

import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { RouteChildPage } from '#components/route-child-page';
import { StatusBadge } from '#components/status-badge';
import { Alert, AlertDescription, AlertTitle } from '#components/ui/alert';
import { Button } from '#components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#components/ui/table';
import { cn } from 'cn';

import { statusOf } from '../../errors.js';
import { LoadError } from '../../load-error.js';
import { DetailSkeleton } from '../../skeletons.js';
import { useTicketFormat } from '../../tickets/format.js';
import { useEvalRun, type EvalRunRequest } from './run-request.js';
import {
  STATUS_TONES,
  useEnvironmentLabel,
  useRateFormat,
  useSkillVersionLabel,
  type EvalAttempt,
  type EvalRunDetail,
} from './types.js';

/**
 * Route `/agent-evals/:runId`: one evaluation, every case's attempts and problems, and how it compares with the one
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
    <PageContainer className={className}>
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
        <EvalRun run={run} title={title} />
      )}
    </PageContainer>
  );
}

function EvalRun({
  run,
  title,
}: {
  readonly run: EvalRunDetail;
  readonly title: string;
}): ReactElement {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const rates = useRateFormat();
  const skillVersion = useSkillVersionLabel();
  const environment = useEnvironmentLabel();
  const short = (value: string | null) => (value ? value.slice(0, 12) : '—');
  return (
    <div className='flex flex-col gap-6'>
      <PageHeader
        title={title}
        titleBadge={
          <StatusBadge tone={STATUS_TONES[run.status]} size='sm'>
            {t(`agentEvals.statuses.${run.status}`)}
          </StatusBadge>
        }
        description={
          run.status === 'unverified'
            ? t(
                run.failureCode === 'NO_MODEL'
                  ? 'agentEvals.unverifiedNoModel'
                  : 'agentEvals.unverified',
              )
            : t('agentEvals.gate', {
                passAll: rates.rate(run.passAll),
                minPass: run.minPass,
              })
        }
      />
      <dl className='grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-4'>
        <Fact
          label={t('agentEvals.passAll')}
          hint={t('agentEvals.passAllHint')}
        >
          {rates.rate(run.passAll)}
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
          {run.model ?? t('agentEvals.noModel')}
        </Fact>
        <Fact label={t('agentEvals.skill')}>
          {skillVersion(run.skillVersion)}
          <span className='block font-mono text-xs text-muted-foreground'>
            {short(run.skillHash)}
          </span>
        </Fact>
        <Fact label={t('agentEvals.evalSetHash')}>
          <span className='font-mono'>{short(run.evalSetHash)}</span>
        </Fact>
        <Fact label={t('agentEvals.environment')}>{environment(run)}</Fact>
        <Fact label={t('agentEvals.sourceCommit')}>
          <span className='font-mono'>{short(run.sourceCommit)}</span>
        </Fact>
        <Fact label={t('agentEvals.startedAt')}>
          {format.dateTime(run.startedAt)}
        </Fact>
        <Fact label={t('agentEvals.finishedAt')}>
          {format.dateTime(run.finishedAt)}
        </Fact>
      </dl>
      <Comparison run={run} />
      <section className='flex flex-col gap-2'>
        <h2 className='font-medium'>{t('agentEvals.cases')}</h2>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('agentEvals.case')}</TableHead>
              {Array.from({ length: run.runs }, (_, index) => (
                <TableHead key={index}>
                  {t('agentEvals.attempt', { number: index + 1 })}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {run.outcomes.map((outcome) => (
              <TableRow key={outcome.id}>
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
    <div className='flex flex-col gap-0.5'>
      <dt
        className={cn('text-xs text-muted-foreground', hint && 'cursor-help')}
        title={hint}
      >
        {label}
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
  return (
    <section className='flex flex-col gap-3'>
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
      {comparison.comparable ? null : (
        <Alert>
          <TriangleAlertIcon />
          <AlertTitle>{t('agentEvals.notComparable')}</AlertTitle>
          <AlertDescription>
            {t('agentEvals.differs', {
              fields: comparison.differences
                .map((field) => t(`agentEvals.differences.${field}`))
                .join(t('agentEvals.listSeparator')),
            })}
          </AlertDescription>
        </Alert>
      )}
      <dl className='grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-4'>
        <Fact label={t('agentEvals.passAllChange')}>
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
    </section>
  );
}
