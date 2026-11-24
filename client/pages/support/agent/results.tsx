import { usePageBreadcrumb } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ColumnDef } from '@tanstack/react-table';
import { cn } from 'cn';
import { CircleHelpIcon, HistoryIcon, LayersIcon } from 'lucide-react';
import { type ReactElement, type ReactNode, useEffect, useState } from 'react';
import {
  Link,
  useParams,
  useResolvedPath,
  useSearchParams,
} from 'react-router';

import { BackButton } from '#components/back-button';
import { DataTable } from '#components/data-table';
import {
  AppliedFiltersBar,
  type FilterDimension,
  FilterMenu,
} from '#components/filter-menu';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { RouteChildPage } from '#components/route-child-page';
import { StatusBadge } from '#components/status-badge';
import { Button } from '#components/ui/button';
import { Spinner } from '#components/ui/spinner';
import { Switch } from '#components/ui/switch';
import { tabLinkClassName } from '#components/tab-link';
import { useListData } from '#hooks/use-list-data';

import { LoadError } from '../load-error.js';
import { TableSkeleton } from '../skeletons.js';
import { useTicketFormat } from '../tickets/format.js';
import type { TagRef } from '../tickets/types.js';
import type { Priority } from '../values.js';
import { AcceptanceCard, OverallCard } from './acceptance.js';
import {
  type ActionStats,
  RESULT_ACTIONS,
  RESULT_CAPABILITIES,
  type ResultCapability,
  RUN_STATUSES,
  type RunStatus,
} from './results-types.js';
import { AgentRunsTable } from './runs.js';
import { settingsPage } from '../settings-layout.js';

interface TicketRef {
  readonly id: string;
  readonly number: number;
  readonly title: string;
}

interface Person {
  readonly id: string;
  readonly name: string;
}

/** One group as `GET /supportAgentGroups` answers it. */
interface GroupRow {
  readonly id: string;
  readonly runId: string;
  readonly theme: string;
  /** What its tickets share; empty for a group a person just made, until it is written. */
  readonly reason: string;
  /** Its tickets changed and what they share is being written again. */
  readonly describing: boolean;
  /** Whose word put tickets in it; empty where a look found every ticket. */
  readonly confirmedBy: readonly Person[];
  readonly at: string;
  /** When its tickets last changed: one put in by a look or a person's word, or taken out. */
  readonly updatedAt: string;
  /** The latest look that put a ticket in it, with the ticket it ran on; null once that run or ticket is gone. */
  readonly lastLook: {
    readonly runId: string;
    readonly ticket: TicketRef;
  } | null;
  readonly tickets: readonly (TicketRef & {
    /** Put there by the look, put there by a person, or taken out by a person. */
    readonly state: 'found' | 'person' | 'out';
    readonly decidedBy: Person | null;
    readonly decidedAt: string | null;
  })[];
}

/** One suggestion as `GET /supportAgentAnswers` answers it. */
interface AnswerRow {
  readonly id: string;
  readonly runId: string;
  readonly action: 'addTag' | 'setPriority' | 'linkTask' | 'maybeSame';
  readonly status: string;
  readonly ticket: TicketRef | null;
  readonly tag: {
    readonly id: string;
    readonly name: string;
    readonly color: TagRef['color'];
  } | null;
  readonly priority: Priority | null;
  readonly group: { readonly id: string; readonly theme: string } | null;
  readonly other: TicketRef | null;
  readonly reason: string;
  readonly decidedBy: Person | null;
  readonly decidedAt: string | null;
  readonly createdAt: string;
}

interface Page<T> {
  readonly data: T[];
  readonly meta: { readonly total: number };
}

/** The tabs of each capability's page, the first shown when none is asked for. */
const TABS = {
  similar: ['groups', 'doubted', 'runs'],
  // One list: what a person changed is said on the run that set it, so it has no tab of its own.
  triage: ['runs'],
} as const satisfies Record<ResultCapability, readonly string[]>;

/** Each tab's mark, beside its name as the application's other views carry one. */
const TAB_ICONS = {
  groups: LayersIcon,
  doubted: CircleHelpIcon,
  runs: HistoryIcon,
} as const;

/**
 * The tabs that say how many records they hold, with the list each counts: the groups, and what the look was not sure
 * of. The runs are read by their rows, not by how many there are.
 */
