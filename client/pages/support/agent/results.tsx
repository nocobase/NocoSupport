import { usePageBreadcrumb } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { cn } from 'cn';
import { type ReactElement, useEffect, useState } from 'react';
import {
  Outlet,
  useParams,
  useResolvedPath,
  useSearchParams,
} from 'react-router';

import { BackButton } from '#components/back-button';
import {
  AppliedFiltersBar,
  type FilterDimension,
  FilterMenu,
} from '#components/filter-menu';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { RouteChildPage } from '#components/route-child-page';
import { useListData } from '#hooks/use-list-data';

import { LoadError } from '../load-error.js';
import { settingsPage } from '../settings-layout.js';
import {
  AcceptanceCard,
  DirectCard,
  DoubtsCard,
  OverallCard,
} from './acceptance.js';
import {
  type ActionStats,
  CHANGEABLE,
  RESULT_ACTIONS,
  RESULT_CAPABILITIES,
  RESULT_PAGE_OF,
  RESULT_RUNS,
  RUN_SKILL,
  type ResultCapability,
  RUN_STATUSES,
  type RunStatus,
} from './results-types.js';
import { ReplyReviews } from './reviews.js';
import { AgentRunsTable } from './runs.js';

/** The card each page is opened from, whose name and description it takes where it has no words of its own. */
const CARD_OF = Object.fromEntries(
  Object.entries(RESULT_PAGE_OF).map(([card, page]) => [page, card]),
) as Record<ResultCapability, keyof typeof RESULT_PAGE_OF>;

/** The pages with a description of their own, which says what is taken back of their capability's work. */
const OWN_WORDS: ReadonlySet<ResultCapability> = new Set(['similar', 'triage']);

/** What came of a run that a capability's runs are narrowed by, the address's `result`: changed by a person or not. */
const RESULTS = ['changed', 'unchanged'] as const;
type RunResult = (typeof RESULTS)[number];

/**
 * What a look for the same problem found that its runs are narrowed by, the address's `group`: it put a ticket in a
 * group, was not sure of one, or found nothing.
 */
const GROUPINGS = ['grouped', 'doubted', 'nothing'] as const;
type RunGrouping = (typeof GROUPINGS)[number];

/** The status the address narrows a capability's runs to, if it names one. */
const statusOf = (search: URLSearchParams): RunStatus | undefined =>
  RUN_STATUSES.find((one) => one === search.get('status'));

/** The result the address narrows a capability's runs to, if it names one. */
const resultOf = (search: URLSearchParams): RunResult | undefined =>
  RESULTS.find((one) => one === search.get('result'));

/** What a look found that the address narrows its runs to, if it names one. */
/**
 * The skills a page's runs follow, where they follow more than one (the look's and the group descriptions it writes
 * again, the translation's of a message and of a reply): what its runs can be narrowed by, the address's `skill`.
 */
const skillsOf = (capability: ResultCapability): string[] => {
  const skills = [
    ...new Set(RESULT_RUNS[capability].map((kind) => RUN_SKILL[kind] ?? kind)),
  ];
  return skills.length > 1 ? skills : [];
};

/** The skill the address narrows a page's runs to, if it names one of the page's. */
const skillOf = (
  capability: ResultCapability,
  search: URLSearchParams,
): string | undefined =>
  skillsOf(capability).find((one) => one === search.get('skill'));

/** The automatic reply's modes its runs are narrowed by, the address's `mode`: a trial, or sent directly. */
const MODES = ['suggest', 'auto'] as const;
const modeOf = (search: URLSearchParams): (typeof MODES)[number] | undefined =>
  MODES.find((one) => one === search.get('mode'));

const groupingOf = (search: URLSearchParams): RunGrouping | undefined =>
  GROUPINGS.find((one) => one === search.get('group'));

/**
 * What a capability's runs on its page are narrowed by, as the lists' Filters menu has them: their status (the ones
 * that failed, as a rule, which the list otherwise holds among all the rest), what came of them (changed by a person
 * or not) and, for the look for the same problem, what it found. Each is kept in the address, so a narrowed list is what a link or Back returns to.
 */
