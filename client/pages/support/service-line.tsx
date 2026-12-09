import { ShieldCheckIcon } from 'lucide-react';
import type { ReactElement } from 'react';

import { cn } from 'cn';
import { Hint } from '#components/hint';
import { CutHint } from './truncated.js';

/**
 * A service wherever it stands beside other facts: its name, then how it stands when that needs a look, in words rather
 * than a tag. One about to end takes the warning colour, its name staying as it was. `stacked`: how it stands on a line
 * of its own under the name, where a narrow column would otherwise cut the name short to keep both on one line.
 */
export function ServiceLine({
  name,
  note,
  expiring,
  title,
  stacked = false,
}: {
  readonly name?: string;
  readonly note?: string | null;
  readonly expiring?: boolean;
  readonly title?: string;
  readonly stacked?: boolean;
}): ReactElement {
  // Its own words on hover where they are cut off, unless it is given more to say.
  const Wrap = title ? Hint : CutHint;
  const text = title ?? [name, note].filter(Boolean).join(' · ');
  if (stacked && name && note)
    return (
      <Wrap
        text={text}
        render={
          <span className='grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-1 gap-y-0.5 whitespace-nowrap' />
        }
      >
        <ShieldCheckIcon
          aria-hidden
          className={cn(
            'size-3.5 shrink-0',
            expiring && 'text-(--status-warning)',
          )}
        />
        <span className='truncate text-foreground/80'>{name}</span>
        <span
          className={cn(
            'col-start-2 truncate text-xs',
            expiring ? 'text-(--status-warning)' : 'text-muted-foreground',
          )}
        >
          {note}
        </span>
      </Wrap>
    );
  return (
    <Wrap
      text={text}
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
    </Wrap>
  );
}