const TAB_COUNTS: Partial<Record<keyof typeof TAB_ICONS, string>> = {
  groups: 'supportAgentGroups',
  doubted: 'supportAgentAnswers?action=maybeSame',
};

/** The capability whose runs each page lists. */
const RUNS = { similar: 'grouping', triage: 'triage' } as const;

/**
 * How many records a tab's list holds, beside its name as the application's other views say theirs. Asked for by
 * itself, one record of the list being enough to learn its total, so the page waits for none of it: the number
 * appears when it is known.
 */
function TabCount({ path }: { readonly path: string }): ReactElement | null {
  const request = useListData<Page<unknown>>(
    `${path}${path.includes('?') ? '&' : '?'}page=1&pageSize=1`,
  );
  const total = request.data?.meta.total;
  return total === undefined ? null : (
    <span className='font-normal text-muted-foreground tabular-nums'>
      {total}
    </span>
  );
}

/** A ticket by its number and title, opening it; said to be gone when it was deleted. */
function TicketLink({
  ticket,
  quiet = false,
}: {
  readonly ticket: TicketRef | null;
  /** Set back and struck through, for a ticket that is no longer part of what the row is about. */
  readonly quiet?: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const format = useTicketFormat();
  if (!ticket)
    return (
      <span className='text-muted-foreground'>{t('agentRuns.ticketGone')}</span>
    );
  return (
    <Link
      className={cn(
        'hover:text-primary',
        quiet ? 'text-muted-foreground line-through' : 'font-medium',
      )}
      to={`/tickets/everything/${ticket.id}`}
    >
      {/* The number set back, as the lists of tickets draw it: the title is what is read. */}
      <span className='mr-1.5 font-normal text-muted-foreground tabular-nums'>
        {format.number(ticket.number)}
      </span>
      {ticket.title}
    </Link>
  );
}

/** A list of one of the page's endpoints, with its paging, loading and failure. */
function PagedTable<T>({
  path,
  columns,
  empty,
}: {
  /** The endpoint with its own filters; the paging is added here. */
  readonly path: string;
  readonly columns: ColumnDef<T>[];
  readonly empty: string;
}): ReactElement {
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize: 20 });
  const request = useListData<Page<T>>(
    `${path}${path.includes('?') ? '&' : '?'}page=${pagination.pageIndex + 1}&pageSize=${pagination.pageSize}`,
  );
  return request.error ? (
    <LoadError error={request.error} onRetry={request.reload} />
  ) : request.loading ? (
    <TableSkeleton />
  ) : (
    <DataTable
      columns={columns}
      data={request.data?.data ?? []}
      manualPagination
      rowCount={request.data?.meta.total ?? 0}
      paginationState={pagination}
      onPaginationChange={setPagination}
      pageSizeOptions={[20, 50, 100]}
      emptyMessage={empty}
      // No row here is selected for anything: the pager says nothing of a selection.
      showSelectedCount={false}
    />
  );
}

/** Who answered and when, or a dash while nobody has. */
function Answered({
  by,
  at,
}: {
  readonly by: Person | null;
  readonly at: string | null;
}): ReactElement {
  const format = useTicketFormat();
  if (!at) return <span className='text-muted-foreground'>—</span>;
  return (
    <div className='flex flex-col'>
      <span>{by?.name ?? '—'}</span>
      <span className='text-xs text-muted-foreground'>
        {format.dateTime(at)}
      </span>
    </div>
  );
}

/** Why the agent set or found it, wide enough to read as a sentence: the table scrolls before it squeezes this. */
function Reason({ children }: { readonly children: ReactNode }): ReactElement {
  return (
    <p className='min-w-56 text-xs whitespace-normal text-muted-foreground'>
      {children || '—'}
    </p>
  );
}

/** The way to how a run went, from the ticket it ran on. */
function ProcessLink({
  ticket,
  runId,
}: {
  readonly ticket: TicketRef | null;
  readonly runId: string;
}): ReactElement | null {
  const { t } = useTranslation();
  if (!ticket) return null;
  return (
    <Link
      className='text-xs whitespace-nowrap text-muted-foreground hover:text-primary'
      to={`/tickets/everything/${ticket.id}/agent-runs/${runId}`}
    >
      {t('agentResults.process')}
    </Link>
  );
}

