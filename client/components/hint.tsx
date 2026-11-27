import { useRender } from '@base-ui/react/use-render';
import type { ReactElement, ReactNode } from 'react';

import { Tooltip, TooltipContent, TooltipTrigger } from '#components/tooltip';

/**
 * A word, a time or a cut-off value with more to say about it: `render` with `text` in a tooltip, which shows under the
 * pointer, on keyboard focus and on a tap. Use it instead of a native `title` on an element that does nothing of its
 * own: a `title` waits a second under a pointer and never shows on a touch screen. Without `text`, `render` alone.
 *
 * `<Hint text={company} render={<span className='truncate' />}>{company}</Hint>`
 */
export function Hint({
  text,
  render,
  children,
}: {
  /** What the hint says; nothing for none. Line breaks in a string are kept. */
  readonly text: ReactNode;
  /** The element the hint is on, without its children. */
  readonly render: ReactElement;
  readonly children?: ReactNode;
}): ReactElement {
  if (text === undefined || text === null || text === false || text === '')
    return <Plain render={render}>{children}</Plain>;
  return (
    <Tooltip>
      <TooltipTrigger render={render}>{children}</TooltipTrigger>
      <TooltipContent className='block break-words whitespace-pre-line'>
        {text}
      </TooltipContent>
    </Tooltip>
  );
}

/** `render` with `children` and nothing more. */
function Plain({
  render,
  children,
}: {
  readonly render: ReactElement;
  readonly children?: ReactNode;
}): ReactElement {
  return useRender({ render, props: { children } });
}
