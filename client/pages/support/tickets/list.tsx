import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ColumnSort } from '@tanstack/react-table';
import { ListTodoIcon, SquarePlusIcon, TicketIcon } from 'lucide-react';
import {
  type ReactElement,
  useEffect,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  Link,
  Navigate,
  Outlet,
  useLocation,
  useParams,
  useResolvedPath,
} from 'react-router';

import type { FilterDimension } from '#components/filter-menu';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { Button } from '#components/ui/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '#components/ui/empty';
import { Skeleton } from '#components/ui/skeleton';
import { Spinner } from '#components/ui/spinner';
import { useListData } from '#hooks/use-list-data';
import { useListLocation } from '#hooks/use-list-location';
import { readTableUrlState } from '#hooks/use-table-url-state';
import { useUrlSearch } from '#hooks/use-url-search';

import { LoadError } from '../load-error.js';
import { companyMark } from '../option-marks.js';
import { InitialAvatar } from '../initial-avatar.js';
import type { CompanySummary, ListBody, Named } from '../types.js';
import { PriorityMark, TagMark } from '../badges.js';
import { PRIORITIES } from '../values.js';
import {
  CREATED_PRESET_KEYS,
  CREATED_PRESETS,
  createdRange,
} from './created-presets.js';
import { TicketChannelIcon } from './channel.js';
import { useTicketFormat } from './format.js';
import { OVER_PAGE_OUTLET } from './detail/layout.js';
import { TicketQueue } from './detail/queue.js';
import { useTicketOptions } from './options.js';
import { useMoreTickets } from './use-more-tickets.js';
import { TicketPageCover } from './ticket-page-cover.js';
import {
  isOneOfValues,
  type QueueSort,
  TICKET_SOURCES,
  TICKET_VIEWS,
  type TicketsOutletContext,
  type TicketSummary,
  type OwnScope,
  type TicketView,
} from './types.js';
import { SubstatusIcon } from './substatus-icon.js';
import { TICKET_STATUSES, type TicketStatusSlug } from './ticket-statuses.js';
import { useTicketsChanged } from '../live.js';

const PAGE_SIZE = 20;
// What the list can be ordered by; the title, company, owner and tags cannot: the database does not order Chinese by
// pinyin, and the names live in other tables (design §12, T1.8). Ids are the server's `sort` values.
const SORTABLE = [
  'attention',
  'number',
  'status',
  'priority',
  'slaDueAt',
  'updatedAt',
  'createdAt',
] as const;
/** A view of work puts what needs doing first; one status or one tag is browsed by what moved last. */
const ATTENTION_SORT: ColumnSort = { id: 'attention', desc: true };
const RECENT_SORT: ColumnSort = { id: 'updatedAt', desc: true };
const queueSortOf = (sort: ColumnSort): string =>
  `${sort.id}:${sort.desc ? 'desc' : 'asc'}`;
/** How a chat group, or a support mailbox, is told from a channel among the channel filter's values. */
const GROUP_VALUE = 'group:';
const MAILBOX_VALUE = 'mailbox:';
/** The list's filters as the URL holds them: what "Clear filters" removes. */
const FILTERS = [
  'status',
  'role',
  'priority',
  'ownerId',
  'companyId',
  'serviceId',
  'tagId',
  'source',
  'imGroup',
  'mailbox',
  'created',
] as const;
/** The filters as the list request carries them: what makes a result "filtered". */
const REQUEST_FILTERS = [
  'q',
  'status',
  'substatusId',
  'role',
  'priority',
  'ownerId',
  'companyId',
  'serviceId',
  'tagId',
  'source',
  'imGroupId',
  'mailboxId',
  'createdFrom',
] as const;
/** The views of tickets nobody owns, where an owner or the viewer's role on one would contradict them (design I-1). */
const NOBODYS_VIEWS: readonly TicketView[] = ['unassigned'];
/** How the viewer is on a ticket, which any view with owners can be narrowed to. */
const MY_ROLES = ['owner', 'participant'] as const;
/** The views the list itself narrows to unresolved tickets; the server does it for the others (design §3.2). */
const DEFAULT_OPEN_VIEWS: readonly TicketView[] = ['all', 'unassigned'];
/** The views of work still to be done, on the server too, where every status would mean nothing. */
const OPEN_ONLY_VIEWS: readonly TicketView[] = [
  'awaitingReply',
  'warning',
  'breached',
];
const TIMEZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
const LIST_REFRESH_MS = 60_000;
/** What the server knows as `all`, narrowed here to what is still to be done unless it is `everything`. */
const WHOLE_LIST_VIEWS: readonly TicketView[] = ['all', 'everything'];
/** From here up the queue stands beside the ticket (`QUEUE_COLUMNS`), so a ticket opens with it. */
const BESIDE_QUEUE = '(min-width: 74rem)';