/** The groups found, each with every ticket in it and those taken out. */
/**
 * What a group's tickets share, as the ticket's own card says it: that it is being written while its tickets have
 * just changed, since what it said spoke of the tickets before; and whose word the group is until a description is
 * written for one a person made. Once written, who said so stays on that person's ticket in the next column.
 */
function GroupDescription({
  group,
}: {
  readonly group: GroupRow;
}): ReactElement | null {
  const { t } = useTranslation();
  if (group.describing)
    return (
      <span
        role='status'
        className='flex items-center gap-1.5 text-xs text-muted-foreground'
      >
        <Spinner className='size-3' />
        {t('ticketAgent.groupDescribing')}
      </span>
    );
  const names = group.confirmedBy.map((person) => person.name).filter(Boolean);
  const said = group.reason
    ? group.reason
    : names.length
      ? t('ticketAgent.groupConfirmedBy', {
          names: names.join(t('ticketAgent.groupConfirmedBySeparator')),
        })
      : '';
  return said ? (
    <span className='text-xs text-muted-foreground'>{said}</span>
  ) : null;
}

/** How many of a group's standing tickets its row names before the rest fold, as the ticket's own card does. */
const LISTED_TICKETS = 5;

/**
 * A group's tickets in its row: those that stand in it first, then those taken out, set back, so the group is read as
 * what it is now and what a person corrected follows. A fault that brought many tickets in names the first few and
 * unfolds the rest in place, so one group does not push the others off the page; the tickets taken out are always
 * shown, being what the page is read for.
 */
function GroupTickets({
  tickets,
}: {
  readonly tickets: GroupRow['tickets'];
}): ReactElement {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const [unfolded, setUnfolded] = useState(false);
  const standing = tickets.filter((ticket) => ticket.state !== 'out');
  const out = tickets.filter((ticket) => ticket.state === 'out');
  const folded = Math.max(0, standing.length - LISTED_TICKETS);
  const item = (ticket: GroupRow['tickets'][number]): ReactElement => (
    <li key={ticket.id} className='flex flex-col'>
      <TicketLink ticket={ticket} quiet={ticket.state === 'out'} />
      {ticket.state === 'found' ? null : (
        // Who said so and when, on a line of its own under the ticket: the look put the others there by itself.
        <span className='text-xs text-muted-foreground'>
          {t(`agentResults.states.${ticket.state}`, {
            name: ticket.decidedBy?.name ?? '—',
          })}
          {ticket.decidedAt ? ` · ${format.dateTime(ticket.decidedAt)}` : null}
        </span>
      )}
    </li>
  );
  return (
    <ul className='flex min-w-56 flex-col gap-1 whitespace-normal'>
      {(unfolded ? standing : standing.slice(0, LISTED_TICKETS)).map(item)}
      {folded > 0 ? (
        // Where the folded tickets appear, before those taken out. A quiet line of text, as the card's fold is.
        <li>
          <Button
            type='button'
            variant='link'
            size='sm'
            aria-expanded={unfolded}
            className='h-auto p-0 text-xs font-normal text-muted-foreground no-underline hover:text-foreground hover:no-underline'
            onClick={() => {
              setUnfolded((now) => !now);
            }}
          >
            {unfolded
              ? t('ticketAgent.groupFold')
              : t('ticketAgent.groupUnfold', { count: folded })}
          </Button>
        </li>
      ) : null}
      {out.map(item)}
    </ul>
  );
}

