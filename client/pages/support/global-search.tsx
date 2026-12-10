import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import {
  ArrowRightIcon,
  Building2Icon,
  FileCheckIcon,
  ListTodoIcon,
  SearchIcon,
  TicketIcon,
  UserRoundIcon,
  type LucideIcon,
} from 'lucide-react';
import {
  createContext,
  type ReactElement,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { type To, useNavigate } from 'react-router';

import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '#components/ui/command';
import { Button } from '#components/ui/button';
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '#components/ui/sidebar';
import { Tooltip, TooltipContent, TooltipTrigger } from '#components/tooltip';

import { useApprovalFormat } from './approvals/format.js';
import type { ApprovalSummary } from './approvals/types.js';
import type { TaskSummary } from './tasks/types.js';
import { allTicketsLink } from './tickets/all-tickets-link.js';
import { useTicketFormat } from './tickets/format.js';
import type { TicketSummary } from './tickets/types.js';
import type { CompanySummary, ContactSummary } from './types.js';

/** How many of each kind the dialog shows; the rest are a click away, in the kind's own list. */
const PER_GROUP = 5;
/** Typing settles this long before a search is made. */
const SETTLE_MS = 200;

type GroupKey = 'tickets' | 'tasks' | 'approvals' | 'companies' | 'contacts';

/** A record found, as the dialog shows it. */
interface Hit {
  readonly id: string;
  readonly title: string;
  readonly detail: string;
  readonly to: To;
}

interface Group {
  readonly key: GroupKey;
  readonly total: number;
  readonly hits: readonly Hit[];
  /** The kind's own list, with the words searched. */
  readonly all: To;
}

/** One kind of record: the list it is read from, as its own page reads it, and how a row shows. */
interface Source {
  readonly key: GroupKey;
  readonly icon: LucideIcon;
  readonly path: (q: string) => string;
  readonly all: (q: string) => To;
  readonly hit: (row: never) => Hit;
}

const isMac =
  typeof navigator !== 'undefined' &&
  /Mac|iPhone|iPad/.test(navigator.platform);

const SHORTCUT = isMac ? '⌘K' : 'Ctrl K';

/** Whether the search's dialog is open, shared by every way of opening it. */
const SearchContext = createContext<{
  readonly setOpen: (open: boolean) => void;
} | null>(null);

/**
 * Search across tickets, tasks, approvals, companies and contacts, opened by the icon beside the brand
 * (`SearchBrandButton`), by Search first in the collapsed sidebar (`SearchNavButton`) or with ⌘K / Ctrl K on any
 * page. Each kind is read from its own list with the words typed, as that list searches them and within what the
 * viewer may see there; a kind whose page the viewer cannot open is not searched, and one its list refuses shows
 * nothing.
 */
export function GlobalSearchProvider({
  children,
}: {
  readonly children: ReactNode;
}): ReactElement {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);

  // ⌘K or Ctrl K opens it, or closes it again; not while a word is being composed, nor with other modifiers.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.isComposing || event.altKey || event.shiftKey) return;
      if (event.key.toLowerCase() !== 'k') return;
      if (!(isMac ? event.metaKey : event.ctrlKey)) return;
      event.preventDefault();
      setOpen((current) => !current);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const value = useMemo(() => ({ setOpen }), []);

  return (
    <SearchContext value={value}>
      {children}
      <CommandDialog
        open={open}
        onOpenChange={setOpen}
        title={t('globalSearch.label')}
        description={t('globalSearch.hint')}
        className='top-[12svh] sm:max-w-2xl'
      >
        {open ? <SearchPanel onDone={() => setOpen(false)} /> : null}
      </CommandDialog>
    </SearchContext>
  );
}

/**
 * The search's icon beside the brand, as the CRM has it: in the colour of the menu's own actions, its tooltip saying
 * the shortcut. On a phone it closes the sidebar's sheet first, so the dialog is not under it.
 */
export function SearchBrandButton(): ReactElement | null {
  const search = useContext(SearchContext);
  const { t } = useTranslation();
  const { isMobile, setOpenMobile } = useSidebar();
  if (!search) return null;
  const label = t('globalSearch.label');
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            aria-label={label}
            aria-keyshortcuts={isMac ? 'Meta+K' : 'Control+K'}
            // A larger box for the hover's ground, pulled back by its margin so the icon keeps its place.
            className='-m-1 size-7 rounded-md p-0 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground'
            onClick={() => {
              if (isMobile) setOpenMobile(false);
              search.setOpen(true);
            }}
            size='icon-sm'
            variant='ghost'
          />
        }
      >
        <SearchIcon />
      </TooltipTrigger>
      <TooltipContent side='bottom'>
        {isMobile ? label : `${label} · ${SHORTCUT}`}
      </TooltipContent>
    </Tooltip>
  );
}