function subscribeToWidth(listener: () => void): () => void {
  const query = window.matchMedia?.(BESIDE_QUEUE);
  query?.addEventListener('change', listener);
  return () => query?.removeEventListener('change', listener);
}

function isWide(): boolean {
  return window.matchMedia?.(BESIDE_QUEUE).matches ?? false;
}

/**
 * Route `/tickets/:view`: the tickets of a view and what narrows them, handed to the ticket page, which keeps them
 * beside the ticket (design §3.2). With no ticket open it opens one where they fit beside it, and stands as the list
 * itself where they do not. The ticket page and the create dialog open over it through its Outlet.
 */
export default function TicketListPage(): ReactElement {
  const { view: viewParam = '' } = useParams();
  const { active } = useListLocation();
  if (!isOneOfValues(TICKET_VIEWS, viewParam)) {
    // An unknown view goes to All, unless a ticket is open over it: then it reads as All without leaving the ticket.
    if (active) return <UnknownView />;
    return <TicketList view='all' />;
  }
  return <TicketList view={viewParam} />;
}

function UnknownView(): ReactElement {
  const location = useLocation();
  return (
    <Navigate
      replace
      relative='path'
      to={{ pathname: '../all', search: location.search }}
    />
  );
}

type ReadParam = (name: string) => string | undefined;

function ticketStatus(view: TicketView, ownOnly: boolean, read: ReadParam) {
  const ownView = ownOnly
    ? OPEN_ONLY_VIEWS.find((item) => item === read('view'))
    : undefined;
  // One status, or `status=all` for every one; without a choice these views show what is still to be done
  // (`DEFAULT_OPEN_VIEWS`).
  const statusParam = read('status');
  const shownStatus = TICKET_STATUSES.find(({ slug }) => slug === statusParam);
  const substatusId = shownStatus ? `substatus-${shownStatus.key}` : undefined;
  const everyStatus = statusParam === 'all';
  const onlyDone = ownOnly && !ownView && statusParam === 'done';
  const ownScope: OwnScope | undefined =
    !ownOnly || ownView || shownStatus
      ? undefined
      : onlyDone
        ? 'done'
        : everyStatus
          ? 'all'
          : 'unfinished';
  const requestStatus =
    !substatusId && !everyStatus && DEFAULT_OPEN_VIEWS.includes(view)
      ? 'unfinished'
      : undefined;

  return {
    ownView,
    shownStatus,
    substatusId,
    everyStatus,
    onlyDone,
    ownScope,
    requestStatus,
  };
}

function ticketFilters(view: TicketView, read: ReadParam) {
  const roleParam = read('role');
  const role = NOBODYS_VIEWS.includes(view)
    ? undefined
    : MY_ROLES.find((item) => item === roleParam);
  const priorityParam = read('priority');
  const priority = isOneOfValues(PRIORITIES, priorityParam)
    ? priorityParam
    : undefined;
  const ownFilter = !NOBODYS_VIEWS.includes(view);
  const ownerId = ownFilter ? read('ownerId') : undefined;
  const companyId = read('companyId');
  const serviceId = read('serviceId');
  const tagId = read('tagId');
  // One chat group's tickets, as a group channel's table links them.
  const imGroupId = read('imGroup');
  // One support mailbox's tickets, Email narrowed further.
  const mailboxId = imGroupId ? undefined : read('mailbox');
  const sourceParam = read('source');
  const source = isOneOfValues(TICKET_SOURCES, sourceParam)
    ? sourceParam
    : undefined;
  // A preset, not dates: the range is worked out on every request, so "last 7 days" stays relative.
  const createdParam = read('created');
  const created = isOneOfValues(CREATED_PRESETS, createdParam)
    ? createdParam
    : undefined;

  return {
    role,
    priority,
    ownFilter,
    ownerId,
    companyId,
    serviceId,
    tagId,
    imGroupId,
    mailboxId,
    source,
    created,
  };
}

