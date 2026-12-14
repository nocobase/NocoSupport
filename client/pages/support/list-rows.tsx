import { ArrowDownIcon, ArrowUpIcon, ChevronsUpDownIcon } from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';

import { Button } from '#components/ui/button';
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
  columns = false,
}: {
  readonly children: ReactNode;
  /** Shown only while the rows sit in columns by the list's own width (`RULED_COLUMNS_ROW`), not the screen's. */
  readonly columns?: boolean;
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
      className={cn(
        'sticky top-0 z-[5] -mx-4 flex items-center gap-5 border-y px-4 pt-3 pb-2 text-xs font-medium text-muted-foreground transition-colors data-stuck:bg-background sm:-mx-6 sm:px-6 md:-mx-8 md:px-8 [[data-slot=quick-create]+&:not([data-stuck])]:border-t-transparent',
        columns
          ? '@max-[48rem]:h-0 @max-[48rem]:border-b-0 @max-[48rem]:py-0 @max-[48rem]:[&>*]:hidden @[48rem]:-mt-4 @[48rem]:[[data-slot=quick-create]+&]:mt-0'
          : 'max-md:h-0 max-md:border-b-0 max-md:py-0 max-md:[&>*]:hidden md:-mt-4 md:[[data-slot=quick-create]+&]:mt-0',
      )}
    >
      {children}
    </div>
  );
}

/**
 * A column title that orders the list by it: the most first, and clicked again, the least first. The arrow marks the
 * current order and its direction.
 */
export function SortTitle({
  label,
  active,
  desc,
  onClick,
}: {
  readonly label: string;
  readonly active: boolean;
  readonly desc: boolean;
  readonly onClick: () => void;
}): ReactElement {
  return (
    // At the titles' own size and weight (`xs`, medium), drawn into the padding so its words line up with the column.
    <Button
      type='button'
      variant='ghost'
      size='xs'
      onClick={onClick}
      aria-pressed={active}
      className='-ml-1.5 h-auto gap-1 rounded-md border-0 px-1.5 py-0.5 transition-colors hover:bg-transparent hover:text-primary dark:hover:bg-transparent'
    >
      {label}
      {active ? (
        desc ? (
          <ArrowDownIcon aria-hidden className='size-3.5' />
        ) : (
          <ArrowUpIcon aria-hidden className='size-3.5' />
        )
      ) : (
        <ChevronsUpDownIcon aria-hidden className='size-3.5' />
      )}
    </Button>
  );
}