/** The collapsed sidebar has no room beside its mark: there the search is the first entry, a group of its own. */
export function SearchNavButton(): ReactElement | null {
  const search = useContext(SearchContext);
  const { t } = useTranslation();
  const { isMobile, state } = useSidebar();
  if (!search || isMobile || state !== 'collapsed') return null;
  const label = t('globalSearch.nav');
  return (
    <SidebarGroup>
      <SidebarGroupContent>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              onClick={() => search.setOpen(true)}
              tooltip={{
                children: `${label} · ${SHORTCUT}`,
                role: 'tooltip',
                sideOffset: 8,
              }}
            >
              <SearchIcon />
              <span>{label}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

function SearchPanel({
  onDone,
}: {
  readonly onDone: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const navigate = useNavigate();
  const sources = useSources();
  const [value, setValue] = useState('');
  const [term, setTerm] = useState('');
  const [groups, setGroups] = useState<readonly Group[]>([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState('');

  useEffect(() => {
    const handle = window.setTimeout(() => setTerm(value.trim()), SETTLE_MS);
    return () => window.clearTimeout(handle);
  }, [value]);

  useEffect(() => {
    if (!term) {
      // oxlint-disable-next-line react/set-state-in-effect -- Clearing the term empties what the last search showed.
      setGroups([]);
      setLoading(false);
      return;
    }
    let current = true;
    setLoading(true);
    void Promise.allSettled(
      sources.map(async (source): Promise<Group> => {
        const { data, meta } = await api.request<{
          data: never[];
          meta: { total: number };
        }>({ path: source.path(term) });
        return {
          key: source.key,
          total: meta.total,
          hits: data.slice(0, PER_GROUP).map(source.hit),
          all: source.all(term),
        };
      }),
    ).then((settled) => {
      if (!current) return;
      // A kind its list refused, or could not read, is left out rather than failing the rest.
      const found = settled.flatMap((result) =>
        result.status === 'fulfilled' && result.value.total > 0
          ? [result.value]
          : [],
      );
      setGroups(found);
      setLoading(false);
      // The first record is chosen, so Enter opens it.
      setSelected(
        found[0]?.hits[0] ? itemValue(found[0], found[0].hits[0]) : '',
      );
    });
    return () => {
      current = false;
    };
  }, [api, sources, term]);

  const go = (to: To) => {
    onDone();
    void navigate(to);
  };

  return (
    // Filtered by the lists, not again here: what they found is what shows.
    <Command shouldFilter={false} value={selected} onValueChange={setSelected}>
      <CommandInput
        value={value}
        onValueChange={setValue}
        placeholder={t('globalSearch.placeholder')}
        aria-label={t('globalSearch.label')}
      />
      <CommandList className='max-h-[min(60svh,28rem)]'>
        {!term ? (
          <p className='px-3 py-6 text-center text-sm text-muted-foreground'>
            {t('globalSearch.hint')}
          </p>
        ) : (
          <CommandEmpty>
            {loading
              ? t('globalSearch.searching')
              : t('globalSearch.noResults', { q: term })}
          </CommandEmpty>
        )}
        {groups.map((group) => {
          const Icon = sources.find((s) => s.key === group.key)!.icon;
          return (
            <CommandGroup
              key={group.key}
              heading={`${t(`globalSearch.groups.${group.key}`)} · ${group.total}`}
            >
              {group.hits.map((hit) => (
                <CommandItem
                  key={hit.id}
                  className={NO_CHECK}
                  value={itemValue(group, hit)}
                  onSelect={() => go(hit.to)}
                >
                  <Icon className='text-muted-foreground' />
                  <span className='min-w-0 flex-1 truncate'>
                    <Highlight text={hit.title} term={term} />
                  </span>
                  {hit.detail ? (
                    <span className='max-w-[45%] shrink-0 truncate text-xs text-muted-foreground'>
                      {hit.detail}
                    </span>
                  ) : null}
                </CommandItem>
              ))}
              {group.total > group.hits.length ? (
                <CommandItem
                  className={NO_CHECK}
                  value={`${group.key}:all`}
                  onSelect={() => go(group.all)}
                >
                  <ArrowRightIcon className='text-muted-foreground' />
                  <span className='text-muted-foreground'>
                    {t('globalSearch.showAll', {
                      list: t(`globalSearch.groups.${group.key}`),
                    })}
                  </span>
                </CommandItem>
              ) : null}
            </CommandGroup>
          );
        })}
      </CommandList>
    </Command>
  );
}

/**
 * The primitive's item ends in a check mark, hidden unless the item is checked, which still takes its room: a result is
 * never checked, so its details reach the row's edge.
 */
const NO_CHECK = '[&>svg:last-child]:hidden';

const itemValue = (group: Group, hit: Hit) => `${group.key}:${hit.id}`;

/** The words searched for, in bold where they show in a title, whatever their case. */
function Highlight({
  text,
  term,
}: {
  readonly text: string;
  readonly term: string;
}): ReactNode {
  const at = text.toLowerCase().indexOf(term.toLowerCase());
  if (!term || at < 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <strong className='font-semibold'>
        {text.slice(at, at + term.length)}
      </strong>
      {text.slice(at + term.length)}
    </>
  );
}

/**
 * The kinds the viewer may search, each read as its page reads it: every ticket and task with `view`, or only their
 * own tasks and approvals without it.
 */
function useSources(): readonly Source[] {
  const { t } = useTranslation();
  const ticketFormat = useTicketFormat();
  const approvalFormat = useApprovalFormat();
  const page = (id: string) =>
    ({ resource: { type: 'page', id }, action: 'access' }) as const;
  const view = (id: string) =>
    ({ resource: { type: 'composite', id }, action: 'view' }) as const;
  const tickets = useCan(page('support.tickets')).can;
  const tasks = useCan(page('support.tasks')).can;
  const allTasks = useCan(view('support.tasks')).can;
  const approvals = useCan(page('support.approvals')).can;
  const allApprovals = useCan(view('support.approvals')).can;
  const companies = useCan(page('support.companies')).can;
  const contacts = useCan(page('support.contacts')).can;

  return useMemo(() => {
    const words = (q: string, extra: Record<string, string> = {}) =>
      new URLSearchParams({
        ...extra,
        q,
        page: '1',
        pageSize: String(PER_GROUP),
      }).toString();
    const listed = (path: string, q: string): To => ({
      pathname: path,
      search: new URLSearchParams({ q }).toString(),
    });
    const company = (
      named: {
        readonly name: string;
        readonly shortName?: string | null;
      } | null,
    ) => named?.shortName || named?.name || '';
    const taskView = allTasks ? 'all' : 'mine';
    const approvalView = allApprovals ? 'all' : 'mine';
    const all: (Source | false)[] = [
      tickets && {
        key: 'tickets',
        icon: TicketIcon,
        path: (q) => `tickets?${words(q, { view: 'all' })}`,
        all: (q) => listed('/tickets/everything', q),
        hit: (row: TicketSummary) => ({
          id: row.id,
          title: row.title,
          detail: [ticketFormat.number(row.number), company(row.company)]
            .filter(Boolean)
            .join(' · '),
          to: allTicketsLink(row),
        }),
      },
      tasks && {
        key: 'tasks',
        icon: ListTodoIcon,
        path: (q) => `tasks?${words(q, { view: taskView, status: 'all' })}`,
        all: (q) => listed(`/tasks/${taskView}`, q),
        hit: (row: TaskSummary) => ({
          id: row.id,
          title: row.title,
          detail: [
            t('tasks.numberLabel', { number: row.number }),
            row.owner?.name ?? '',
          ]
            .filter(Boolean)
            .join(' · '),
          to: `/tasks/${taskView}/${encodeURIComponent(row.id)}`,
        }),
      },
      approvals && {
        key: 'approvals',
        icon: FileCheckIcon,
        path: (q) => `approvals?${words(q, { view: approvalView })}`,
        all: (q) => listed(`/approvals/${approvalView}`, q),
        hit: (row: ApprovalSummary) => ({
          id: row.id,
          title: row.ticket
            ? `${approvalFormat.itemName(row.item)} · ${row.ticket.title}`
            : approvalFormat.itemName(row.item),
          detail: [
            t('approvals.numberLabel', { number: row.number }),
            row.applicant?.name ?? '',
          ]
            .filter(Boolean)
            .join(' · '),
          to: `/approvals/${approvalView}/${encodeURIComponent(row.id)}`,
        }),
      },
      companies && {
        key: 'companies',
        icon: Building2Icon,
        path: (q) => `companies?${words(q)}`,
        all: (q) => listed('/companies', q),
        hit: (row: CompanySummary) => ({
          id: row.id,
          title: row.name,
          detail:
            row.shortName && row.shortName !== row.name ? row.shortName : '',
          to: `/companies/${encodeURIComponent(row.id)}`,
        }),
      },
      contacts && {
        key: 'contacts',
        icon: UserRoundIcon,
        path: (q) => `contacts?${words(q)}`,
        all: (q) => listed('/contacts', q),
        hit: (row: ContactSummary) => ({
          id: row.id,
          title: row.name,
          detail: [company(row.company), row.email ?? row.phone ?? '']
            .filter(Boolean)
            .join(' · '),
          to: `/contacts/${encodeURIComponent(row.id)}`,
        }),
      },
    ];
    return all.filter((source): source is Source => Boolean(source));
  }, [
    t,
    ticketFormat,
    approvalFormat,
    tickets,
    tasks,
    allTasks,
    approvals,
    allApprovals,
    companies,
    contacts,
  ]);
}