function useRunFilters(capability: ResultCapability): {
  readonly dimensions: FilterDimension[];
  readonly clear: () => void;
} {
  const { t } = useTranslation();
  const [search, setSearch] = useSearchParams();
  const set = (name: string, value: string | null): void =>
    setSearch(
      (now) => {
        const then = new URLSearchParams(now);
        if (value) then.set(name, value);
        else then.delete(name);
        return then;
      },
      { replace: true },
    );
  return {
    dimensions: [
      {
        key: 'status',
        label: t('agentRuns.status'),
        options: RUN_STATUSES.map((one) => ({
          value: one,
          label: t(`agentRuns.statuses.${one}`),
        })),
        value: statusOf(search) ?? null,
        onChange: (value) => set('status', value),
      },
      // First after the status where a page has more than one: which skill a run followed, by the library's name.
      ...(skillsOf(capability).length
        ? [
            {
              key: 'skill',
              label: t('agentResults.skill'),
              options: skillsOf(capability).map((one) => ({
                value: one,
                label: one,
              })),
              value: skillOf(capability, search) ?? null,
              onChange: (value: string | null) => set('skill', value),
            },
          ]
        : []),
      // Whether a reply was a trial or sent directly, as its column says.
      ...(capability === 'customerAgent'
        ? [
            {
              key: 'mode',
              label: t('agentRuns.mode'),
              options: MODES.map((one) => ({
                value: one,
                label: t(`agentSettings.customerLevels.${one}`),
              })),
              value: modeOf(search) ?? null,
              onChange: (value: string | null) => set('mode', value),
            },
          ]
        : []),
      ...(capability === 'similar'
        ? [
            {
              key: 'group',
              label: t('agentResults.grouping'),
              options: GROUPINGS.map((one) => ({
                value: one,
                label: t(`agentResults.groupings.${one}`),
              })),
              value: groupingOf(search) ?? null,
              onChange: (value: string | null) => set('group', value),
            },
          ]
        : []),
      // Last, as what came of a run is the last thing said of it; only where a person can take something back.
      ...(CHANGEABLE.has(capability)
        ? [
            {
              key: 'result',
              // Not named Result: the table's column of that name says what a run did, and this is what a person did to it.
              label: t('agentResults.changes'),
              options: RESULTS.map((one) => ({
                value: one,
                label: t(`agentResults.results.${one}`),
              })),
              value: resultOf(search) ?? null,
              onChange: (value: string | null) => set('result', value),
            },
          ]
        : []),
    ],
    clear: () =>
      setSearch(
        (now) => {
          const then = new URLSearchParams(now);
          then.delete('status');
          then.delete('result');
          then.delete('group');
          then.delete('skill');
          then.delete('mode');
          return then;
        },
        { replace: true },
      ),
  };
}

/** The Filters menu of a capability's runs, at the end of the line the list is named on. */
function RunFilterMenu({
  capability,
}: {
  readonly capability: ResultCapability;
}): ReactElement {
  const { dimensions, clear } = useRunFilters(capability);
  return <FilterMenu dimensions={dimensions} onClear={clear} />;
}

/** The filters applied to a capability's runs, as chips over the list. */
function RunFiltersApplied({
  capability,
}: {
  readonly capability: ResultCapability;
}): ReactElement {
  const { dimensions } = useRunFilters(capability);
  // The page's own gap stands between its parts: the bar keeps none of the lift it has under a list's toolbar.
  return (
    <AppliedFiltersBar dimensions={dimensions} className='-mt-3 sm:-mt-3' />
  );
}

/**
 * A capability's runs, each saying in what came of it what a person made of it: what triage set that was taken back,
 * the group a look put a ticket in and the ticket taken out of it, the tickets a look was not sure of with their
 * answers. Narrowed to the runs a person corrected, it is where the capability was wrong, which is what its rules
 * are adjusted by and its eval cases made of.
 */
function CapabilityRuns({
  capability,
}: {
  readonly capability: ResultCapability;
}): ReactElement {
  const { t } = useTranslation();
  const [search] = useSearchParams();
  const status = statusOf(search);
  const result = CHANGEABLE.has(capability) ? resultOf(search) : undefined;
  const grouping = capability === 'similar' ? groupingOf(search) : undefined;
  const skill = skillOf(capability, search);
  const mode = capability === 'customerAgent' ? modeOf(search) : undefined;
  return (
    <AgentRunsTable
      // Another list, from its first page.
      key={`${status ?? ''}:${result ?? ''}:${grouping ?? ''}:${skill ?? ''}:${mode ?? ''}`}
      // The kinds of run that follow the chosen skill, or all of the page's.
      capabilities={RESULT_RUNS[capability].filter(
        (kind) => !skill || (RUN_SKILL[kind] ?? kind) === skill,
      )}
      status={status}
      changed={
        result === 'changed' ? true : result === 'unchanged' ? false : undefined
      }
      grouped={grouping === 'grouped'}
      doubted={grouping === 'doubted'}
      nothing={grouping === 'nothing'}
      mode={mode}
      empty={
        status || result || grouping || skill || mode
          ? t('agentResults.empty.filtered')
          : undefined
      }
    />
  );
}

/**
 * Route `/agent-settings/results/:capability`: one capability's runs, opened from its card, every card having one; it
 * took the place of a page of every run in the sidebar, which mixed them all. It covers Agent settings, whose form
 * keeps what was typed. Where people answer the capability's work, its figures head the page as cards; under them one
 * list, the capability's runs, each with what a person made of what it did. It is where someone reads how the
 * agent did and picks what to make an eval case of; it changes nothing. Read with the Agent settings' `read`, as its
 * endpoints check.
 */
