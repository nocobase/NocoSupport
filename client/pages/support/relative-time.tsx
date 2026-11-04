import { useLocale } from '@nocobase/i18n/client';
import { type ReactElement, useState } from 'react';

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '#components/ui/tooltip';
import { cn } from 'cn';

import { relativeTime } from './list-row-styles.js';

/**
 * "25 minutes ago", with the actual time in a tooltip under the pointer, on keyboard focus and on a click, which is how
 * a touch screen gets it. A native `title` waits a second and never shows on touch.
 */
export function RelativeTime({
  at,
  full,
  className,
}: {
  readonly at: string;
  /** The actual time, as the caller's format writes it. */
  readonly full: string;
  readonly className?: string;
}): ReactElement {
  const { locale } = useLocale();
  const [open, setOpen] = useState(false);
  return (
    <Tooltip open={open} onOpenChange={setOpen}>
      <TooltipTrigger
        closeOnClick={false}
        render={
          <time
            dateTime={at}
            tabIndex={0}
            className={cn('cursor-default', className)}
            onClick={() => setOpen(true)}
          />
        }
      >
        {relativeTime(at, locale)}
      </TooltipTrigger>
      <TooltipContent>{full}</TooltipContent>
    </Tooltip>
  );
}
