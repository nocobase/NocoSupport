import type { ReactElement } from 'react';
import type { To } from 'react-router';

import { RecordLink } from '#components/record-link';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '#components/ui/tooltip';
import { cn } from 'cn';

/** Cancels the tooltip of a value that fits: only a cut-off value shows its whole text on hover (guideline T1.11). */
function onlyWhenCut(
  open: boolean,
  details: { readonly trigger?: Element | null; readonly cancel: () => void },
): void {
  const trigger = details.trigger;
  if (open && trigger && trigger.scrollWidth <= trigger.clientWidth)
    details.cancel();
}

/** A cell's text, cut off with an ellipsis past `className`'s width, whole in a tooltip. Empty shows "—". */
export function TruncatedText({
  value,
  className = 'max-w-60',
}: {
  readonly value: string | null | undefined;
  readonly className?: string;
}): ReactElement {
  if (!value) return <span className='text-muted-foreground'>—</span>;
  return (
    <Tooltip onOpenChange={onlyWhenCut}>
      <TooltipTrigger
        render={<span className={cn('block truncate', className)} />}
      >
        {value}
      </TooltipTrigger>
      <TooltipContent>{value}</TooltipContent>
    </Tooltip>
  );
}

/** A record's name in its list: a `RecordLink` to its overlay or page, cut off the same way. */
export function TruncatedLink({
  value,
  to,
  className = 'max-w-60',
}: {
  readonly value: string;
  readonly to: To;
  readonly className?: string;
}): ReactElement {
  return (
    <Tooltip onOpenChange={onlyWhenCut}>
      <TooltipTrigger
        render={
          <RecordLink to={to} className={cn('block truncate', className)} />
        }
      >
        {value}
      </TooltipTrigger>
      <TooltipContent>{value}</TooltipContent>
    </Tooltip>
  );
}
