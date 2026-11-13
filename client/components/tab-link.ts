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
