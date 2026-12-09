import { cn } from 'cn';

import { buttonVariants } from '#components/ui/button';

/**
 * A tab that is a link, as the list and record pages draw their views: a ghost button whose current one (`aria-current`)
 * carries the muted ground and the foreground text. Hovering another one only darkens its text and gives it no ground,
 * so the tab the page is on is the only one with a ground and always reads as chosen, whichever one the pointer is over.
 */
export function tabLinkClassName(
  size: 'sm' | 'default' = 'sm',
  className?: string,
): string {
  return cn(
    buttonVariants({ variant: 'ghost', size }),
    'text-muted-foreground hover:bg-transparent dark:hover:bg-transparent aria-[current=page]:bg-muted aria-[current=page]:text-foreground dark:aria-[current=page]:bg-muted',
    className,
  );
}

/**
 * The views of a page whose title, views and tools share one row (mail, tasks, approvals, form requests, a section's
 * pages). Where that row is narrower than 42rem the views take a line of their own under it, so the tools stay on the
 * title's line rather than wrapping alone onto a third. The row's parent must be an `@container`. On that line of their
 * own, the views are drawn left by a view's padding, so the first one's words start under the title's, chosen or not.
 */
export const TAB_ROW_NAV =
  'flex flex-wrap gap-1 @max-2xl:order-last @max-2xl:-ml-2.5 @max-2xl:basis-full';