function useTicketQuery(view: TicketView, ownOnly: boolean) {
  const { searchParams, search, inputProps, updateParams, clear } =
    useUrlSearch({
      resetParams: ['page'],
    });
  const read = (name: string) => searchParams.get(name) || undefined;

  const status = ticketStatus(view, ownOnly, read);
  const { substatusId, onlyDone, ownScope } = status;
  const filters = ticketFilters(view, read);
  const { tagId } = filters;
  const defaultSort =
    substatusId || tagId || onlyDone ? RECENT_SORT : ATTENTION_SORT;
  const { sortingState } = readTableUrlState(searchParams, {
    defaultPageSize: PAGE_SIZE,
    pageSizeOptions: [PAGE_SIZE],
    sortColumns: SORTABLE,
    defaultSorting: [defaultSort],
  });
  const sort = sortingState[0] ?? defaultSort;

  function changeParams(values: Record<string, string | null>): void {
    updateParams((params) => {
      for (const [name, value] of Object.entries(values)) {
        if (value) params.set(name, value);
        else params.delete(name);
      }
      params.delete('page');
    });
  }

  function clearFilters(): void {
    clear((params) => {
      for (const name of FILTERS) params.delete(name);
      // How much of My tickets to show is its menu's, not a filter.
      if (ownScope && ownScope !== 'unfinished') params.set('status', ownScope);
    });
  }

  return {
    ...status,
    ...filters,
    view,
    ownOnly,
    sort,
    defaultSort,
    search,
    inputProps,
    clear,
    changeParams,
    clearFilters,
  };
}

type TicketQuery = ReturnType<typeof useTicketQuery>;

function remoteFilters({
  priority,
  ownerId,
  companyId,
  serviceId,
  tagId,
  source,
  imGroupId,
  mailboxId,
  created,
}: TicketQuery) {
  return {
    ...(priority ? { priority } : {}),
    ...(ownerId ? { ownerId } : {}),
    ...(companyId ? { companyId } : {}),
    ...(serviceId ? { serviceId } : {}),
    ...(tagId ? { tagId } : {}),
    ...(source ? { source } : {}),
    ...(imGroupId ? { imGroupId } : {}),
    ...(mailboxId ? { mailboxId } : {}),
    ...(created ? { ...createdRange(created), timezone: TIMEZONE } : {}),
  };
}

function remoteParams(query: TicketQuery) {
  const {
    search,
    view,
    ownView,
    requestStatus,
    onlyDone,
    everyStatus,
    substatusId,
    role,
    sort,
  } = query;
  const remote = new URLSearchParams({
    ...(search ? { q: search } : {}),
    view: WHOLE_LIST_VIEWS.includes(view) ? 'all' : (ownView ?? view),
    ...(ownView ? { mine: 'true' } : {}),
    ...(requestStatus ? { status: requestStatus } : {}),
    ...(onlyDone ? { status: 'done' } : {}),
    // Mine leaves done tickets out unless told otherwise.
    ...(view === 'mine' && !ownView && !onlyDone && (everyStatus || substatusId)
      ? { includeDone: 'true' }
      : {}),
    ...(substatusId ? { substatusId } : {}),
    ...(role ? { role } : {}),
    ...remoteFilters(query),
    sort: sort.id,
    order: sort.desc ? 'desc' : 'asc',
  });
  const listQuery = remote.toString();
  remote.set('page', '1');
  remote.set('pageSize', String(PAGE_SIZE));

  return { remote, listQuery };
}

