import { useTranslation } from '@nocobase/i18n/client';
import { ClockAlertIcon } from 'lucide-react';
import type { ReactElement } from 'react';

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '#components/ui/tooltip';
import { cn } from 'cn';

import { useTicketFormat } from '../tickets/format.js';
import { dueText } from './due.js';

/**
 * Overdue as a red clock, saying since when on hover and to screen readers: in a ticket's narrow Tasks card, and after
 * a task's title, where a badge took more room than the word was worth.
 */
export function OverdueClock({
  dueAt,
  className,
}: {
  readonly dueAt: string;
  readonly className?: string;
}): ReactElement {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const label = `${t('tasks.due.overdue')} · ${dueText(format, dueAt)}`;
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            className={cn(
              'relative z-10 flex shrink-0 text-destructive [&_svg]:size-4',
              className,
            )}
          />
        }
      >
        <ClockAlertIcon aria-hidden='true' />
        <span className='sr-only'>{label}</span>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
