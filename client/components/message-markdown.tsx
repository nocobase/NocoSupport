import {
  useEffect,
  useState,
  type ComponentProps,
  type ReactElement,
} from 'react';
import { cn } from 'cn';
import { Skeleton } from '#components/ui/skeleton';

type Renderer = typeof import('./markdown.js').Markdown;
let loaded: Renderer | undefined;

// A pending Suspense boundary inside a drawer can hold up its close transition.
// Load formatted messages independently and reuse the renderer on later mounts.
function Formatted(props: ComponentProps<Renderer>): ReactElement {
  const [renderer, setRenderer] = useState(() => loaded);
  const [failure, setFailure] = useState<Error>();
  useEffect(() => {
    if (renderer) return;
    let active = true;
    import('./markdown.js').then(
      (module) => {
        loaded = module.Markdown;
        if (active) setRenderer(() => module.Markdown);
      },
      (error: unknown) => {
        if (active)
          setFailure(error instanceof Error ? error : new Error(String(error)));
      },
    );
    return () => {
      active = false;
    };
  }, [renderer]);
  if (failure) throw failure;
  const Content = renderer;
  return Content ? <Content {...props} /> : <Skeleton className='h-5 w-full' />;
}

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
  return <Formatted {...props} />;
}
