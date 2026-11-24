import { usePageBreadcrumb } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { ChevronRightIcon } from 'lucide-react';
import { Fragment, type ReactElement, type ReactNode } from 'react';
import { Link, Outlet, useParams, useResolvedPath } from 'react-router';

import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { RouteChildPage } from '#components/route-child-page';
import { Button } from '#components/ui/button';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '#components/ui/collapsible';
import { useListData } from '#hooks/use-list-data';
import { cn } from 'cn';

import { statusOf } from '../../errors.js';
import { LoadError } from '../../load-error.js';
import { DetailSkeleton } from '../../skeletons.js';
import { useTicketFormat } from '../../tickets/format.js';
import type { SkillPlace } from '../capability-facts.js';
import { EvalSetFacts } from './set-facts.js';
import {
  useEvalSetName,
  type EvalCaseState,
  type EvalSetDetail,
} from './types.js';

/** Where a case's short summary is read from, the first that holds text. */
const SUMMARY_PATHS = [
  ['title'],
  ['ticket', 'title'],
  ['instruction'],
  ['conversation', 0],
  ['state', 'title'],
  ['tickets', 0, 'title'],
] as const;

const SUMMARY_LENGTH = 160;

/**
 * Route `/agent-evals/sets/:evalSet`: what a set evaluates, case by case: a summary of each case's input with the
 * whole of it on demand, what is expected of it, and how it did in the set's latest evaluations
 * (`GET /supportEvalSets/:evalSet`). Read with the Agent settings' `read`, as the list is. The set's card opens the same
 * in a drawer over the list (`./set-drawer.tsx`); the skill it evaluates opens in a drawer over either.
 */
export default function EvalSetPage(): ReactElement {
  const { t } = useTranslation();
  const { evalSet = '' } = useParams();
  const setName = useEvalSetName();
  const list = useResolvedPath('../..', { relative: 'path' }).pathname;
  usePageBreadcrumb([
    { label: t('agentEvals.title'), to: list },
    { label: t('agentEvals.setPage.title', { set: setName(evalSet) }) },
  ]);
  return (
    <>
      <RouteChildPage>
        <EvalSetView evalSet={evalSet} />
      </RouteChildPage>
      <Outlet />
    </>
  );
}

/** A set's cases as its page shows them, on the page or in the drawer, where the drawer's close takes Back's place. */
export function EvalSetView({
  evalSet,
  className,
}: {
  readonly evalSet: string;
  /** The container's classes in a drawer. */
  readonly className?: string;
}): ReactElement {
  const { t } = useTranslation();
  const setName = useEvalSetName();
  const request = useListData<{ data: EvalSetDetail }>(
    `supportEvalSets/${encodeURIComponent(evalSet)}`,
  );
  const detail = request.data?.data;
  const list = useResolvedPath('../..', { relative: 'path' }).pathname;
  const title = t('agentEvals.setPage.title', { set: setName(evalSet) });
  return (
    <PageContainer className={className}>
      {request.error && !detail ? (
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
      ) : !detail ? (
        <DetailSkeleton />
      ) : (
        <EvalSetCases detail={detail} title={title} />
      )}
    </PageContainer>
  );
}