function Groups(): ReactElement {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const [search] = useSearchParams();
  const onlyTakenOut = search.get('takenOut') === '1';
  const columns: ColumnDef<GroupRow>[] = [
    {
      id: 'theme',
      header: t('agentResults.group'),
      // Wide enough for a sentence, and the tickets for a title on one line, no wider: left to itself a table
      // shares its spare width out among the columns, which stood empty before each of them on a wide screen. The
      // last column takes what is left, so the three read from the left as one line.
      meta: { className: 'w-96' },
      cell: ({ row }) => (
        <div className='flex min-w-56 flex-col gap-1 whitespace-normal'>
          <span className='font-medium'>{row.original.theme}</span>
          <GroupDescription group={row.original} />
        </div>
      ),
    },
    {
      id: 'tickets',
      header: t('agentResults.tickets'),
      meta: { className: 'w-[44rem]' },
      cell: ({ row }) => <GroupTickets tickets={row.original.tickets} />,
    },
    {
      id: 'at',
      header: t('agentResults.updatedAt'),
      meta: { className: 'whitespace-nowrap' },
      cell: ({ row }) => (
        <div className='flex flex-col'>
          {/* When the group's tickets last changed, which is what orders the list: a group grows by later looks and
              is corrected by people, so when it was first found says little of it as it stands. */}
          <span>{format.dateTime(row.original.updatedAt)}</span>
          {row.original.lastLook ? (
            // The latest look that put a ticket in, by the ticket it ran on: its process is that ticket's to open,
            // and concludes with the group as that look left it. What a person did since is said under the ticket.
            <span className='flex items-baseline gap-x-1 text-xs whitespace-nowrap text-muted-foreground'>
              <span className='whitespace-nowrap'>
                {t('agentResults.lastLook', {
                  number: format.number(row.original.lastLook.ticket.number),
                })}
              </span>
              <span aria-hidden>·</span>
              <ProcessLink
                ticket={row.original.lastLook.ticket}
                runId={row.original.lastLook.runId}
              />
            </span>
          ) : null}
        </div>
      ),
    },
  ];
  return (
    <PagedTable
      // Another list, from its first page.
      key={String(onlyTakenOut)}
      path={
        onlyTakenOut ? 'supportAgentGroups?takenOut=true' : 'supportAgentGroups'
      }
      columns={columns}
      empty={t(
        onlyTakenOut
          ? 'agentResults.empty.takenOut'
          : 'agentResults.empty.groups',
      )}
    />
  );
}

/**
 * Narrows the groups to those a person took a ticket out of, where the look was wrong, which is what its rules are
 * adjusted by. Kept in the address as the tab is, and set on the tabs' own line: a line of its own between the tabs
 * and the table held one switch.
 */
function TakenOutSwitch(): ReactElement {
  const { t } = useTranslation();
  const [search, setSearch] = useSearchParams();
  return (
    <label className='flex shrink-0 items-center gap-2 text-sm'>
      <Switch
        size='sm'
        checked={search.get('takenOut') === '1'}
        onCheckedChange={(next: boolean) =>
          setSearch(
            (now) => {
              const then = new URLSearchParams(now);
              if (next) then.set('takenOut', '1');
              else then.delete('takenOut');
              return then;
            },
            { replace: true },
          )
        }
      />
      {t('agentResults.onlyTakenOut')}
    </label>
  );
}

const DOUBT_TONES = {
  pending: 'neutral',
  accepted: 'success',
  rejected: 'danger',
} as const;

/** What the look was not sure of, with how people answered. */
function Doubted(): ReactElement {
  const { t } = useTranslation();
  const columns: ColumnDef<AnswerRow>[] = [
    {
      id: 'ticket',
      header: t('agentRuns.ticket'),
      cell: ({ row }) => (
        <div className='flex min-w-56 flex-col gap-1 whitespace-normal'>
          <TicketLink ticket={row.original.ticket} />
          <ProcessLink
            ticket={row.original.ticket}
            runId={row.original.runId}
          />
        </div>
      ),
    },
    {
      id: 'other',
      header: t('agentResults.other'),
      cell: ({ row }) => (
        <div className='min-w-56 whitespace-normal'>
          <TicketLink ticket={row.original.other} />
        </div>
      ),
    },
    {
      id: 'reason',
      header: t('agentResults.reason'),
      cell: ({ row }) => <Reason>{row.original.reason}</Reason>,
    },
    {
      id: 'answer',
      header: t('agentResults.answer'),
      cell: ({ row }) => {
        const status = row.original.status;
        return (
          <StatusBadge
            tone={
              status === 'accepted' || status === 'rejected'
                ? DOUBT_TONES[status]
                : DOUBT_TONES.pending
            }
            size='sm'
          >
            {t(
              `agentResults.answers.${
                status === 'accepted' || status === 'rejected'
                  ? status
                  : 'pending'
              }`,
            )}
          </StatusBadge>
        );
      },
    },
    {
      id: 'answered',
      header: t('agentResults.answered'),
      cell: ({ row }) => (
        <Answered by={row.original.decidedBy} at={row.original.decidedAt} />
      ),
    },
  ];
  return (
    <PagedTable
      path='supportAgentAnswers?action=maybeSame'
      columns={columns}
      empty={t('agentResults.empty.doubted')}
    />
  );
}