function useTicketRows(query: TicketQuery) {
  const { remote, listQuery } = remoteParams(query);
  // Read under a ticket's page too, which lists these rows beside the ticket: opened by a link, it has them as well.
  const request = useListData<
    ListBody<TicketSummary> & {
      readonly meta: {
        readonly imGroup?: {
          readonly name: string | null;
          readonly provider: string | null;
        };
      };
    }
  >(`tickets?${remote}`, {
    keepPreviousData: true,
  });
  const { reload, revision } = request;
  const loading = request.loading;
  // Reads again a minute after the last read, so others' tickets show up unasked; not while nobody is looking. A read of
  // its own that fails leaves the rows it had rather than an error nobody asked for, and the next one tries again.
  const [polledRevision, setPolledRevision] = useState<number>();
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      setPolledRevision(revision + 1);
      reload();
    }, LIST_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [reload, revision]);
  // At once when any ticket changes, as a read of the same kind.
  useTicketsChanged(() => {
    setPolledRevision(revision + 1);
    reload();
  });
  const backgroundFailure =
    polledRevision === revision && request.data !== undefined;
  const error = backgroundFailure ? undefined : request.error;
  const rows = request.data?.data;
  const total = request.data?.meta.total;
  const shownQuery = new URLSearchParams(request.path.split('?')[1]);
  const shownView = shownQuery.get('view');
  // The default `status=unfinished` is not a filter the person chose.
  const rowsFiltered = REQUEST_FILTERS.some((name) =>
    name === 'status'
      ? shownQuery.get(name) !== null && shownQuery.get(name) !== 'unfinished'
      : shownQuery.get(name),
  );
  const onlyOpenShown = shownQuery.get('status') === 'unfinished';

  return {
    request,
    rows,
    total,
    listQuery,
    revision,
    loading,
    error,
    reload,
    rowsFiltered,
    shownView,
    onlyOpenShown,
  };
}

