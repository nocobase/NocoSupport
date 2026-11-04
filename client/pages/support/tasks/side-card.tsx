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
      <h2
        id={titleId}
        tabIndex={titleId ? -1 : undefined}
        className={cn(
          'text-sm font-semibold outline-none',
          // Unframed, the title reads as an unframed PropertyCard's does: muted.
          !framed && 'text-muted-foreground',
        )}
      >
        {title}
      </h2>
      {children}
      {actions ? <div className='flex flex-wrap gap-2'>{actions}</div> : null}
    </section>
  );
}
