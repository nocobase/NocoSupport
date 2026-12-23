import { useTranslation } from '@nocobase/i18n/client';
import { SearchIcon } from 'lucide-react';
import {
  createContext,
  lazy,
  Suspense,
  type ReactElement,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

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

const SearchDialog = lazy(() => import('./global-search-dialog.js'));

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
  const [open, setOpen] = useState(false);
  // Keep the dialog mounted after first use for its exit transition and focus return.
  const [opened, setOpened] = useState(false);
  if (open && !opened) setOpened(true);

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
      {opened ? (
        <Suspense fallback={null}>
          <SearchDialog open={open} setOpen={setOpen} />
        </Suspense>
      ) : null}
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
