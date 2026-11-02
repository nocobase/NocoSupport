import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement, ReactNode } from 'react';

import { cn } from 'cn';

import type { ListToolbarState } from '#hooks/use-list-toolbar';

export interface ListToolbarProps {
  readonly state: ListToolbarState;
  /** The search box, first in the panel. */
  readonly search: ReactNode;
  /** The filter controls and the list's Clear filters button, after the search box. */
  readonly filters: ReactNode;
  /** What is not a filter yet stays visible while the panel is closed, such as Reset sort. */
  readonly persistent?: ReactNode;
  /** Shown under the panel whether or not it is open: the removable filter chips. */
  readonly chips?: ReactNode;
  /**
   * For a list inside a tab, with no page header of its own: the toolbar draws a row with `persistent` on the left
   * and `actions` (the loading spinner), the toggle and `trailing` (Refresh, the last action, guideline R4) on the
   * right. A page list leaves it out and puts the toggle, the spinner and Refresh in its header.
   */
  readonly embedded?: {
    readonly actions?: ReactNode;
    readonly trailing?: ReactNode;
  };
  readonly className?: string;
}

/**
 * A list's filter panel under the page header: the search box first, then the filters, shown while the toggle is
 * open. Escape inside the panel does not close it, since the selects in it use Escape.
 */
export function ListToolbar({
  state,
  search,
  filters,
  persistent,
  chips,
  embedded,
  className,
}: ListToolbarProps): ReactElement | null {
  const { t } = useTranslation();
  const row = embedded ? (
    <div className='flex items-center gap-2'>
      <div className='flex min-w-0 flex-1 flex-wrap items-center gap-2'>
        {persistent}
      </div>
      <div className='flex shrink-0 items-center gap-2'>
        {embedded.actions}
        {state.toggle}
        {embedded.trailing}
      </div>
    </div>
  ) : persistent ? (
    <div className='flex flex-wrap items-center gap-2'>{persistent}</div>
  ) : null;
  if (!row && !state.open && !chips) return null;
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      {row}
      {state.open ? (
        <div
          // The state holds a callback ref and an id, no ref object; the compiler cannot see through the hook.
          // eslint-disable-next-line react-hooks/refs
          ref={state.setPanel}
          // eslint-disable-next-line react-hooks/refs
          id={state.panelId}
          role='group'
          aria-label={t('listToolbar.filters')}
          className='flex flex-wrap items-center gap-2'
        >
          {search}
          {filters}
        </div>
      ) : null}
      {chips}
    </div>
  );
}
