import type { ReactElement, ReactNode } from 'react';

import { cn } from 'cn';

/**
 * A card of the right column that is a list rather than label–value rows: drawn like `PropertyCard` beside it (the
 * same border, padding and title), its actions at the bottom. Without a frame it sits straight on a side column, as
 * an unframed `PropertyCard` does.
 */
export function SideCard({
  title,
  titleId,
  actions,
  framed = true,
  children,
}: {
  readonly title: string;
  /** Makes the title a focus target, such as after a task opened from it was deleted (design §3.6). */
  readonly titleId?: string;
  readonly actions?: ReactNode;
  readonly framed?: boolean;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <section
      aria-label={title}
      // Parted from the unframed card above it by the side column's rule (styles.css).
      data-framed={framed ? undefined : 'false'}
      className={cn(
        'flex flex-col gap-3',
        framed && 'rounded-lg border bg-card p-4 text-card-foreground',
      )}
    >
      <div className='flex min-h-6 flex-wrap items-center justify-between gap-x-2 gap-y-1'>
        <h2
          id={titleId}
          tabIndex={titleId ? -1 : undefined}
          className={cn(
            'text-sm font-semibold outline-none',
            // Unframed, the title reads as an unframed PropertyCard's does: muted, and a step smaller than the page as
            // that card's title is (styles.css), so the side column's titles are one size.
            !framed && 'text-[0.8125rem] text-muted-foreground',
          )}
        >
          {title}
        </h2>
        {/* Its ghost buttons' words, not their padding, line up with the rows' right edge. */}
        {actions ? (
          <div className='-mr-2 flex flex-wrap gap-1'>{actions}</div>
        ) : null}
      </div>
      {children}
    </section>
  );
}
