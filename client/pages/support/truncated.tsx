import type { ReactElement, ReactNode } from 'react';
import type { To } from 'react-router';

import { RecordLink } from '#components/record-link';
import { Tooltip, TooltipContent, TooltipTrigger } from '#components/tooltip';
import { cn } from 'cn';

/** Whether an element's text is cut off, on one line (`truncate`) or after some (`line-clamp-*`). */
function cut(element: Element): boolean {
  return (
    element.scrollWidth > element.clientWidth ||
    element.scrollHeight > element.clientHeight + 1
  );
}

/**
 * Cancels the tooltip of a value that fits: only a cut-off value shows its whole text on hover (guideline T1.11). The
 * trigger or a part of it may be what is cut, as a name beside an icon in a line that fits.
 */
function onlyWhenCut(
  open: boolean,
  details: { readonly trigger?: Element | null; readonly cancel: () => void },
): void {
  const trigger = details.trigger;
  if (
    open &&
    trigger &&
    !cut(trigger) &&
    !Array.from(trigger.querySelectorAll('*')).some(cut)
  )
    details.cancel();
}

/**
 * `render` with `children`, cut off by its own classes (`truncate` or `line-clamp-*`), and `text` in a tooltip when it
 * is: under the pointer, on keyboard focus and on a tap, as `Hint` but only for what is cut. A link or a button still
 * does what it does when pressed.
 *
 * `<CutHint text={task.title} render={<p className='line-clamp-2' />}>{task.title}</CutHint>`
 */
export function CutHint({
  text,
  render,
  children,
}: {
  readonly text: ReactNode;
  readonly render: ReactElement;
  readonly children?: ReactNode;
}): ReactElement {
  return (
    <Tooltip onOpenChange={onlyWhenCut}>
      <TooltipTrigger render={render}>{children}</TooltipTrigger>
      <TooltipContent className='block break-words whitespace-pre-line'>
        {text}
      </TooltipContent>
    </Tooltip>
  );
}

/**
 * A cell's text, cut off with an ellipsis past `className`'s width, whole in a tooltip. Empty shows "—". With `full`,
 * a shorter form of a longer text (a company's short name), the tooltip always shows `full`.
 */
export function TruncatedText({
  value,
  full,
  className = 'max-w-60',
}: {
  readonly value: string | null | undefined;
  readonly full?: string | null;
  readonly className?: string;
}): ReactElement {
  if (!value) return <span className='text-muted-foreground'>—</span>;
  const shortened = Boolean(full) && full !== value;
  return (
    <Tooltip onOpenChange={shortened ? undefined : onlyWhenCut}>
      <TooltipTrigger
        render={<span className={cn('block truncate', className)} />}
      >
        {value}
      </TooltipTrigger>
      <TooltipContent>{shortened ? full : value}</TooltipContent>
    </Tooltip>
  );
}

/** A record's name in its list: a `RecordLink` to its overlay or page, cut off the same way. */
export function TruncatedLink({
  value,
  to,
  state,
  target,
  rel,
  className = 'max-w-60',
}: {
  readonly value: string;
  readonly to: To;
  /** Location state the link carries, such as what a task's route opens as while it loads. */
  readonly state?: unknown;
  /** `_blank` for a record that lives on another site. */
  readonly target?: '_blank';
  readonly rel?: string;
  readonly className?: string;
}): ReactElement {
  return (
    <Tooltip onOpenChange={onlyWhenCut}>
      <TooltipTrigger
        render={
          <RecordLink
            to={to}
            state={state}
            target={target}
            rel={rel}
            className={cn('block truncate', className)}
          />
        }
      >
        {value}
      </TooltipTrigger>
      <TooltipContent>{value}</TooltipContent>
    </Tooltip>
  );
}
