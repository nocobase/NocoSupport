import { usePageBreadcrumb } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { ChevronRightIcon } from 'lucide-react';
import { Fragment, type ReactElement, type ReactNode } from 'react';
import { Link, Outlet, useParams, useResolvedPath } from 'react-router';

import { PageContainer } from '#components/page-container';
import { BackButton } from '#components/back-button';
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
import { settingsPage } from '../../settings-layout.js';
import { DetailSkeleton } from '../../skeletons.js';
import { useTicketFormat } from '../../tickets/format.js';
import type { SkillPlace } from '../capability-facts.js';
import { EvalSetFacts } from './set-facts.js';
import { SharedInput } from './shared-input.js';
import { type EvalCaseState, type EvalSetDetail } from './types.js';

/** Where a case's short summary is read from, the first that holds text. */
const SUMMARY_PATHS = [
  ['title'],
  ['ticket', 'title'],
  ['instruction'],
  ['conversation', 0],
  ['state', 'ticket', 'title'],
  ['theme'],
  ['tickets', 0, 'title'],
] as const;

const SUMMARY_LENGTH = 160;

/** Where the Evaluations page is, which an evaluation's own page stands under. */
const EVALS_PAGE = '/agent-evals';

/**
 * Route `/agent-evals/sets/:evalSet`: what a set evaluates, case by case: a summary of each case's input with the
 * whole of it on demand, what is expected of it, and how it did in the set's latest evaluations
 * (`GET /supportEvalSets/:evalSet`). Read with the Agent settings' `read`, as the list is. The set's card opens the same
 * in a drawer over the list (`./set-drawer.tsx`); the skill it evaluates opens in a drawer over either.
 */
export default function EvalSetPage(): ReactElement {
  const { t } = useTranslation();
  const { evalSet = '' } = useParams();
  const list = useResolvedPath('../..', { relative: 'path' }).pathname;
  usePageBreadcrumb([
    { label: t('agentEvals.title'), to: list },
    { label: t('agentEvals.setPage.title', { skill: evalSet }) },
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
  const request = useListData<{ data: EvalSetDetail }>(
    `supportEvalSets/${encodeURIComponent(evalSet)}`,
  );
  const detail = request.data?.data;
  // The Evaluations page by its address: the view also stands in a drawer over Agent settings, where two levels up
  // is not that page.
  const list = EVALS_PAGE;
  // By the skill it evaluates, as the set's card is headed, and not by a name of the set's own, which said the
  // capability's over again. A set is named for its skill (its file's name is the skill's slug), so the title is
  // known before the set is read.
  const title = t('agentEvals.setPage.title', { skill: evalSet });
  return (
    // On its own page it keeps to the settings pages' column, as the Evaluations page does; in a drawer the drawer
    // sets the width.
    <PageContainer className={className ?? settingsPage}>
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
        <EvalSetCases
          detail={detail}
          title={title}
          // Back on its own page; in a drawer, which closes, none.
          back={className ? undefined : <BackButton to={list} />}
        />
      )}
    </PageContainer>
  );
}

