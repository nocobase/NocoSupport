import { CircleCheckIcon } from 'lucide-react';
import type { ReactElement } from 'react';

import { cn } from 'cn';

/** A task's checkbox: a round mark in the colours of a ticket's status icons, blue to do and green once done. */
export const TASK_CHECKBOX =
  'rounded-full border-[1.5px] border-primary hover:bg-primary/10 data-checked:border-(--status-success) data-checked:bg-(--status-success) data-checked:hover:bg-(--status-success)';

/**
 * Added to the checkbox of a task another platform says is done, such as a GitHub issue's: grey, as it cannot be
 * ticked here, and green once done as any other.
 */
export const EXTERNAL_TASK_CHECKBOX =
  'border-muted-foreground/40 hover:bg-transparent data-checked:hover:bg-(--status-success)';

/** The same mark where it cannot be ticked. */
export function TaskMark({
  done,
  className,
}: {
  readonly done: boolean;
  readonly className?: string;
}): ReactElement {
  return done ? (
    <CircleCheckIcon
      aria-hidden='true'
      className={cn('size-4 shrink-0 text-(--status-success)', className)}
    />
  ) : (
    <span
      aria-hidden='true'
      className={cn(
        'size-4 shrink-0 rounded-full border-[1.5px] border-primary',
        className,
      )}
    />
  );
}