function useTicketFilters(
  query: TicketQuery,
  { rows, request }: ReturnType<typeof useTicketRows>,
) {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const {
    view,
    ownView,
    ownOnly,
    shownStatus,
    everyStatus,
    priority,
    role,
    ownFilter,
    ownerId,
    companyId,
    serviceId,
    tagId,
    imGroupId,
    mailboxId,
    source,
    created,
    changeParams,
  } = query;
  const ticketOptions = useTicketOptions();
  const services = useListData<{ data: (Named & { enabled: boolean })[] }>(
    'ticketOptions/services',
  );

  // The owners and companies the menu offers: the first page of each, narrowed on the server by the search box at
  // the top of their values, a moment after typing stops.
  const [ownerQuery, setOwnerQuery] = useState('');
  const [companyQuery, setCompanyQuery] = useState('');
  const ownerSearch = useDebounced(ownerQuery.trim());
  const companySearch = useDebounced(companyQuery.trim());
  // The support mailboxes, under Email in the filter once there is more than one.
  const mailboxOptions = useListData<{
    data: { id: string; address: string; displayName: string }[];
  }>('ticketOptions/mailboxes');
  // The chat groups tickets came from, under their channel in the filter: read whether or not a ticket is open beside
  // the queue, as the other filters' values are.
  const imGroupOptions = useListData<{
    data: { id: string; provider: string; name: string | null }[];
  }>('ticketOptions/imGroups');
  const ownerOptions = useListData<{ data: Named[] }>(
    ownerSearch
      ? `supportAssignees?${new URLSearchParams({ q: ownerSearch })}`
      : 'supportAssignees',
    { active: ownFilter, keepPreviousData: true },
  );
  const companyOptions = useListData<{
    data: (Named & Pick<CompanySummary, 'logo'>)[];
  }>(
    `ticketOptions/companies?${new URLSearchParams({
      includeInactive: 'true',
      ...(companySearch ? { q: companySearch } : {}),
    })}`,
    { keepPreviousData: true },
  );

  // A filter restored from the URL (a reload, Back, a shared link) is named from its own source when neither the
  // options nor the rows include it (guideline T1.2): the people list, the company itself, the tags the rows carry.
  const ownerNamed = (id: string) =>
    ownerOptions.data?.data.find((person) => person.id === id)?.name ??
    rows?.find((row) => row.ownerId === id)?.owner?.name;
  const companyNamed = (id: string) =>
    companyOptions.data?.data.find((company) => company.id === id)?.name ??
    rows?.find((row) => row.company?.id === id)?.company?.name;
  const people = useListData<{ data: Named[] }>('supportAssignees?limit=500', {
    active: Boolean(
      ownerId &&
      ownerId !== 'none' &&
      !ownerOptions.loading &&
      !ownerNamed(ownerId),
    ),
  });
  const companyRecord = useListData<{ data: Named }>(
    `companies/${encodeURIComponent(companyId ?? '')}`,
    {
      active: Boolean(
        companyId && !companyOptions.loading && !companyNamed(companyId),
      ),
    },
  );
  const unknown = t('tickets.filters.unknown');

  function filterLabels() {
    const ownerLabel = !ownerId
      ? undefined
      : ownerId === 'none'
        ? t('tickets.views.unassigned')
        : (ownerNamed(ownerId) ??
          people.data?.data.find((person) => person.id === ownerId)?.name ??
          (people.data || people.error ? unknown : undefined));
    const companyLabel = companyId
      ? (companyNamed(companyId) ??
        (companyRecord.data?.data.id === companyId
          ? companyRecord.data.data.name
          : undefined) ??
        (companyRecord.data || companyRecord.error ? unknown : undefined))
      : undefined;
    const tagLabel =
      tagId && rows
        ? (rows.flatMap((row) => row.tags).find((tag) => tag.id === tagId)
            ?.name ?? (ticketOptions.options ? unknown : undefined))
        : undefined;

    return { ownerLabel, companyLabel, tagLabel };
  }
  const { ownerLabel, companyLabel, tagLabel } = filterLabels();

  function channelFilter(): FilterDimension {
    return {
      key: 'source',
      label: t('tickets.fields.source'),
      options: TICKET_SOURCES.map((value) => {
        // A group channel's chat groups a level further in, after the channel as a whole.
        const mailboxes = mailboxOptions.data?.data ?? [];
        const groups =
          value === 'email'
            ? mailboxes.length > 1
              ? mailboxes.map((mailbox) => ({
                  value: `${MAILBOX_VALUE}${mailbox.id}`,
                  label: mailbox.displayName || mailbox.address,
                }))
              : []
            : (imGroupOptions.data?.data ?? [])
                .filter((group) => group.provider === value)
                .map((group) => ({
                  value: `${GROUP_VALUE}${group.id}`,
                  label: group.name ?? t('imChannel.unnamed'),
                }));
        return {
          value,
          label: t(`tickets.source.${value}`),
          // Each channel in its own colours, as on the tickets themselves, so the eye finds it by its mark.
          icon: <TicketChannelIcon source={value} colored />,
          ...(groups.length
            ? {
                allLabel: t('tickets.filters.wholeChannel'),
                children: groups,
              }
            : {}),
        };
      }),
      // A chat group is the channel narrowed further: `imGroup` in the address, as a group's table links it.
      value: imGroupId
        ? `${GROUP_VALUE}${imGroupId}`
        : mailboxId
          ? `${MAILBOX_VALUE}${mailboxId}`
          : (source ?? null),
      valueLabel: imGroupId
        ? (request.data?.meta.imGroup?.name ?? t('tickets.filters.unknown'))
        : mailboxId
          ? (() => {
              const mailbox = mailboxOptions.data?.data.find(
                (item) => item.id === mailboxId,
              );
              return mailbox
                ? mailbox.displayName || mailbox.address
                : t('tickets.filters.unknown');
            })()
          : undefined,
      onChange: (value) => {
        if (value?.startsWith(GROUP_VALUE)) {
          const id = value.slice(GROUP_VALUE.length);
          const group = imGroupOptions.data?.data.find(
            (item) => item.id === id,
          );
          changeParams({
            source: group?.provider ?? null,
            imGroup: id,
            mailbox: null,
          });
        } else if (value?.startsWith(MAILBOX_VALUE))
          changeParams({
            source: 'email',
            mailbox: value.slice(MAILBOX_VALUE.length),
            imGroup: null,
          });
        else changeParams({ source: value, imGroup: null, mailbox: null });
      },
    };
  }
  const statusOptions = TICKET_STATUSES.map(({ key, slug, state }) => ({
    value: slug,
    label: format.substatusName({ key, name: null }),
    icon: (
      <SubstatusIcon status={state} substatusKey={key} className='size-3.5' />
    ),
  }));

  // The filters, a menu in the header, as on the company and contact lists (the keyword in its search box at the top).
  const filterDimensions: FilterDimension[] = [
    {
      key: 'status',
      label: t('tickets.fields.status'),
      options: [
        // On Every ticket that is what no choice already means.
        // On My tickets its menu offers that, as how much of them to show.
        ...(OPEN_ONLY_VIEWS.includes(ownView ?? view) ||
        view === 'everything' ||
        ownOnly
          ? []
          : [{ value: 'all', label: t('tickets.filters.allStatuses') }]),
        ...statusOptions,
      ],
      value: shownStatus?.slug ?? (everyStatus && !ownOnly ? 'all' : null),
      onChange: (value) => changeParams({ status: value }),
    },
    {
      key: 'priority',
      label: t('tickets.fields.priority'),
      options: PRIORITIES.map((value) => ({
        value,
        label: t(`services.priority.${value}`),
        icon: <PriorityMark priority={value} className='size-3.5' />,
      })),
      value: priority ?? null,
      onChange: (value) => changeParams({ priority: value }),
    },
    ...(ownFilter
      ? [
          {
            key: 'role',
            label: t('myTickets.column.me'),
            options: MY_ROLES.map((value) => ({
              value,
              label: t(`myTickets.role.${value}`),
            })),
            value: role ?? null,
            onChange: (value: string | null) => changeParams({ role: value }),
          },
        ]
      : []),
    // The views that choose their own owner offer no owner filter (design I-1).
    ...(ownFilter
      ? [
          {
            key: 'ownerId',
            label: t('tickets.fields.owner'),
            options: (ownerOptions.data?.data ?? []).map((person) => ({
              value: person.id,
              label: person.name,
              icon: (
                <InitialAvatar
                  id={person.id}
                  name={person.name}
                  size='sm'
                  className='data-[size=sm]:size-5'
                />
              ),
            })),
            value: ownerId ?? null,
            valueLabel: ownerLabel,
            onChange: (value: string | null) =>
              changeParams({ ownerId: value }),
            search: {
              value: ownerQuery,
              onChange: setOwnerQuery,
              placeholder: t('tickets.filters.searchOwner'),
            },
          },
        ]
      : []),
    {
      key: 'companyId',
      label: t('tickets.fields.company'),
      options: (companyOptions.data?.data ?? []).map((company) => ({
        value: company.id,
        label: company.name,
        icon: companyMark(company),
      })),
      value: companyId ?? null,
      valueLabel: companyLabel,
      onChange: (value) => changeParams({ companyId: value }),
      search: {
        value: companyQuery,
        onChange: setCompanyQuery,
        placeholder: t('tickets.filters.searchCompany'),
      },
    },
    {
      key: 'serviceId',
      label: t('tickets.fields.service'),
      options: (services.data?.data ?? []).map((item) => ({
        value: item.id,
        label: item.name,
      })),
      value: serviceId ?? null,
      valueLabel: serviceId && services.data ? unknown : undefined,
      onChange: (value) => changeParams({ serviceId: value }),
    },
    {
      key: 'tagId',
      label: t('tickets.fields.tags'),
      options: (ticketOptions.options?.tags ?? []).map((item) => ({
        value: item.id,
        label: item.name,
        icon: <TagMark color={item.color} />,
      })),
      value: tagId ?? null,
      valueLabel: tagLabel,
      onChange: (value) => changeParams({ tagId: value }),
    },
    channelFilter(),
    {
      key: 'created',
      label: t('tickets.fields.createdAt'),
      options: CREATED_PRESETS.map((value) => ({
        value,
        label: t(
          `tickets.filters.createdPresets.${CREATED_PRESET_KEYS[value]}`,
        ),
      })),
      value: created ?? null,
      onChange: (value) => changeParams({ created: value }),
    },
  ];

  return { ticketOptions, filterDimensions };
}

