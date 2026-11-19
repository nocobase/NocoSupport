import { usePageBreadcrumb } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { ChevronRightIcon } from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';
import { Link, useParams, useResolvedPath } from 'react-router';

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
import {
  useEvalSetName,
  useSkillVersionLabel,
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
 * (`GET /supportEvalSets/:evalSet`). Read with the Agent settings' `read`, as the list is.
 */
export default function EvalSetPage(): ReactElement {
  const { t } = useTranslation();
  const { evalSet = '' } = useParams();
  const setName = useEvalSetName();
  const request = useListData<{ data: EvalSetDetail }>(
    `supportEvalSets/${encodeURIComponent(evalSet)}`,
  );
  const detail = request.data?.data;
  const list = useResolvedPath('../..', { relative: 'path' }).pathname;
  const title = t('agentEvals.setPage.title', { set: setName(evalSet) });
  usePageBreadcrumb([
    { label: t('agentEvals.title'), to: list },
    { label: title },
  ]);
  return (
    <RouteChildPage>
      <PageContainer>
        {request.error && !detail ? (
          <LoadError
            error={request.error}
            notFound={statusOf(request.error) === 404}
            onRetry={request.reload}
            notFoundAction={
              <Button
                variant='outline'
                size='sm'
                nativeButton={false}
                render={<Link replace to={list} />}
              >
                {t('navigation.back')}
              </Button>
            }
          />
        ) : !detail ? (
          <DetailSkeleton />
        ) : (
          <EvalSetCases detail={detail} title={title} />
        )}
      </PageContainer>
    </RouteChildPage>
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
  const skillVersion = useSkillVersionLabel();
  const texts = `agentEvals.setTexts.${detail.evalSet}`;
  const shared = Object.keys(detail.shared).length > 0;
  return (
    <>
      <PageHeader
        title={title}
        description={t(`${texts}.capability`, { defaultValue: '' })}
      />
      <div className='flex flex-col gap-6'>
        <section className='flex flex-col gap-2 rounded-lg border p-4 text-sm'>
          <p>
            <span className='text-muted-foreground'>
              {t('agentEvals.checks')}:{' '}
            </span>
            {t(`${texts}.checks`, { defaultValue: '—' })}
          </p>
          <p className='flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground tabular-nums'>
            <span>{t('agentEvals.caseCount', { count: detail.cases })}</span>
            <span>{detail.file}</span>
            <span title={detail.evalSetHash}>
              {t('agentEvals.hash', { hash: detail.evalSetHash.slice(0, 12) })}
            </span>
            <span title={detail.skillHash}>
              {t('agentEvals.skillNow', {
                version: skillVersion(detail.skillVersion),
              })}
            </span>
          </p>
          {shared ? (
            <Json
              label={t('agentEvals.setPage.shared')}
              hint={t('agentEvals.setPage.sharedHint')}
              value={detail.shared}
            />
          ) : null}
        </section>
        <RecentLegend detail={detail} />
        <ol className='flex flex-col gap-3'>
          {detail.items.map((item) => (
            <li
              key={item.id}
              aria-label={item.id}
              className='flex flex-col gap-3 rounded-lg border p-4'
            >
              <header className='flex flex-wrap items-center justify-between gap-2'>
                <h2 className='font-mono text-sm font-medium'>{item.id}</h2>
                <Results detail={detail} results={item.results} />
              </header>
              <div className='grid gap-4 text-sm md:grid-cols-2'>
                <div className='flex min-w-0 flex-col gap-1'>
                  <h3 className='text-xs font-medium text-muted-foreground'>
                    {t('agentEvals.setPage.input')}
                  </h3>
                  <p className='break-words'>{summaryOf(item.input)}</p>
                  <Json value={item.input} />
                </div>
                <div className='flex min-w-0 flex-col gap-1'>
                  <h3 className='text-xs font-medium text-muted-foreground'>
                    {t('agentEvals.setPage.expect')}
                  </h3>
                  <Expectation expect={item.expect} />
                </div>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </>
  );
}

/** The latest evaluations the marks stand for, newest first. */
function RecentLegend({
  detail,
}: {
  readonly detail: EvalSetDetail;
}): ReactElement | null {
  const { t } = useTranslation();
  if (!detail.recentRuns.length) return null;
  return (
    <p className='text-sm text-muted-foreground'>
      {t('agentEvals.setPage.recentHint')}
    </p>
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
    <dl className='flex flex-col gap-1.5'>
      {entries.map(([key, value]) => (
        <div key={key} className='flex flex-col gap-0.5'>
          <dt className='text-xs text-muted-foreground'>
            {t(`agentEvals.setPage.expectKeys.${key}`, { defaultValue: key })}
          </dt>
          <dd className='break-words'>
            <ExpectValue value={value} />
          </dd>
        </div>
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