export default function AgentResultsPage(): ReactElement {
  const { t } = useTranslation();
  const params = useParams();
  const capability = (RESULT_CAPABILITIES as readonly string[]).includes(
    params.capability ?? '',
  )
    ? (params.capability as ResultCapability)
    : null;
  const settings = useResolvedPath('../..', { relative: 'path' }).pathname;
  // Named as the way to it on the card is: the capability's runs, with its figures where it has them.
  const title = capability
    ? t('agentResults.pageTitle', {
        name: t(`agentSettings.${CARD_OF[capability]}`),
      })
    : t('agentResults.title');
  usePageBreadcrumb([
    { label: t('navigation.agentSettings'), to: settings },
    { label: title },
  ]);
  const [search] = useSearchParams();
  // The address the runs are narrowed to one mode by, from a card's counts: the rest of what narrows them kept.
  const withMode = (mode: (typeof MODES)[number]): string => {
    const then = new URLSearchParams(search);
    then.set('mode', mode);
    return `?${then.toString()}`;
  };
  const [reloadKey, setReloadKey] = useState(0);
  const stats = useListData<{ data: ActionStats[] }>('supportAgentStats');
  // Everything is read again when the page is come back to, in place of a button to press: what it lists changes
  // as tickets come in and people answer, elsewhere.
  const { reload: reloadStats } = stats;
  useEffect(() => {
    const again = () => {
      if (document.visibilityState !== 'visible') return;
      reloadStats();
      setReloadKey((key) => key + 1);
    };
    document.addEventListener('visibilitychange', again);
    return () => {
      document.removeEventListener('visibilitychange', again);
    };
  }, [reloadStats]);
  if (!capability)
    return (
      <RouteChildPage>
        <PageContainer className={settingsPage}>
          <PageHeader title={title} />
          <p className='text-sm text-muted-foreground'>
            {t('agentResults.unknown')}
          </p>
        </PageContainer>
      </RouteChildPage>
    );
  const rows = RESULT_ACTIONS[capability].flatMap((action) => {
    const row = stats.data?.data.find((one) => one.action === action);
    return row ? [row] : [];
  });
  const doubts =
    capability === 'similar'
      ? stats.data?.data.find((one) => one.action === 'maybeSame')
      : undefined;
  return (
    <RouteChildPage>
      <PageContainer className={settingsPage}>
        <PageHeader
          title={title}
          description={
            OWN_WORDS.has(capability)
              ? t(`agentResults.capabilities.${capability}.description`)
              : t(`agentSettings.${CARD_OF[capability]}Hint`)
          }
          wideDescription
          // Back to where it was opened from, Agent settings as a rule: the page is reached from a card there.
          back={<BackButton />}
        />
        <div className='flex flex-col gap-6'>
          {/* A capability nobody answers has no figures: its page is its runs. */}
          {!RESULT_ACTIONS[capability].length ? null : stats.error ? (
            <LoadError error={stats.error} onRetry={stats.reload} />
          ) : (
            // A card to a figure, side by side, and before them where the capability has more than one a card of
            // them counted together.
            <dl
              className={cn(
                'grid gap-4',
                rows.length > 1
                  ? 'sm:grid-cols-3'
                  : (doubts || capability === 'customerAgent') &&
                      'sm:grid-cols-2',
              )}
            >
              {rows.length > 1 ? <OverallCard rows={rows} /> : null}
              {/* The automatic reply's trial and its replies sent directly ask two things, how far its drafts were
                  used and how many of those it sent went wrong: two cards, each leading to its runs. */}
              {capability === 'customerAgent'
                ? rows.flatMap((row) => [
                    <AcceptanceCard
                      key={row.action}
                      row={row}
                      title={t('agentSettings.customerLevels.suggest')}
                      to={withMode('suggest')}
                    />,
                    <DirectCard key='direct' row={row} to={withMode('auto')} />,
                  ])
                : rows.map((row) => (
                    <AcceptanceCard key={row.action} row={row} />
                  ))}
              {/* What a look was not sure of is counted apart from what it grouped, in a card of its own. */}
              {doubts ? <DoubtsCard doubts={doubts} /> : null}
            </dl>
          )}
          {/* What the review after sending found of the replies the automatic reply sent, each one's score and its
              issues, before its runs: a poor one counts against sending directly, which the card's figures say. The
              sidebar had a page for them until they were listed here. Asked again when the page is come back to. */}
          {capability === 'customerAgent' ? (
            <section className='flex flex-col gap-3'>
              <h2 className='text-base font-medium'>
                {t('agentResults.reviews')}
              </h2>
              <ReplyReviews key={reloadKey} />
            </section>
          ) : null}
          {/* One list, named, with what narrows it at the line's end as the lists' Filters menu: a page of tabs
              held one kind of row to a tab, which said of a run in one place what it did and in another what a
              person made of it. */}
          <div className='flex flex-wrap items-center justify-between gap-x-4 gap-y-2'>
            <h2 className='text-base font-medium'>{t('agentResults.runs')}</h2>
            <RunFilterMenu capability={capability} />
          </div>
          <RunFiltersApplied capability={capability} />
          {/* Another key asks the list again when the page is come back to. */}
          <div key={reloadKey}>
            <CapabilityRuns capability={capability} />
          </div>
        </div>
        {/* How a run went, in a drawer over the page. */}
        <Outlet />
      </PageContainer>
    </RouteChildPage>
  );
}
