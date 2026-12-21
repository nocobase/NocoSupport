import {
  badgeCount,
  type AppClientBadge,
  type AppClientRouteIcon,
} from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { ChevronRight } from 'lucide-react';
import {
  createContext,
  useContext,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';
import { Link } from 'react-router';
import { cn } from 'cn';

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '#components/ui/collapsible';
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from '#components/ui/popover';
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from '#components/ui/sidebar';

import {
  routeKey,
  type RouteNavigationItem,
} from '../../routing/route-navigation.js';
import { Hint } from '#components/hint';

// The selected entry uses the theme's `--sidebar-primary` pair (`theme.md`), where shadcn's menu buttons use the
// hover color; the class is passed in, the primitive stays unchanged.
const SELECTED =
  'data-active:bg-sidebar-primary data-active:text-sidebar-primary-foreground data-active:hover:bg-sidebar-primary data-active:hover:text-sidebar-primary-foreground';

// A sub-menu keeps its indent on the left but reaches the row's right edge, so its entries' highlight and counts line
// up with the top-level entries'; the primitive's own right margin and padding are dropped from outside.
const SUB_MENU = 'mr-0 pr-0';

/**
 * A count the layout passes for a menu entry, in place of the one its route declares (`navigation.badge`). A number is
 * what waits on the viewer, such as unread messages or requests to decide; `live` is work under way, such as runs in
 * progress, with `hint` as its words for the tooltip and screen readers. Zero shows nothing.
 */
export type NavigationBadge =
  | number
  | { readonly count: number; readonly live: true; readonly hint: string };

/** Counts keyed by the route name of the entry they stand beside. */
export type NavigationBadges = Readonly<Record<string, NavigationBadge>>;

const NavigationBadgesContext = createContext<NavigationBadges>({});

export interface NavigationItemOverride {
  readonly label?: string;
  readonly icon?: AppClientRouteIcon;
}

export type NavigationItemOverrides = ReadonlyMap<
  string,
  NavigationItemOverride
>;

const NavigationItemOverridesContext = createContext<
  NavigationItemOverrides | undefined
>(undefined);

export function NavigationItemOverridesProvider({
  value,
  children,
}: {
  readonly value: NavigationItemOverrides | undefined;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <NavigationItemOverridesContext value={value}>
      {children}
    </NavigationItemOverridesContext>
  );
}

export function NavigationBadgesProvider({
  value,
  children,
}: {
  readonly value: NavigationBadges;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <NavigationBadgesContext value={value}>{children}</NavigationBadgesContext>
  );
}

const noBadge = (): AppClientBadge | undefined => undefined;

type DeclaredTone = NonNullable<AppClientBadge['tone']>;

/**
 * The entry's count: the one the layout passes for it, else the one its route declares. The declared hook is called on
 * every render either way, so the hooks of an entry stay the same while the layout's counts come and go.
 */
function useNavigationBadge(item: RouteNavigationItem): {
  readonly count: number;
  readonly live: boolean;
  readonly tone: DeclaredTone;
  readonly text: string;
} {
  const useDeclaredBadge = item.route.navigation?.badge ?? noBadge;
  const declared = useDeclaredBadge();
  const badge = useContext(NavigationBadgesContext)[item.route.name];
  if (typeof badge === 'object')
    return {
      count: badge.count,
      live: true,
      tone: 'default',
      text: badge.hint,
    };
  const count = badge ?? badgeCount(declared);
  return {
    count,
    live: false,
    tone: (badge === undefined && declared?.tone) || 'default',
    text: String(count),
  };
}

/**
 * Application addition (`.agents/rules/shell.md`): a group without a page of its own, folded, counts what its entries
 * count so what waits under it is not hidden; open, each entry shows its own.
 */
function useGroupBadge(item: RouteNavigationItem): {
  readonly count: number;
  readonly live: boolean;
  readonly tone: DeclaredTone;
  readonly text: string;
} {
  const badges = useContext(NavigationBadgesContext);
  let count = 0;
  for (const child of item.children) {
    const badge = badges[child.route.name];
    count += typeof badge === 'object' ? badge.count : (badge ?? 0);
  }
  // A plain number: the sum says how much waits, not that work is under way.
  return { count, live: false, tone: 'default', text: String(count) };
}

/**
 * A permission-filtered route tree as the sidebar's menu, drawn with shadcn's Sidebar primitives. A top-level group
 * with no page of its own is a section: a sidebar group under a small heading, its entries always shown. Nested groups
 * and parents with a page are collapsible sub-menus. In the desktop icon mode the labels and headings hide, every entry
 * carries its label as a tooltip, and an entry with children opens them in a popover.
 */
export function NavigationMenu({
  items,
  label,
  selectedKey,
  sections = true,
  before,
  badges = {},
}: {
  readonly items: readonly RouteNavigationItem[];
  readonly label: string;
  readonly selectedKey: string | undefined;
  /** `false` draws top-level groups as collapsible sub-menus too. */
  readonly sections?: boolean;
  /**
   * Application change: something drawn before every entry, a sidebar group of its own, such as Search in the
   * collapsed sidebar, which opens a dialog rather than a page, so no route's `navigation` can express it
   * (`client/pages/support/global-search.tsx`).
   */
  readonly before?: ReactNode;
  /**
   * Counts beside page entries, keyed by route name, at any depth. A route usually declares its own
   * (`navigation.badge`); a count given here, 0 included, replaces it.
   */
  readonly badges?: NavigationBadges;
}): ReactElement {
  // A group already divided into `section`s by the navigation stays one collapsible entry over them.
  const isSection = (item: RouteNavigationItem): boolean =>
    sections &&
    item.children.length > 0 &&
    !item.route.componentLoader &&
    !item.children.some((child) => child.section);
  // Consecutive plain entries share one sidebar group; each section is a group of its own.
  const runs: (RouteNavigationItem | RouteNavigationItem[])[] = [];
  for (const item of items) {
    const last = runs.at(-1);
    if (isSection(item)) runs.push(item);
    else if (Array.isArray(last) && !item.startGroup) last.push(item);
    else runs.push([item]);
  }
  return (
    <NavigationBadgesContext value={badges}>
      <nav aria-label={label}>
        {before}
        {runs.map((run) =>
          Array.isArray(run) ? (
            <SidebarGroup key={routeKey(run[0].route)}>
              <SidebarGroupContent>
                <SidebarMenu>
                  {run.map((item) => (
                    <NavigationItem
                      key={routeKey(item.route)}
                      item={item}
                      selectedKey={selectedKey}
                    />
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ) : (
            <NavigationGroup
              key={routeKey(run.route)}
              item={run}
              selectedKey={selectedKey}
            />
          ),
        )}
      </nav>
    </NavigationBadgesContext>
  );
}

/**
 * A top-level group with no page of its own, as a sidebar group under a heading, its entries always shown. A section
 * the navigation marks deeper in the tree (`section`) is a `NavigationSection` inside its menu instead.
 */
function NavigationGroup({
  item,
  selectedKey,
}: {
  readonly item: RouteNavigationItem;
  readonly selectedKey: string | undefined;
}): ReactElement {
  const contextOverride = useContext(NavigationItemOverridesContext)?.get(
    routeKey(item.route),
  );
  const label = useItemLabel(item, contextOverride?.label);
  return (
    <SidebarGroup aria-label={label}>
      <SidebarGroupLabel>{label}</SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu>
          {item.children.map((child) => (
            <NavigationItem
              key={routeKey(child.route)}
              item={child}
              selectedKey={selectedKey}
            />
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

/** Navigation sections are labels with direct links, rather than another collapsible menu level. */
function NavigationSection({
  item,
  selectedKey,
  onNavigate,
  inPopover = false,
}: ItemProps): ReactElement {
  const contextOverride = useContext(NavigationItemOverridesContext)?.get(
    routeKey(item.route),
  );
  const label = useItemLabel(item, contextOverride?.label);
  if (item.fold && !inPopover)
    return (
      <FoldedSection
        item={item}
        label={label}
        selectedKey={selectedKey}
        onNavigate={onNavigate}
      />
    );
  return (
    <SidebarMenuItem className='not-first:mt-1.5'>
      <SidebarGroup role='group' aria-label={label} className='p-0'>
        <SidebarGroupLabel
          className={
            inPopover
              ? 'text-sidebar-foreground/50 group-data-[collapsible=icon]:mt-0 group-data-[collapsible=icon]:opacity-100'
              : 'text-sidebar-foreground/50'
          }
        >
          {label}
        </SidebarGroupLabel>
        <SidebarGroupContent>
          <SidebarMenu className='gap-0.5'>
            {item.children.map((child) => (
              <NavigationSubItem
                key={routeKey(child.route)}
                item={child}
                selectedKey={selectedKey}
                onNavigate={onNavigate}
              />
            ))}
          </SidebarMenu>
        </SidebarGroupContent>
      </SidebarGroup>
    </SidebarMenuItem>
  );
}

const foldStorageKey = (item: RouteNavigationItem): string =>
  `nocobase:sidebar:section:${item.route.name}`;

// A section that first shows open remembers being put away; one that first shows folded, such as a long list of tags,
// starts folded on every visit, so only a section the person asked to keep out of sight is remembered.
function readFold(item: RouteNavigationItem): boolean {
  if (item.fold !== 'open') return false;
  try {
    return localStorage.getItem(foldStorageKey(item)) !== 'closed';
  } catch {
    return true;
  }
}

function writeFold(item: RouteNavigationItem, open: boolean): void {
  if (item.fold !== 'open') return;
  try {
    localStorage.setItem(foldStorageKey(item), open ? 'open' : 'closed');
  } catch {
    // The choice just lasts until the page is left.
  }
}

/**
 * Application addition (`.agents/rules/shell.md`): a section its heading folds and opens, first as `fold` says (an open
 * one as this browser last left it), which opens by itself on holding the page shown.
 */
function FoldedSection({
  item,
  label,
  selectedKey,
  onNavigate,
}: {
  readonly item: RouteNavigationItem;
  readonly label: string;
  readonly selectedKey: string | undefined;
  readonly onNavigate?: () => void;
}): ReactElement {
  const selected = containsSelection(item, selectedKey);
  const [fold, setFold] = useState(() => ({
    key: selectedKey,
    open: selected || readFold(item),
  }));
  if (fold.key !== selectedKey)
    setFold({ key: selectedKey, open: selected || fold.open });
  return (
    <Collapsible
      open={fold.open}
      onOpenChange={(open) => {
        writeFold(item, open);
        setFold({ key: selectedKey, open });
      }}
      render={<SidebarMenuItem className='not-first:mt-1.5' />}
    >
      <SidebarGroup role='group' aria-label={label} className='p-0'>
        <SidebarGroupLabel
          render={<CollapsibleTrigger />}
          className='w-full cursor-pointer text-sidebar-foreground/50 hover:text-sidebar-foreground'
        >
          <span>{label}</span>
          <ChevronRight
            aria-hidden='true'
            className={cn(
              'ml-auto size-3.5 transition-transform',
              fold.open && 'rotate-90',
            )}
          />
        </SidebarGroupLabel>
        <CollapsibleContent>
          <SidebarGroupContent>
            <SidebarMenu className='gap-0.5'>
              {item.children.map((child) => (
                <NavigationSubItem
                  key={routeKey(child.route)}
                  item={child}
                  selectedKey={selectedKey}
                  onNavigate={onNavigate}
                />
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </CollapsibleContent>
      </SidebarGroup>
    </Collapsible>
  );
}

function useItemLabel(item: RouteNavigationItem, override?: string): string {
  const { t } = useTranslation(item.route.packageName || undefined);
  if (override !== undefined) return override;
  const title = item.route.navigation?.title ?? '';
  return t(title, { defaultValue: title });
}

/** Closes the phone's sheet once an entry is chosen; the desktop sidebar stays as it is. */
function useCloseOnNavigate(): () => void {
  const { isMobile, setOpenMobile } = useSidebar();
  return () => {
    if (isMobile) setOpenMobile(false);
  };
}

export interface ItemProps {
  readonly item: RouteNavigationItem;
  readonly selectedKey: string | undefined;
  /** Rendered inside the icon mode's popover, where tooltips and the icon mode's popovers do not apply. */
  readonly inPopover?: boolean;
  readonly onNavigate?: () => void;
  /** Optional display label overriding the route's own `navigation.title`. */
  readonly labelOverride?: string;
  /** Optional icon overriding the route's own `navigation.icon`. */
  readonly iconOverride?: AppClientRouteIcon;
}

/** One top-level entry of a menu: a link, a collapsible sub-menu, or in the icon mode a popover of its children. */
export function NavigationItem({
  item,
  selectedKey,
  inPopover = false,
  onNavigate,
  labelOverride,
  iconOverride,
}: ItemProps): ReactElement | null {
  const { state, isMobile } = useSidebar();
  const closeSheet = useCloseOnNavigate();
  const navigate = onNavigate ?? closeSheet;
  const contextOverride = useContext(NavigationItemOverridesContext)?.get(
    routeKey(item.route),
  );
  const label = useItemLabel(item, labelOverride ?? contextOverride?.label);
  const Icon =
    iconOverride ?? contextOverride?.icon ?? item.route.navigation?.icon;
  const isSelected = routeKey(item.route) === selectedKey;
  const children = item.children;
  const disclosure = useDisclosure(item, selectedKey);
  const badge = useNavigationBadge(item);
  const counted = badge.count > 0 ? `${label} · ${badge.text}` : null;
  const group = useGroupBadge(item);
  const folded =
    !disclosure.expanded && group.count > 0 ? group : { ...group, count: 0 };
  const tooltip = inPopover
    ? undefined
    : { children: label, role: 'tooltip', sideOffset: 8 };

  if (item.section)
    return (
      <NavigationSection
        item={item}
        selectedKey={selectedKey}
        onNavigate={navigate}
        inPopover={inPopover}
      />
    );

  if (children.length > 0 && state === 'collapsed' && !isMobile && !inPopover)
    return (
      <SidebarMenuItem>
        <NavigationPopover
          item={item}
          label={label}
          name={counted ?? label}
          iconOverride={Icon}
          selectedKey={selectedKey}
        />
        {badge.count > 0 && <EntryBadge {...badge} dot />}
      </SidebarMenuItem>
    );

  if (children.length === 0 && !item.route.componentLoader) return null;

  const link = item.route.componentLoader ? (
    <Link
      to={item.route.path}
      onClick={navigate}
      aria-current={isSelected ? 'page' : undefined}
    />
  ) : undefined;

  if (children.length === 0)
    return (
      <SidebarMenuItem>
        <SidebarMenuButton
          render={link}
          isActive={isSelected}
          // A counted entry is named with its count, as its tooltip shows it.
          aria-label={counted ?? undefined}
          tooltip={
            tooltip && counted ? { ...tooltip, children: counted } : tooltip
          }
          className={SELECTED}
        >
          {Icon ? <Icon /> : null}
          <span>{label}</span>
        </SidebarMenuButton>
        {badge.count > 0 && (
          <EntryBadge
            {...badge}
            dot={state === 'collapsed' && !isMobile && !inPopover}
          />
        )}
      </SidebarMenuItem>
    );

  return (
    <Collapsible
      open={disclosure.expanded}
      onOpenChange={disclosure.setExpanded}
      render={<SidebarMenuItem />}
    >
      {link ? (
        <>
          <SidebarMenuButton
            render={link}
            isActive={isSelected}
            aria-label={counted ?? undefined}
            tooltip={
              tooltip && counted ? { ...tooltip, children: counted } : tooltip
            }
            // `styles.css` leaves room for the count left of the disclosure arrow.
            className={SELECTED}
          >
            {Icon ? <Icon /> : null}
            <span>{label}</span>
          </SidebarMenuButton>
          {counted ? <EntryBadge {...badge} dot={false} beside /> : null}
          <SidebarMenuAction
            render={<CollapsibleTrigger />}
            aria-label={label}
            className='data-panel-open:rotate-90'
          >
            <ChevronRight />
          </SidebarMenuAction>
        </>
      ) : (
        <>
          <SidebarMenuButton
            render={<CollapsibleTrigger />}
            aria-label={
              folded.count > 0 ? `${label} · ${folded.text}` : undefined
            }
            tooltip={tooltip}
          >
            {Icon ? <Icon /> : null}
            <span>{label}</span>
          </SidebarMenuButton>
          {/* Application change: the chevron takes the place a parent page's toggle has, so every group's chevron
              lines up; the whole row stays the toggle. */}
          <SidebarMenuAction
            render={<span aria-hidden />}
            className='pointer-events-none group-data-open/menu-item:rotate-90'
          >
            <ChevronRight />
          </SidebarMenuAction>
          {folded.count > 0 && (
            // Left of the chevron, which keeps the row's end.
            <EntryBadge {...folded} dot={false} className='right-7' />
          )}
        </>
      )}
      <CollapsibleContent>
        <SidebarMenuSub className={SUB_MENU}>
          {children.map((child) => (
            <NavigationSubItem
              key={routeKey(child.route)}
              item={child}
              selectedKey={selectedKey}
              onNavigate={navigate}
            />
          ))}
        </SidebarMenuSub>
      </CollapsibleContent>
    </Collapsible>
  );
}

/**
 * An entry's count at the row's end, on a round ground of its own; work under way in the primary color behind a
 * pulsing dot. The primitive hides it in the icon mode, where a dot on the icon's corner keeps it noticed and the
 * tooltip carries the count. The words are the entry's, so this is hidden from screen readers.
 */
function EntryBadge({
  count,
  live,
  tone,
  text,
  dot,
  className = '',
  beside = false,
}: {
  readonly count: number;
  readonly live: boolean;
  /** A declared badge's tone: `attention` in the primary color, `danger` in red. */
  readonly tone: DeclaredTone;
  readonly text: string;
  readonly dot: boolean;
  readonly className?: string;
  /** The row also has a disclosure arrow at its end, so the count sits left of it. */
  readonly beside?: boolean;
}): ReactElement {
  return (
    <>
      <SidebarMenuBadge
        aria-hidden
        title={live ? text : undefined}
        className={`${badgeTone({ live, tone })}${beside ? ' right-8' : ''} ${className}`}
      >
        <BadgeCount count={count} live={live} />
      </SidebarMenuBadge>
      {dot && (
        <span
          aria-hidden
          data-slot='navigation-badge-dot'
          className={`pointer-events-none absolute top-1 right-1 size-2 rounded-full ${tone === 'danger' && !live ? 'bg-destructive' : 'bg-primary'} ${live ? PULSE : ''}`}
        />
      )}
    </>
  );
}

/**
 * A sub-menu entry's count, at the end of its row inside the link, in the same colors as a top-level entry's. The
 * words are the entry's, so this is hidden from screen readers.
 */
function SubEntryBadge({
  count,
  live,
  tone,
  text,
}: {
  readonly count: number;
  readonly live: boolean;
  readonly tone: DeclaredTone;
  readonly text: string;
}): ReactElement {
  return (
    <Hint
      text={live ? text : undefined}
      render={
        <span
          aria-hidden
          data-slot='navigation-sub-badge'
          className={`ml-auto flex h-5 min-w-5 shrink-0 items-center justify-center px-1 text-xs font-medium tabular-nums ${badgeTone({ live, tone })}`}
        />
      }
    >
      <BadgeCount count={count} live={live} />
    </Hint>
  );
}

const PULSE = 'animate-pulse motion-reduce:animate-none';

/** The colors of an entry's count: work under way, a declared `attention` tone, or a neutral count. */
function badgeTone({
  live,
  tone,
}: {
  readonly live: boolean;
  readonly tone: DeclaredTone;
}): string {
  // A count is a number with no background (at the user's request): a tone that needs attention or is live says so
  // in the primary color alone, and a plain one is muted beside its label.
  if (live)
    return 'gap-1 px-1 text-primary peer-hover/menu-button:text-primary peer-data-active/menu-button:text-primary';
  if (tone === 'danger')
    return 'px-1 font-semibold text-destructive peer-hover/menu-button:text-destructive peer-data-active/menu-button:text-destructive';
  if (tone === 'attention')
    return 'px-1 font-semibold text-primary peer-hover/menu-button:text-primary peer-data-active/menu-button:text-primary';
  return 'px-1 text-muted-foreground';
}

function BadgeCount({
  count,
  live,
}: {
  readonly count: number;
  readonly live: boolean;
}): ReactElement {
  return (
    <>
      {live && <span className={`size-1.5 rounded-full bg-primary ${PULSE}`} />}
      {count > 99 ? '99+' : count}
    </>
  );
}

/** An entry inside a sub-menu: a link, or a collapsible sub-menu of its own. */
export function NavigationSubItem({
  item,
  selectedKey,
  onNavigate,
  labelOverride,
  iconOverride,
}: ItemProps): ReactElement | null {
  const contextOverride = useContext(NavigationItemOverridesContext)?.get(
    routeKey(item.route),
  );
  const label = useItemLabel(item, labelOverride ?? contextOverride?.label);
  const Icon =
    iconOverride ?? contextOverride?.icon ?? item.route.navigation?.icon;
  const isSelected = routeKey(item.route) === selectedKey;
  const disclosure = useDisclosure(item, selectedKey);
  const badge = useNavigationBadge(item);
  const children = item.children;
  if (item.section)
    return (
      <NavigationSection
        item={item}
        selectedKey={selectedKey}
        onNavigate={onNavigate}
      />
    );
  if (children.length === 0 && !item.route.componentLoader) return null;

  const link = item.route.componentLoader ? (
    <Link
      to={item.route.path}
      onClick={onNavigate}
      aria-current={isSelected ? 'page' : undefined}
    />
  ) : undefined;
  // A page entry, with or without a sub-menu of its own, carries its count at the end of the link.
  const counted = link && badge.count > 0 ? `${label} · ${badge.text}` : null;
  const content = (
    <>
      {Icon ? <Icon /> : null}
      {counted ? (
        <>
          <span className='min-w-0 truncate'>{label}</span>
          <SubEntryBadge {...badge} />
        </>
      ) : (
        <span>{label}</span>
      )}
    </>
  );

  if (children.length === 0)
    return (
      <SidebarMenuSubItem>
        <SidebarMenuSubButton
          render={link}
          isActive={isSelected}
          // A counted entry is named with its count, as a top-level entry is.
          aria-label={counted ?? undefined}
          className={SELECTED}
        >
          {content}
        </SidebarMenuSubButton>
      </SidebarMenuSubItem>
    );

  return (
    <Collapsible
      open={disclosure.expanded}
      onOpenChange={disclosure.setExpanded}
      render={<SidebarMenuSubItem />}
    >
      {link ? (
        <>
          <SidebarMenuSubButton
            render={link}
            isActive={isSelected}
            aria-label={counted ?? undefined}
            className={`${SELECTED} pr-8!`}
          >
            {content}
          </SidebarMenuSubButton>
          <SidebarMenuAction
            render={<CollapsibleTrigger />}
            aria-label={label}
            className='top-1 data-panel-open:rotate-90'
          >
            <ChevronRight />
          </SidebarMenuAction>
        </>
      ) : (
        <SidebarMenuSubButton render={<CollapsibleTrigger />}>
          {Icon ? <Icon /> : null}
          <span>{label}</span>
          <ChevronRight className='ml-auto transition-transform in-data-panel-open:rotate-90' />
        </SidebarMenuSubButton>
      )}
      <CollapsibleContent>
        <SidebarMenuSub className={SUB_MENU}>
          {children.map((child) => (
            <NavigationSubItem
              key={routeKey(child.route)}
              item={child}
              selectedKey={selectedKey}
              onNavigate={onNavigate}
            />
          ))}
        </SidebarMenuSub>
      </CollapsibleContent>
    </Collapsible>
  );
}

/**
 * A disclosure that opens when the selection moves into it and otherwise keeps what the person chose, so navigating
 * elsewhere does not discard other groups' state.
 */
function useDisclosure(
  item: RouteNavigationItem,
  selectedKey: string | undefined,
): { expanded: boolean; setExpanded: (expanded: boolean) => void } {
  const selected = containsSelection(item, selectedKey);
  const [disclosure, setDisclosure] = useState({
    key: selectedKey,
    expanded: selected,
  });
  if (disclosure.key !== selectedKey)
    setDisclosure({
      key: selectedKey,
      expanded: selected || disclosure.expanded,
    });
  return {
    expanded: disclosure.expanded,
    setExpanded: (expanded) => setDisclosure({ key: selectedKey, expanded }),
  };
}

function containsSelection(
  item: RouteNavigationItem,
  id: string | undefined,
): boolean {
  return (
    routeKey(item.route) === id ||
    item.children.some((child) => containsSelection(child, id))
  );
}

/**
 * The icon mode's entry with children: the icon opens its children in a popover on hover or keyboard focus, as a
 * tooltip cannot hold links. A parent with a page of its own stays a link, and a group holding the selected page is
 * highlighted.
 */
function NavigationPopover({
  item,
  label,
  name,
  iconOverride,
  selectedKey,
}: {
  readonly item: RouteNavigationItem;
  readonly label: string;
  /** The entry's accessible name: its label, with its count when it has one. */
  readonly name: string;
  readonly iconOverride?: AppClientRouteIcon;
  readonly selectedKey: string | undefined;
}): ReactElement {
  const [open, setOpen] = useState(false);
  const restoringFocusRef = useRef(false);
  const Icon = iconOverride ?? item.route.navigation?.icon;
  const page = Boolean(item.route.componentLoader);
  const close = () => setOpen(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <SidebarMenuButton
        isActive={containsSelection(item, selectedKey)}
        className={`${SELECTED} data-popup-open:bg-sidebar-accent data-popup-open:text-sidebar-accent-foreground`}
        render={
          <PopoverTrigger
            openOnHover
            delay={0}
            closeDelay={0}
            onClick={
              page
                ? (event) => {
                    event.preventBaseUIHandler();
                    close();
                  }
                : undefined
            }
            onFocus={(event) => {
              if (restoringFocusRef.current) {
                restoringFocusRef.current = false;
                return;
              }
              if (event.currentTarget.matches(':focus-visible')) setOpen(true);
            }}
            nativeButton={!page}
            role={page ? 'link' : undefined}
            render={
              page ? (
                <Link
                  to={item.route.path}
                  aria-current={
                    routeKey(item.route) === selectedKey ? 'page' : undefined
                  }
                />
              ) : (
                <button type='button' />
              )
            }
          />
        }
        aria-label={name}
      >
        {Icon ? <Icon /> : <span>{label}</span>}
      </SidebarMenuButton>
      <PopoverContent
        side='right'
        align='start'
        sideOffset={8}
        initialFocus={false}
        // Returning focus after Escape must not reopen the popup.
        finalFocus={(interaction) => {
          restoringFocusRef.current = interaction === 'keyboard';
          return interaction === 'keyboard';
        }}
        className='max-h-(--available-height) w-max min-w-40 max-w-sm gap-0.5 overflow-y-auto border border-sidebar-border bg-sidebar p-1.5 text-sidebar-foreground shadow-lg'
      >
        <PopoverTitle className='px-2 pt-1 pb-0.5 text-xs font-medium whitespace-nowrap text-muted-foreground'>
          {label}
        </PopoverTitle>
        <SidebarMenu>
          {item.children.map((child) => (
            <NavigationItem
              key={routeKey(child.route)}
              item={child}
              selectedKey={selectedKey}
              inPopover
              onNavigate={close}
            />
          ))}
        </SidebarMenu>
      </PopoverContent>
    </Popover>
  );
}
