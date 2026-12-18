import { useLocale } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { Tooltip, TooltipContent, TooltipTrigger } from '#components/tooltip';
import { cn } from 'cn';

import { relativeTime } from './list-row-styles.js';
import { textLink } from './text-link.js';

/**
 * "25 minutes ago", with the actual time in a tooltip under the pointer, on keyboard focus and on a tap (the
 * application's tooltip opens on one). A native `title` waits a second and never shows on touch.
 */
export function RelativeTime({
  at,
  full,
  href,
  className,
}: {
  readonly at: string;
  /** The actual time, as the caller's format writes it. */
  readonly full: string;
  /** Where the time leads, in a new tab: what was written then, on the platform that keeps it. */
  readonly href?: string;
  readonly className?: string;
}): ReactElement {
  const { locale } = useLocale();
  const text = relativeTime(at, locale);
  return (
    <Tooltip>
      {href ? (
        <TooltipTrigger
          render={
            <a
              href={href}
              target='_blank'
              rel='noreferrer noopener'
              className={cn(className, textLink)}
            />
          }
        >
          <time dateTime={at}>{text}</time>
        </TooltipTrigger>
      ) : (
        <TooltipTrigger
          render={
            <time
              dateTime={at}
              tabIndex={0}
              className={cn('cursor-default', className)}
            />
          }
        >
          {text}
        </TooltipTrigger>
      )}
      <TooltipContent>{full}</TooltipContent>
    </Tooltip>
  );
}
