import { lazy, Suspense, type ComponentProps, type ReactElement } from 'react';
import { cn } from 'cn';
import { Skeleton } from '#components/ui/skeleton';

const Formatted = lazy(async () => ({
  default: (await import('./markdown.js')).Markdown,
}));

/** A single plain paragraph needs neither the GFM parser nor the file previewers.
 * Only accept text with no Markdown delimiters, indentation or autolink syntax.
 * Leave all links, line breaks, mentions and attachment handling to Markdown. */
export function Markdown(
  props: ComponentProps<typeof Formatted>,
): ReactElement {
  if (/^[\p{L}\p{N}][\p{L}\p{N}\p{M} ,!?，。！？]*$/u.test(props.children)) {
    return (
      <div
        className={cn(
          'flex flex-col gap-2 text-sm text-foreground [overflow-wrap:anywhere]',
          props.className,
        )}
      >
        <p className='break-words'>{props.children.trimEnd()}</p>
      </div>
    );
  }
  return (
    <Suspense fallback={<Skeleton className='h-5 w-full' />}>
      <Formatted {...props} />
    </Suspense>
  );
}
