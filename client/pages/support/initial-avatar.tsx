import { UserRoundIcon } from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';

import { Avatar, AvatarFallback } from '#components/ui/avatar';
import { avatarInitials, avatarTextSize, avatarTone } from '#lib/avatar';
import { cn } from 'cn';

/**
 * A person's initials in a circle of their own colour, for a contact or a colleague with no picture, by the account
 * menu's rule (a Chinese name's last two characters, an English name's initials). The tint marks the circle, so it has
 * no ring.
 */
export function InitialAvatar({
  id,
  name,
  size,
  className,
}: {
  /** What picks the colour, so a person keeps theirs everywhere. */
  readonly id: string;
  readonly name: string;
  readonly size?: 'sm' | 'lg';
  readonly className?: string;
}): ReactElement {
  const text = avatarInitials(name);
  return (
    <Avatar
      aria-hidden
      size={size}
      className={cn('@container after:hidden', className)}
    >
      <AvatarFallback
        className={cn(
          'whitespace-nowrap font-medium',
          avatarTextSize(text),
          avatarTone(id),
        )}
      >
        {text}
      </AvatarFallback>
    </Avatar>
  );
}

/**
 * A person as a property's value: their name beside their initial, a step below the small avatar and close to the name,
 * so the initial marks them without outweighing the name beside it.
 */
export function PersonName({
  id,
  name,
  children,
}: {
  readonly id: string;
  readonly name: string;
  /** The name as something more than text, such as a link: inside it the initial would underline with the name. */
  readonly children?: ReactNode;
}): ReactElement {
  return (
    <span className='flex min-w-0 items-center gap-1.5'>
      <InitialAvatar
        id={id}
        name={name}
        size='sm'
        className='data-[size=sm]:size-5'
      />
      <span className='truncate'>{children ?? name}</span>
    </span>
  );
}

/** Nobody's: a dashed circle where a person's avatar would be, as the ticket lists show an unassigned ticket. */
export function NobodyMark(): ReactElement {
  return (
    <span
      aria-hidden='true'
      className='flex size-5 shrink-0 items-center justify-center rounded-full border border-dashed border-muted-foreground/40 text-muted-foreground [&_svg]:size-3'
    >
      <UserRoundIcon />
    </span>
  );
}
