import { useTranslation } from '@nocobase/i18n/client';
import { FunnelIcon } from 'lucide-react';
import {
  type ReactElement,
  type ReactNode,
  type Ref,
  useEffect,
  useId,
  useImperativeHandle,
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

export interface ListToolbarProps {
  /**
   * The left of the first row: the search box, and anything that is not a filter and stays visible while the filters
   * are closed (a view selector, Reset sort).
   */
  readonly search: ReactNode;
  /** The filter controls and the list's Clear filters button, shown only while the panel is open. */
  readonly filters: ReactNode;
  /**
   * How many filters are applied, the search box excluded. Shown as a count on the toggle and in its name, so applied
   * filters stay visible while the panel is closed.
   */
  readonly activeCount: number;
  /** Items at the right of the first row, before the toggle (the loading spinner). */
  readonly actions?: ReactNode;
  /** Items after the toggle: the toolbar's Refresh, which stays the last action (guideline R4). */
  readonly trailing?: ReactNode;
  /** Shown under the first row and the panel whether or not the panel is open: the removable filter chips. */
  readonly chips?: ReactNode;
  /**
   * Controls the panel from the page, for a page that opens it itself (an empty state's "Show all" that then focuses
   * a filter). Without it the toolbar keeps its own state, closed on every load.
   */
  readonly open?: boolean;
  readonly onOpenChange?: (open: boolean) => void;
  /** The toggle button, for a page that puts focus back on it (a removed chip while the panel is closed). */
  readonly toggleRef?: Ref<HTMLButtonElement>;
  readonly className?: string;
}

/**
 * A list page's toolbar: the search box on the left; the page's actions, the filter toggle and Refresh on the right.
 * The filters sit in a second row that the toggle opens and closes; it is closed on every page load, even when the URL
 * carries filters, which the toggle's count shows. Opening is local state and never changes the URL. Opened by the
 * toggle, focus moves to the panel's first control; closed by it, focus stays on the toggle. Escape inside the panel
 * does not close it, since the selects in it use Escape.
 */
export function ListToolbar({
  search,
  filters,
  activeCount,
  actions,
  trailing,
  chips,
  open: openProp,
  onOpenChange,
  toggleRef,
  className,
}: ListToolbarProps): ReactElement {
  const { t } = useTranslation();
  const panelId = useId();
  const [ownOpen, setOwnOpen] = useState(false);
  const open = openProp ?? ownOpen;
  const panelRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  // Set when the toggle opens the panel, so focus moves into it once it has rendered; a page opening it does not.
  const focusPanelRef = useRef(false);

  // The page's `toggleRef` reaches the same button.
  useImperativeHandle(toggleRef, () => buttonRef.current as HTMLButtonElement);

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

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <div className='flex items-center gap-2'>
        <div className='flex min-w-0 flex-1 flex-wrap items-center gap-2'>
          {search}
        </div>
        <div className='flex shrink-0 items-center gap-2'>
          {actions}
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  ref={buttonRef}
                  variant='outline'
                  size='icon'
                  className='relative'
                  aria-label={label}
                  aria-expanded={open}
                  aria-controls={panelId}
                  onClick={toggle}
                />
              }
            >
              <FunnelIcon />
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
          {trailing}
        </div>
      </div>
      {open ? (
        <div
          ref={panelRef}
          id={panelId}
          role='group'
          aria-label={t('listToolbar.filters')}
          className='flex flex-wrap items-center gap-2'
        >
          {filters}
        </div>
      ) : null}
      {chips}
    </div>
  );
}