/**
 * A view of the tickets. `/tickets/:view` is the usual place of one; My tickets, a page of its own, says what differs.
 */
export function TicketList({
  view,
  ownOnly = false,
  title,
}: {
  readonly view: TicketView;
  /** Every choice in its menu narrows this list, staying here: `?view=` holds a view of work among its tickets. */
  readonly ownOnly?: boolean;
  readonly title?: string;
}): ReactElement {
  const { t } = useTranslation();
  const location = useLocation();

  const listsPath = useResolvedPath('..', { relative: 'path' }).pathname;
  const ownPath = useResolvedPath('.').pathname;
  const { active } = useListLocation();
  const wide = useSyncExternalStore(subscribeToWidth, isWide);
  // The ticket last open, gone back to when a dialog over the list closes, wherever it is in the list.
  const open = location.pathname.slice(ownPath.length + 1).split('/')[0];
  const ticketOpen = Boolean(open) && open !== 'new';
  const [lastOpen, setLastOpen] = useState<string>();
  if (ticketOpen && open !== lastOpen) setLastOpen(open);

  const createPermission = useCan({
    resource: { type: 'composite', id: 'support.tickets' },
    action: 'create',
  });
  const canCreate = createPermission.can;
  // Fetched ahead, so New ticket opens at the click.
  useEffect(() => {
    if (canCreate) void import('./new.js').catch(() => undefined);
  }, [canCreate]);

  const query = useTicketQuery(view, ownOnly);
  const {
    ownScope,
    ownView,
    shownStatus,
    sort,
    defaultSort,
    changeParams,
    search,
    inputProps,
    clear,
    clearFilters,
  } = query;
  const result = useTicketRows(query);
  const {
    rows,
    total,
    listQuery,
    revision,
    loading,
    error,
    reload,
    rowsFiltered,
    shownView,
    onlyOpenShown,
  } = result;
  const { ticketOptions, filterDimensions } = useTicketFilters(query, result);
  // The rows go to the ticket page too, which lists them beside the ticket, with those after them on demand.
  const { rows: queue, more: queueMore } = useMoreTickets({
    query: listQuery,
    rows,
    page: 1,
    pageSize: PAGE_SIZE,
    total,
    revision,
  });

  // Another view keeps the filters and the order, but for the status, which is an entry of that same menu; the views
  // that pick the owner drop its filter.
  const otherListParams = () => {
    const params = new URLSearchParams(location.search);
    params.delete('page');
    params.delete('status');
    params.delete('view');
    return params;
  };
  const tabTarget = (tab: TicketView) => {
    const params = otherListParams();
    if (ownOnly) {
      if (tab !== view) params.set('view', tab);
      return { pathname: ownPath, search: params.toString() };
    }
    if (NOBODYS_VIEWS.includes(tab)) {
      params.delete('ownerId');
      params.delete('role');
    }
    return { pathname: `${listsPath}/${tab}`, search: params.toString() };
  };
  const scopeTarget = (scope: OwnScope) => {
    const params = otherListParams();
    if (scope !== 'unfinished') params.set('status', scope);
    return { pathname: ownPath, search: params.toString() };
  };
  const statusTarget = (slug: TicketStatusSlug) => {
    const params = otherListParams();
    params.set('status', slug);
    if (ownOnly) return { pathname: ownPath, search: params.toString() };
    return {
      pathname: `${listsPath}/everything`,
      search: params.toString(),
    };
  };

  // Only All without any filter is an empty list; another empty view is a view with nothing in it (L7).
  const emptyList =
    rows !== undefined &&
    !error &&
    total === 0 &&
    !rowsFiltered &&
    shownView === 'all';
  const nothingOfMine =
    rows !== undefined &&
    !error &&
    total === 0 &&
    !rowsFiltered &&
    shownView === 'mine';

  function renderEmptyList() {
    const createButton = (
      <Button
        render={<Link to={{ pathname: 'new', search: location.search }} />}
        nativeButton={false}
      >
        <SquarePlusIcon data-icon='inline-start' />
        {t('tickets.create.action')}
      </Button>
    );

    return (
      <Empty className='min-h-48 border border-dashed'>
        <EmptyHeader>
          <EmptyMedia variant='icon'>
            <TicketIcon />
          </EmptyMedia>
          <EmptyTitle>
            {t(onlyOpenShown ? 'tickets.empty.noOpen' : 'tickets.empty.title')}
          </EmptyTitle>
          <EmptyDescription>
            {canCreate
              ? t('tickets.empty.description')
              : t('support.noCreatePermission')}
          </EmptyDescription>
        </EmptyHeader>
        {/* While the list is empty the primary action is only here (guideline L7). */}
        {canCreate || onlyOpenShown ? (
          <EmptyContent>
            <div className='flex flex-wrap justify-center gap-2'>
              {canCreate ? createButton : null}
              {onlyOpenShown ? (
                <Button
                  variant='outline'
                  onClick={() => changeParams({ status: 'all' })}
                >
                  {t('tickets.filters.allStatuses')}
                </Button>
              ) : null}
            </div>
          </EmptyContent>
        ) : null}
      </Empty>
    );
  }

  function queueContext(): TicketsOutletContext {
    const keyword = {
      applied: search,
      inputProps,
      onClear: () => clear(),
      placeholder: t('listToolbar.searchIn.tickets'),
    };
    return {
      reload,
      ticketOptions,
      queue,
      queueMore,
      // While it is read again, the queue shows its placeholder rows rather than the error it is retrying.
      queueError: loading ? undefined : error,
      queueTools: {
        view: ownView ?? view,
        ownOnly,
        ownScope,
        scopeTarget,
        total,
        viewTarget: tabTarget,
        statusTarget,
        shownStatus: shownStatus?.key,
        dimensions: filterDimensions,
        keyword,
        onClearFilters: clearFilters,
        newTicket: canCreate
          ? {
              pathname: ticketOpen
                ? `${ownPath}/${open}/new-ticket`
                : `${ownPath}/new`,
              search: location.search,
            }
          : undefined,
        sort: queueSortOf(sort),
        defaultSort: queueSortOf(defaultSort) as QueueSort,
        onSort: (next: QueueSort) => {
          const [id = '', order = ''] = next.split(':');
          // The default is no parameter at all.
          changeParams(
            next === queueSortOf(defaultSort)
              ? { sort: null, order: null }
              : { sort: id, order },
          );
        },
      },
    };
  }

  const outletContext = queueContext();
  if (
    !ticketOpen &&
    !error &&
    rows &&
    wide &&
    active &&
    !loading &&
    rows.length > 0 &&
    !emptyList &&
    !nothingOfMine
  ) {
    // In place of this address: Back leaves for where the person came from.
    const ticket = rows.find((row) => row.id === lastOpen) ?? rows[0];
    return (
      <Navigate
        replace
        to={{
          pathname: encodeURIComponent(ticket?.id ?? ''),
          search: location.search,
        }}
      />
    );
  }

  function renderContent() {
    if (ticketOpen) {
      // The ticket's page covers this and has the tickets beside it.
      return null;
    } else if (error) {
      return <LoadError error={error} onRetry={reload} />;
    } else if (rows === undefined) {
      return (
        <div className='flex flex-col gap-2'>
          {[0, 1, 2, 3, 4].map((row) => (
            <Skeleton key={row} className='h-20 w-full' />
          ))}
        </div>
      );
    } else if (emptyList) {
      return renderEmptyList();
    } else if (nothingOfMine) {
      return (
        <Empty className='min-h-48 border border-dashed'>
          <EmptyHeader>
            <EmptyMedia variant='icon'>
              <ListTodoIcon />
            </EmptyMedia>
            <EmptyTitle>{t('myTickets.empty.title')}</EmptyTitle>
            <EmptyDescription>
              {t('myTickets.empty.description')}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      );
    } else {
      return (
        // On a card's ground, as a table of records is, so the page's brand shading does not show through the rows.
        <div className='overflow-hidden rounded-lg border bg-card'>
          <TicketQueue
            tickets={queue ?? []}
            tools={outletContext.queueTools}
            more={queueMore}
            onOwnerChanged={reload}
          />
        </div>
      );
    }
  }
  return (
    <PageContainer>
      {ticketOpen ? null : (
        <PageHeader
          title={title ?? t('tickets.title')}
          actions={
            <>
              {loading && rows !== undefined ? (
                <Spinner className='text-muted-foreground' />
              ) : null}
            </>
          }
        />
      )}
      {renderContent()}
      <TicketPageCover />
      {/* The create dialog and the ticket page render here and refresh the list through its context. */}
      <div className={OVER_PAGE_OUTLET}>
        <Outlet context={outletContext} />
      </div>
    </PageContainer>
  );
}

/** `value` once it has stayed the same for a moment: a search box's text, sent when typing stops. */
function useDebounced(value: string, delay = 250): string {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}
