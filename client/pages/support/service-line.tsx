import { ShieldCheckIcon } from 'lucide-react';
import type { ReactElement } from 'react';

import { cn } from 'cn';
import { Hint } from '#components/hint';

/**
 * A service wherever it stands beside other facts: its name, then how it stands when that needs a look, in words rather
 * than a tag. One about to end takes the warning colour, its name staying as it was.
 */
export function ServiceLine({
  name,
  note,
  expiring,
  title,
}: {
  readonly name?: string;
  readonly note?: string | null;
  readonly expiring?: boolean;
  readonly title?: string;
}): ReactElement {
  return (
    <Hint
      text={title}
      render={
        <span
          className={cn(
            'flex min-w-0 items-center gap-1 whitespace-nowrap',
            expiring && 'text-(--status-warning)',
          )}
        />
      }
    >
      <ShieldCheckIcon aria-hidden className='size-3.5 shrink-0' />
      {name ? (
        <span className='truncate text-foreground/80'>
          {name}
          {note ? ' · ' : ''}
        </span>
      ) : null}
      {note}
    </Hint>
  );
}
