import { cn } from 'cn';
import type { ReactElement } from 'react';

import { Button } from '#components/ui/button';

/**
 * A choice of one of a few values, as a segmented control: the values side by side on a muted track, the chosen one
 * raised on it in the page's ground with a light shadow, the rest muted until pointed at. It replaced outlined toggle
 * buttons, each boxed apart, which read heavy for a choice made in one look.
 */
export function Choice<T extends string>({
  label,
  value,
  values,
  name,
  onChange,
}: {
  readonly label: string;
  readonly value: T;
  readonly values: readonly T[];
  readonly name: (value: T) => string;
  readonly onChange: (value: T) => void;
}): ReactElement {
  return (
    <div
      role='group'
      aria-label={label}
      className='inline-flex h-8 w-fit max-w-full items-center gap-0.5 overflow-x-auto rounded-lg bg-muted p-0.5'
    >
      {values.map((one) => (
        <Button
          key={one}
          variant='ghost'
          size='sm'
          aria-pressed={one === value}
          onClick={() => {
            if (one !== value) onChange(one);
          }}
          // A segment of the track, not a box of its own: no border, no ground of its own under the pointer, no press.
          className={cn(
            'rounded-md border-0 px-3 font-normal transition-colors active:not-aria-[haspopup]:translate-y-0',
            one === value
              ? 'bg-background font-medium text-foreground shadow-sm hover:bg-background dark:hover:bg-background'
              : 'text-muted-foreground hover:bg-transparent hover:text-foreground dark:hover:bg-transparent',
          )}
        >
          {name(one)}
        </Button>
      ))}
    </div>
  );
}