/**
 * Triage's runs, each saying in what came of it what a person took back of what it set: the tag or the priority
 * struck through, with who changed it and when. Why triage set it is in the run's process, on the ticket. Narrowed
 * to the runs something was taken back of, it is where triage was wrong, which is what its rules are adjusted by.
 */
function TriageRuns(): ReactElement {
  const { t } = useTranslation();
  const [search] = useSearchParams();
  const changed = changedOf(search);
  const status = statusOf(search);
  return (
    <AgentRunsTable
      // Another list, from its first page.
      key={`${String(changed)}:${status ?? ''}`}
      capability='triage'
      status={status}
      changed={changed}
      empty={
        status || changed !== undefined
          ? t('agentResults.empty.filtered')
          : undefined
      }
    />
  );
}

/**
 * Whether the address narrows triage's runs to those a person changed something of (`1`) or changed nothing of
 * (`0`).
 */
const changedOf = (search: URLSearchParams): boolean | undefined =>
  search.get('changed') === '1'
    ? true
    : search.get('changed') === '0'
      ? false
      : undefined;

/** The status the address narrows a capability's runs to, if it names one. */
const statusOf = (search: URLSearchParams): RunStatus | undefined =>
  RUN_STATUSES.find((one) => one === search.get('status'));

/** A capability's runs on its own page, of every status or the one the address names. */
function CapabilityRuns({
  capability,
}: {
  readonly capability: (typeof RUNS)[ResultCapability];
}): ReactElement {
  const { t } = useTranslation();
  const [search] = useSearchParams();
  const status = statusOf(search);
  return (
    <AgentRunsTable
      // Another list, from its first page.
      key={status ?? ''}
      capability={capability}
      status={status}
      empty={status ? t('agentResults.empty.filtered') : undefined}
    />
  );
}

/**
 * What a capability's runs on its page are narrowed by, as the lists' Filters menu has them: their status (the ones
 * that failed, as a rule, which the list otherwise holds among all the rest) and, for triage, their result: whether
 * a person changed something they set or changed nothing. Each is kept in the address, as the tab is.
 */
function useRunFilters(triage: boolean): {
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
      ...(triage
        ? [
            {
              key: 'changed',
              label: t('agentResults.changedFilter'),
              options: [
                { value: '1', label: t('agentResults.changedYes') },
                { value: '0', label: t('agentResults.changedNo') },
              ],
              value:
                changedOf(search) === undefined
                  ? null
                  : changedOf(search)
                    ? '1'
                    : '0',
              onChange: (value: string | null) => set('changed', value),
            },
          ]
        : []),
    ],
    clear: () =>
      setSearch(
        (now) => {
          const then = new URLSearchParams(now);
          then.delete('status');
          then.delete('changed');
          return then;
        },
        { replace: true },
      ),
  };
}

/** The Filters menu of a capability's runs, at the end of the line the list is named on. */
function RunFilterMenu({ triage }: { readonly triage: boolean }): ReactElement {
  const { dimensions, clear } = useRunFilters(triage);
  return <FilterMenu dimensions={dimensions} onClear={clear} />;
}

/** The filters applied to a capability's runs, as chips over the list. */
function RunFiltersApplied({
  triage,
}: {
  readonly triage: boolean;
}): ReactElement {
  const { dimensions } = useRunFilters(triage);
  // The page's own gap stands between its parts: the bar keeps none of the lift it has under a list's toolbar.
  return (
    <AppliedFiltersBar dimensions={dimensions} className='-mt-3 sm:-mt-3' />
  );
}

