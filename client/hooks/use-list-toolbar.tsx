import { useTranslation } from '@nocobase/i18n/client';
import { FunnelIcon } from 'lucide-react';
import {
  type ReactElement,
  type Ref,
  type RefObject,
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import { Button } from '#components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '#components/ui/tooltip';
import { cn } from 'cn';

/** What the panel's first control can be: a select's trigger, a picker's input, a plain button or link. */
const FOCUSABLE =
  'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

export interface UseListToolbarOptions {
  /**
   * How many filters are applied, a search included. Shown as a count on the toggle and in its name, so what narrows
   * the list stays visible while the panel is closed.
   */
  readonly activeCount: number;
  /**
   * Controls the panel from the page, for a page that opens it itself (an empty state's "Show all" that then focuses
   * a filter). Without it the toolbar keeps its own state, closed on every load.
   */
  readonly open?: boolean;
  readonly onOpenChange?: (open: boolean) => void;
  /** The toggle button, for a page that puts focus back on it (a removed chip while the panel is closed). */
  readonly toggleRef?: Ref<HTMLButtonElement>;
  /**
   * The page's ref on its search box, which the panel holds. While the panel is closed the box is not there, so the
   * ref answers the toggle instead: a page that puts focus back on its search (after a delete, a reload, Clear
   * filters) lands on the toggle rather than losing it.
   */
  readonly searchRef?: RefObject<HTMLElement | null>;
  /**
   * `compact`: a small borderless toggle, for beside a page's name in the layout header next to other small icon
   * buttons; `default`: the outlined icon button.
   */
  readonly appearance?: 'default' | 'compact';
}

/** The filter toggle and the panel it opens, shared by `ListToolbar` and the place the page puts the toggle. */
export interface ListToolbarState {
  readonly open: boolean;
  /** The toggle: in the page header's actions, before the create button; `ListToolbar` places it for an embedded list. */
  readonly toggle: ReactElement;
  readonly panelId: string;
  /** The panel's element, as `ListToolbar` renders it. */
  readonly setPanel: (element: HTMLDivElement | null) => void;
}

/**
 * A list page's filter toggle. The page puts `toggle` in its header's actions, before the create button, and passes
 * the state to `ListToolbar`, which draws the panel under the header. The panel is closed on every page load, even
 * when the URL carries filters, which the toggle's count shows. Opening is local state and never changes the URL.
 * Opened by the toggle, focus moves to the panel's first control (the search box); closed by it, focus stays on the
 * toggle.
 */
export function useListToolbar({
  activeCount,
  open: openProp,
  onOpenChange,
  toggleRef,
  searchRef,
  appearance = 'default',
}: UseListToolbarOptions): ListToolbarState {
  const { t } = useTranslation();
  const panelId = useId();
  const [ownOpen, setOwnOpen] = useState(false);
  const open = openProp ?? ownOpen;
  const panelRef = useRef<HTMLDivElement | null>(null);
  const setPanel = useCallback((element: HTMLDivElement | null) => {
    panelRef.current = element;
  }, []);
  const buttonRef = useRef<HTMLButtonElement>(null);
  // Set when the toggle opens the panel, so focus moves into it once it has rendered; a page opening it does not.
  const focusPanelRef = useRef(false);

  // The page's `toggleRef` reaches the same button.
  useImperativeHandle(toggleRef, () => buttonRef.current as HTMLButtonElement);

  // The search ref falls back to the toggle while the box is not rendered (see `searchRef`).
  useLayoutEffect(() => {
    if (!searchRef) return;
    let box = searchRef.current;
    Object.defineProperty(searchRef, 'current', {
      configurable: true,
      get: () => box ?? buttonRef.current,
      set: (element: HTMLElement | null) => {
        box = element;
      },
    });
    return () => {
      Object.defineProperty(searchRef, 'current', {
        configurable: true,
        writable: true,
        value: box,
      });
    };
  }, [searchRef]);

  useEffect(() => {
    if (!open || !focusPanelRef.current) return;
    focusPanelRef.current = false;
    panelRef.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
  }, [open]);

  function toggle(): void {
    const next = !open;
    focusPanelRef.current = next;
    if (openProp === undefined) setOwnOpen(next);
    onOpenChange?.(next);
    if (!next) buttonRef.current?.focus();
  }

  const label =
    activeCount > 0
      ? t('listToolbar.filtersApplied', { count: activeCount })
      : t('listToolbar.filters');

  return {
    open,
    panelId,
    setPanel,
    toggle: (
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              ref={buttonRef}
              variant={appearance === 'compact' ? 'ghost' : 'outline'}
              size={appearance === 'compact' ? 'icon-xs' : 'icon'}
              className={cn(
                'relative',
                appearance === 'compact' && 'text-muted-foreground',
              )}
              aria-label={label}
              aria-expanded={open}
              aria-controls={panelId}
              onClick={toggle}
            />
          }
        >
          <FunnelIcon
            className={appearance === 'compact' ? 'size-3.5' : undefined}
          />
          {activeCount > 0 ? (
            <span
              aria-hidden
              data-slot='list-toolbar-count'
              className='absolute -top-1.5 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[0.625rem] leading-none font-medium text-primary-foreground tabular-nums'
            >
              {activeCount}
            </span>
          ) : null}
        </TooltipTrigger>
        <TooltipContent>{label}</TooltipContent>
      </Tooltip>
    ),
  };
}
