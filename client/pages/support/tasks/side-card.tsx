import type { ReactElement, ReactNode } from 'react';

/**
 * A card of the right column that is a list rather than label–value rows: drawn like `PropertyCard` beside it (the
 * same border, padding and title), its actions at the bottom.
 */
export function SideCard({
  title,
  titleId,
  actions,
  children,
}: {
  readonly title: string;
  /** Makes the title a focus target, such as after a task opened from it was deleted (design §3.6). */
  readonly titleId?: string;
  readonly actions?: ReactNode;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <section
      aria-label={title}
      className='flex flex-col gap-3 rounded-lg border bg-card p-4 text-card-foreground'
    >
      <h2
        id={titleId}
        tabIndex={titleId ? -1 : undefined}
        className='text-sm font-semibold outline-none'
      >
        {title}
      </h2>
      {children}
      {actions ? <div className='flex flex-wrap gap-2'>{actions}</div> : null}
    </section>
  );
}
