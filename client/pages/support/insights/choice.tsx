import { cn } from 'cn';
import type { ReactElement } from 'react';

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
        <button
          key={one}
          type='button'
          aria-pressed={one === value}
          onClick={() => {
            if (one !== value) onChange(one);
          }}
          className={cn(
            'h-7 rounded-md px-3 text-sm whitespace-nowrap transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
            one === value
              ? 'bg-background font-medium text-foreground shadow-sm'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {name(one)}
        </button>
      ))}
    </div>
  );
}
