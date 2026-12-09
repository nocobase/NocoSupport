import { ArrowDownIcon, ArrowUpIcon, ChevronsUpDownIcon } from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';

import { useStuck } from '#hooks/use-stuck';
import { cn } from 'cn';

// The title row over a list of ruled rows and its sortable titles; the rows' frame is in `list-row-styles.ts`.

/**
 * The titles over the rows, on wide screens where the rows' parts sit side by side. Pinned to the top while the page
 * scrolls, so the titles (and their sorting) stay in view down the list; its band spans the whole width (pulled over
 * the page's side padding, 2rem from `md`) with the titles kept in line with the rows, and it sits a little closer
 * under the page's heading than the page's section gap. It is clear over the page until it sticks, then takes the
 * page's ground so the rows pass under it. Layered above the rows but under a record's page opened over the list
 * (`RouteChildPage`, z-10).
 */
export function RowTitles({
  children,
}: {
  readonly children: ReactNode;
}): ReactElement {
  const [ref, stuck] = useStuck<HTMLDivElement>();
  return (
    <div
      ref={ref}
      data-stuck={stuck || undefined}
      // Ruled above and below: the titles parted from the page's heading as from the rows. Under a list's New row
      // (`QuickCreateRow`), which takes their place at the top with its rules, they follow it with no rule of their own
      // above; stuck to the top while scrolling, they carry one again.
      // On a phone, where a row lays its parts out on lines of its own, the titles are not shown: only their rule above
      // the first row stays, edge to edge as the rows' own.
      className='sticky top-0 z-[5] -mx-4 flex items-center gap-5 border-y px-4 pt-3 pb-2 text-xs font-medium text-muted-foreground transition-colors data-stuck:bg-background max-md:h-0 max-md:border-b-0 max-md:py-0 max-md:[&>*]:hidden sm:-mx-6 sm:px-6 md:-mx-8 md:-mt-4 md:px-8 md:[[data-slot=quick-create]+&]:mt-0 [[data-slot=quick-create]+&:not([data-stuck])]:border-t-transparent'
    >
      {children}
    </div>
  );
}

/**
 * A column title that orders the list by it: the most first, and clicked again, the least first. The arrow marks the
 * current order and its direction. `end`: for a column whose values sit at its right edge, the arrow goes before the
 * title, so the title's last letter lines up with the values' as a left-aligned title's first does.
 */
export function SortTitle({
  label,
  active,
  desc,
  onClick,
  end = false,
}: {
  readonly label: string;
  readonly active: boolean;
  readonly desc: boolean;
  readonly onClick: () => void;
  readonly end?: boolean;
}): ReactElement {
  const arrow = active ? (
    desc ? (
      <ArrowDownIcon aria-hidden className='size-3.5' />
    ) : (
      <ArrowUpIcon aria-hidden className='size-3.5' />
    )
  ) : (
    <ChevronsUpDownIcon aria-hidden className='size-3.5' />
  );
  return (
    <button
      type='button'
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 whitespace-nowrap transition-colors outline-none hover:text-primary focus-visible:ring-[3px] focus-visible:ring-ring/50',
        end ? '-mr-1.5' : '-ml-1.5',
      )}
    >
      {end ? arrow : null}
      {label}
      {end ? null : arrow}
    </button>
  );
}
