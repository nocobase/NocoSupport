import type { ReactElement, ReactNode } from 'react';

import { cn } from 'cn';

/**
 * A card of the right column that is a list rather than label–value rows: drawn like `PropertyCard` beside it (the
 * same border, padding and title), its actions at the bottom. Without a frame it sits straight on a side column, as
 * an unframed `PropertyCard` does.
 */
/**
 * A text button at a side card's head, such as Add task or Link ticket: quiet, and under the pointer or while its menu
 * is open only its words darken, with no fill, so the head reads as a title with an action and not as a toolbar.
 */
export const SIDE_CARD_ACTION =
  'text-muted-foreground hover:bg-transparent hover:text-foreground dark:hover:bg-transparent aria-expanded:bg-transparent aria-expanded:text-foreground dark:aria-expanded:bg-transparent';

export function SideCard({
  title,
  titleId,
  heading,
  actions,
  framed = true,
  children,
}: {
  readonly title: string;
  /** Makes the title a focus target, such as after a task opened from it was deleted (design §3.6). */
  readonly titleId?: string;
  /** In the title's place, saying the same words: as a link that opens how an agent's output came about. */
  readonly heading?: ReactNode;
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
        {/* ui-component-exception: 13px, the size client/styles.css gives a PropertyCard's title and values ([data-slot='property-card']), so the side column's titles are one size; the type scale has 12px and 14px only. */}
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
          {heading ?? title}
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