/**
 * Route `/agent-settings/results/:capability`: one capability's figures taken apart, opened from the acceptance row
 * of its card. It covers Agent settings, whose form keeps what was typed. At its head the same figures; under
 * them, tab by tab, what they are made of: what the agent found or set, what people took back or answered, and its
 * runs. It is where someone reads how the agent did and picks what to make an eval case of; it changes nothing.
 * Read with the Agent settings' `read`, as its endpoints check.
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
  const title = capability
    ? t(`agentResults.capabilities.${capability}.title`)
    : t('agentResults.title');
  usePageBreadcrumb([
    { label: t('navigation.agentSettings'), to: settings },
    { label: title },
  ]);
  const [search] = useSearchParams();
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
  const tabs: readonly (keyof typeof TAB_ICONS)[] = TABS[capability];
  const asked = search.get('tab') ?? '';
  const tab = tabs.find((one) => one === asked) ?? tabs[0];
  const rows = RESULT_ACTIONS[capability].flatMap((action) => {
    const row = stats.data?.data.find((one) => one.action === action);
    return row ? [row] : [];
  });
  return (
    <RouteChildPage>
      <PageContainer className={settingsPage}>
        <PageHeader
          title={title}
          description={t(`agentResults.capabilities.${capability}.description`)}
          wideDescription
          // Back to where it was opened from, Agent settings as a rule: the page is reached from a card there.
          back={<BackButton />}
        />
        <div className='flex flex-col gap-6'>
          {stats.error ? (
            <LoadError error={stats.error} onRetry={stats.reload} />
          ) : (
            // A card to a figure, side by side, and before them where the capability has more than one a card of
            // them counted together.
            <dl
              className={cn('grid gap-4', rows.length > 1 && 'sm:grid-cols-3')}
            >
              {rows.length > 1 ? <OverallCard rows={rows} /> : null}
              {rows.map((row) => (
                <AcceptanceCard
                  key={row.action}
                  row={row}
                  doubts={
                    row.action === 'linkTask'
                      ? stats.data?.data.find(
                          (one) => one.action === 'maybeSame',
                        )
                      : undefined
                  }
                />
              ))}
            </dl>
          )}
          {/* The tabs drawn as the application's other views are (`tabLinkClassName`): links, the tab in the address,
              so a tab is what Back returns to. What narrows the tab's list stands at the end of their line, and
              wraps under them when there is no room. */}
          <div className='flex flex-wrap items-center justify-between gap-x-4 gap-y-2'>
            {/* A page of one list has no tabs to choose between: its list is named where they would stand, with
                what narrows it at the line's end as on a page of several. */}
            {tabs.length > 1 ? (
              <nav aria-label={title} className='flex flex-wrap gap-1'>
                {tabs.map((one) => {
                  const Icon = TAB_ICONS[one];
                  const counted = TAB_COUNTS[one];
                  const params = new URLSearchParams(search);
                  params.set('tab', one);
                  return (
                    <Link
                      key={one}
                      replace
                      aria-current={one === tab ? 'page' : undefined}
                      className={tabLinkClassName('default', 'gap-2')}
                      to={{ search: params.toString() }}
                    >
                      <Icon aria-hidden='true' className='size-4 shrink-0' />
                      {t(`agentResults.tabs.${one}`)}
                      {/* Counted again when the page is come back to, as the lists are. */}
                      {counted ? (
                        <TabCount key={reloadKey} path={counted} />
                      ) : null}
                    </Link>
                  );
                })}
              </nav>
            ) : (
              <h2 className='text-base font-medium'>
                {t(`agentResults.tabs.${tab}`)}
              </h2>
            )}
            {tab === 'groups' ? <TakenOutSwitch /> : null}
            {/* What narrows the runs, as the lists' Filters menu at the line's end: their status, and for triage
                whether a person changed what they set. */}
            {tab === 'runs' ? (
              <RunFilterMenu triage={capability === 'triage'} />
            ) : null}
          </div>
          {tab === 'runs' ? (
            <RunFiltersApplied triage={capability === 'triage'} />
          ) : null}
          {/* Another key asks each list again when the page is come back to. */}
          <div key={`${tab}:${reloadKey}`}>
            {tab === 'groups' ? (
              <Groups />
            ) : tab === 'doubted' ? (
              <Doubted />
            ) : capability === 'triage' ? (
              <TriageRuns />
            ) : (
              <CapabilityRuns capability={RUNS[capability]} />
            )}
          </div>
        </div>
      </PageContainer>
    </RouteChildPage>
  );
}