function EvalSetCases({
  detail,
  title,
}: {
  readonly detail: EvalSetDetail;
  readonly title: string;
}): ReactElement {
  const { t } = useTranslation();
  // Where the skill is in the skill library, so the page opens the skill it evaluates as the set's card does.
  const skills = useListData<{ data: SkillPlace[] }>('supportAgentSkills');
  const place = skills.data?.data.find((entry) => entry.slug === detail.skill);
  const shared = Object.keys(detail.shared).length > 0;
  return (
    <>
      <PageHeader title={title} />
      <div className='flex flex-col gap-6'>
        <div className='flex flex-col gap-2'>
          <EvalSetFacts
            info={detail}
            place={place}
            cases={
              <>
                <span aria-hidden className='text-muted-foreground'>
                  ·
                </span>
                <span className='font-mono text-xs text-muted-foreground'>
                  {detail.file}
                </span>
              </>
            }
          />
          {shared ? (
            <Json
              label={t('agentEvals.setPage.shared')}
              hint={t('agentEvals.setPage.sharedHint')}
              value={detail.shared}
            />
          ) : null}
        </div>
        <section
          aria-label={t('agentEvals.cases')}
          className='flex flex-col gap-3'
        >
          <header className='flex flex-wrap items-end justify-between gap-x-6 gap-y-2'>
            <div className='flex flex-col gap-0.5'>
              <h2 className='text-base font-medium'>{t('agentEvals.cases')}</h2>
              {detail.recentRuns.length ? (
                <p className='text-sm text-muted-foreground'>
                  {t('agentEvals.setPage.recentHint')}
                </p>
              ) : null}
            </div>
            {detail.recentRuns.length ? <Legend /> : null}
          </header>
          <ol className='flex flex-col divide-y rounded-xl bg-card text-sm ring-1 ring-foreground/10'>
            {detail.items.map((item, index) => (
              <li
                key={item.id}
                aria-label={item.id}
                className='flex flex-col gap-3 p-4'
              >
                <header className='flex flex-wrap items-center justify-between gap-2'>
                  <h3 className='flex items-baseline gap-2 font-medium'>
                    <span className='text-xs font-normal text-muted-foreground tabular-nums'>
                      {index + 1}
                    </span>
                    <span className='font-mono'>{item.id}</span>
                  </h3>
                  <Results detail={detail} results={item.results} />
                </header>
                <div className='grid gap-x-8 gap-y-4 md:grid-cols-2'>
                  <div className='flex min-w-0 flex-col gap-1'>
                    <h4 className='text-xs font-medium text-muted-foreground'>
                      {t('agentEvals.setPage.input')}
                    </h4>
                    <p className='break-words'>{summaryOf(item.input)}</p>
                    <Json value={item.input} />
                  </div>
                  <div className='flex min-w-0 flex-col gap-1'>
                    <h4 className='text-xs font-medium text-muted-foreground'>
                      {t('agentEvals.setPage.expect')}
                    </h4>
                    <Expectation expect={item.expect} />
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </>
  );
}

/** What each mark beside a case means. */
function Legend(): ReactElement {
  const { t } = useTranslation();
  const entries = [
    ['passed', t('agentEvals.attempts.passed')],
    ['failed', t('agentEvals.attempts.failed')],
    ['notRun', t('agentEvals.attempts.notRun')],
    ['absent', t('agentEvals.setPage.absent')],
  ] as const;
  return (
    <ul className='flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground'>
      {entries.map(([state, label]) => (
        <li key={state} className='inline-flex items-center gap-1.5'>
          <span
            aria-hidden
            className={cn('size-2.5 rounded-full', MARKS[state])}
          />
          {label}
        </li>
      ))}
    </ul>
  );
}

const MARKS: Readonly<Record<EvalCaseState | 'absent', string>> = {
  passed: 'bg-(--status-success)',
  failed: 'bg-destructive',
  notRun: 'bg-(--status-warning)',
  absent: 'border border-dashed border-muted-foreground/50',
};

/** This case in each of the latest evaluations, newest first, each mark linking to that evaluation. */
function Results({
  detail,
  results,
}: {
  readonly detail: EvalSetDetail;
  readonly results: readonly (EvalCaseState | null)[];
}): ReactElement {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const list = useResolvedPath('../..', { relative: 'path' }).pathname;
  if (!detail.recentRuns.length)
    return (
      <span className='text-xs text-muted-foreground'>
        {t('agentEvals.notEvaluated')}
      </span>
    );
  return (
    <span
      className='flex items-center gap-1.5'
      aria-label={t('agentEvals.setPage.recent')}
    >
      {detail.recentRuns.map((run, index) => {
        const state = results[index] ?? null;
        const label = t('agentEvals.setPage.result', {
          time: format.dateTime(run.startedAt),
          state: state
            ? t(`agentEvals.attempts.${state}`)
            : t('agentEvals.setPage.notInRun'),
        });
        return (
          <Link
            key={run.id}
            to={`${list}/${run.id}`}
            title={label}
            aria-label={label}
            className={cn(
              'size-3 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring',
              MARKS[state ?? 'absent'],
            )}
          />
        );
      })}
    </span>
  );
}

function Expectation({
  expect,
}: {
  readonly expect: Readonly<Record<string, unknown>>;
}): ReactElement {
  const { t } = useTranslation();
  const entries = Object.entries(expect);
  if (!entries.length)
    return (
      <p className='text-muted-foreground'>
        {t('agentEvals.setPage.noExpect')}
      </p>
    );
  return (
    <dl className='grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5'>
      {entries.map(([key, value]) => (
        <Fragment key={key}>
          <dt className='text-muted-foreground'>
            {t(`agentEvals.setPage.expectKeys.${key}`, { defaultValue: key })}
          </dt>
          <dd className='min-w-0 break-words'>
            <ExpectValue value={value} />
          </dd>
        </Fragment>
      ))}
    </dl>
  );
}

/**
 * One expectation as people read it: words in quotes, a list joined by the separator, and a list of alternatives (an
 * array inside the list, as `mustSay` holds) joined by "or". Anything else, such as a group of tickets, as JSON.
 */
function ExpectValue({ value }: { readonly value: unknown }): ReactNode {
  const { t } = useTranslation();
  const word = (item: unknown): string | null =>
    typeof item === 'string'
      ? `“${item}”`
      : typeof item === 'number'
        ? String(item)
        : typeof item === 'boolean'
          ? t(item ? 'agentEvals.setPage.yes' : 'agentEvals.setPage.no')
          : null;
  const single = word(value);
  if (single !== null) return single;
  if (Array.isArray(value)) {
    if (!value.length) return '—';
    const parts = value.map((item) =>
      Array.isArray(item) && item.every((one) => word(one) !== null)
        ? item.map(word).join(t('agentEvals.setPage.or'))
        : word(item),
    );
    if (parts.every((part) => part !== null))
      return parts.join(t('agentEvals.setPage.separator'));
  }
  return (
    <code className='block rounded bg-muted px-2 py-1 font-mono text-xs whitespace-pre-wrap'>
      {JSON.stringify(value)}
    </code>
  );
}

/** A value's whole JSON behind a disclosure. */
function Json({
  value,
  label,
  hint,
}: {
  readonly value: unknown;
  readonly label?: string;
  readonly hint?: string;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <Collapsible className='flex flex-col gap-1'>
      <CollapsibleTrigger className='group flex w-fit items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground'>
        <ChevronRightIcon className='size-3.5 transition-transform group-data-[panel-open]:rotate-90' />
        {label ?? t('agentEvals.setPage.showInput')}
      </CollapsibleTrigger>
      <CollapsibleContent className='flex flex-col gap-1'>
        {hint ? <p className='text-xs text-muted-foreground'>{hint}</p> : null}
        <pre className='max-h-96 overflow-auto rounded-md bg-muted p-3 font-mono text-xs whitespace-pre-wrap'>
          {JSON.stringify(value, null, 2)}
        </pre>
      </CollapsibleContent>
    </Collapsible>
  );
}

/** A line of the case's input: its title, its question or its first message, cut short. */
function summaryOf(input: Readonly<Record<string, unknown>>): string {
  for (const path of SUMMARY_PATHS) {
    let value: unknown = input;
    for (const step of path)
      value =
        value && typeof value === 'object'
          ? (value as Record<string | number, unknown>)[step]
          : undefined;
    if (typeof value === 'string' && value.trim()) return cut(value.trim());
    if (value && typeof value === 'object' && 'text' in value)
      return cut(String(value.text));
  }
  return cut(JSON.stringify(input));
}

function cut(text: string): string {
  return text.length > SUMMARY_LENGTH
    ? `${text.slice(0, SUMMARY_LENGTH - 1)}…`
    : text;
}