function EvalSetCases({
  detail,
  title,
  back,
}: {
  readonly detail: EvalSetDetail;
  readonly title: string;
  readonly back?: ReactNode;
}): ReactElement {
  const { t } = useTranslation();
  // Where the skill is in the skill library, so the page opens the skill it evaluates as the set's card does.
  const skills = useListData<{ data: SkillPlace[] }>('supportAgentSkills');
  const place = skills.data?.data.find((entry) => entry.slug === detail.skill);
  const shared = Object.keys(detail.shared).length > 0;
  return (
    <>
      <PageHeader back={back} title={title} />
      <div className='flex flex-col gap-6'>
        <div className='flex flex-col gap-2'>
          <EvalSetFacts info={detail} place={place} />
          {shared ? (
            <Json
              label={t('agentEvals.setPage.shared')}
              hint={t('agentEvals.setPage.sharedHint')}
              value={detail.shared}
            >
              <SharedInput shared={detail.shared} />
            </Json>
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
          <div className='overflow-hidden rounded-xl bg-card text-sm ring-1 ring-foreground/10'>
            <div
              aria-hidden
              className={cn(
                CASE_COLUMNS,
                'hidden border-b bg-muted/40 py-2 text-xs font-medium text-muted-foreground md:grid',
              )}
            >
              <span>#</span>
              <span className={CASE_BY_NUMBER}>{t('agentEvals.cases')}</span>
              <span>{t('agentEvals.setPage.expect')}</span>
              <span className='text-right'>
                {t('agentEvals.setPage.recent')}
              </span>
            </div>
            <ol className='divide-y'>
              {detail.items.map((item, index) => (
                <CaseRow
                  key={item.id}
                  detail={detail}
                  item={item}
                  number={index + 1}
                />
              ))}
            </ol>
          </div>
        </section>
      </div>
    </>
  );
}

/** The case list's columns: its number, its input, what is expected of it and its latest results. */
const CASE_COLUMNS =
  'grid grid-cols-[1rem_minmax(0,1fr)] gap-x-3 gap-y-2 px-4 md:grid-cols-[1rem_minmax(0,1fr)_minmax(0,1fr)_auto] md:gap-x-6';

/** A case stands close by its number: the wider gap is between a case, what is expected of it and its results. */
const CASE_BY_NUMBER = 'md:-ml-3';

/** One case on a line: its id over a summary of its input, named as that, what is expected of it, its latest results, and its whole input on demand. */
function CaseRow({
  detail,
  item,
  number,
}: {
  readonly detail: EvalSetDetail;
  readonly item: EvalSetDetail['items'][number];
  readonly number: number;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <li aria-label={item.id}>
      <Collapsible>
        <div className={cn(CASE_COLUMNS, 'items-start py-3')}>
          <span className='pt-px text-xs text-muted-foreground tabular-nums'>
            {number}
          </span>
          <div
            className={cn(
              CASE_BY_NUMBER,
              'flex min-w-0 flex-col gap-0.5 text-xs leading-5',
            )}
          >
            <span className='font-mono font-semibold break-words'>
              {item.id}
            </span>
            {/* The whole line opens the whole input, its name and its summary alike, so the case needs no line
                more for it. */}
            <CollapsibleTrigger
              aria-label={t('agentEvals.setPage.showInput')}
              title={t('agentEvals.setPage.showInput')}
              className='group flex items-baseline gap-2 text-left'
            >
              <span className='inline-flex shrink-0 items-center gap-0.5 self-start text-muted-foreground group-hover:text-foreground'>
                <ChevronRightIcon className='size-3.5 transition-transform group-data-[panel-open]:rotate-90' />
                {t('agentEvals.setPage.input')}
              </span>
              <span className='min-w-0 break-words group-hover:text-primary'>
                {summaryOf(item.input)}
              </span>
            </CollapsibleTrigger>
          </div>
          <div className='col-start-2 min-w-0 md:col-start-auto'>
            <Expectation expect={item.expect} />
          </div>
          <div className='col-start-2 md:col-start-auto md:justify-self-end md:pt-1'>
            <Results detail={detail} results={item.results} />
          </div>
        </div>
        <CollapsibleContent className='pr-4 pb-3 pl-11'>
          <pre className='max-h-96 overflow-auto rounded-md bg-muted p-3 font-mono text-xs whitespace-pre-wrap'>
            {JSON.stringify(item.input, null, 2)}
          </pre>
        </CollapsibleContent>
      </Collapsible>
    </li>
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
  // The Evaluations page by its address: the view also stands in a drawer over Agent settings, where two levels up
  // is not that page.
  const list = EVALS_PAGE;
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
    <dl className='grid grid-cols-[auto_1fr] items-baseline gap-x-3 gap-y-1.5'>
      {entries.map(([key, value]) => (
        <Fragment key={key}>
          <dt className='text-xs whitespace-nowrap text-muted-foreground'>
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
 * One expectation as people read it: each word as a tag, a list as tags side by side, and a list of alternatives (an
 * array inside the list, as `mustSay` holds) as tags joined by "or". A yes or no reads as a word. Anything else, such as
 * a group of tickets, as JSON.
 */
function ExpectValue({ value }: { readonly value: unknown }): ReactNode {
  const { t } = useTranslation();
  const plain = (item: unknown): item is string | number =>
    typeof item === 'string' || typeof item === 'number';
  if (typeof value === 'boolean')
    return t(value ? 'agentEvals.setPage.yes' : 'agentEvals.setPage.no');
  // An expectation of its own parts, such as a next step's summary: its parts as the case's are read, set in.
  if (value && typeof value === 'object' && !Array.isArray(value))
    return (
      <div className='border-l pl-3'>
        <Expectation expect={value as Record<string, unknown>} />
      </div>
    );
  if (plain(value)) return <Word>{value}</Word>;
  if (Array.isArray(value)) {
    if (!value.length) return '—';
    const parts = value.map((item) =>
      plain(item)
        ? [item]
        : Array.isArray(item) && item.every(plain)
          ? item
          : null,
    );
    if (parts.every((part) => part !== null))
      return (
        <span className='flex flex-wrap items-center gap-1'>
          {parts.map((alternatives) => (
            <span
              key={alternatives.join('|')}
              className='inline-flex flex-wrap items-center gap-1'
            >
              {alternatives.map((word, at) => (
                <Fragment key={String(word)}>
                  {at ? (
                    <span className='text-xs text-muted-foreground'>
                      {t('agentEvals.setPage.or').trim()}
                    </span>
                  ) : null}
                  <Word>{word}</Word>
                </Fragment>
              ))}
            </span>
          ))}
        </span>
      );
  }
  return (
    <code className='block rounded bg-muted px-2 py-1 font-mono text-xs whitespace-pre-wrap'>
      {JSON.stringify(value)}
    </code>
  );
}

/** A word an expectation names, as a tag. */
function Word({ children }: { readonly children: ReactNode }): ReactElement {
  return (
    <span className='rounded bg-muted px-1.5 py-0.5 font-mono text-xs break-all'>
      {children}
    </span>
  );
}

/** A value's whole JSON behind a disclosure, or what is given in its place to read it by. */
function Json({
  value,
  label,
  hint,
  children,
}: {
  readonly value: unknown;
  readonly label?: string;
  readonly hint?: string;
  readonly children?: ReactNode;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <Collapsible className='flex flex-col gap-1'>
      <CollapsibleTrigger className='group flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground'>
        <ChevronRightIcon className='size-4 transition-transform group-data-[panel-open]:rotate-90' />
        {label ?? t('agentEvals.setPage.showInput')}
      </CollapsibleTrigger>
      <CollapsibleContent className='flex flex-col gap-2 pt-1'>
        {hint ? <p className='text-sm text-muted-foreground'>{hint}</p> : null}
        {children ?? (
          <pre className='max-h-96 overflow-auto rounded-md bg-muted p-3 font-mono text-xs whitespace-pre-wrap'>
            {JSON.stringify(value, null, 2)}
          </pre>
        )}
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
