import type { ReactElement, ReactNode } from 'react';

import { Avatar, AvatarFallback } from '#components/ui/avatar';
import { cn } from 'cn';

// An initial's colours: the tag palette's hues (theme tokens, so dark themes follow), tinted behind the letter. Written
// out whole so Tailwind sees each class.
const AVATAR_TONES = [
  'bg-tag-red/15 text-tag-red',
  'bg-tag-orange/15 text-tag-orange',
  'bg-tag-amber/15 text-tag-amber',
  'bg-tag-green/15 text-tag-green',
  'bg-tag-teal/15 text-tag-teal',
  'bg-tag-blue/15 text-tag-blue',
  'bg-tag-violet/15 text-tag-violet',
  'bg-tag-pink/15 text-tag-pink',
] as const;

/** A colour that looks picked at random but is the contact's own, the same on every visit. */
function avatarTone(id: string): string {
  // FNV-1a: ids that differ in one character (contact-1, contact-2) still land far apart.
  let hash = 0x811c9dc5;
  for (const char of id)
    hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193);
  return AVATAR_TONES[(hash >>> 0) % AVATAR_TONES.length];
}

/**
 * A person's initial in a circle of their own colour, for a contact or a colleague with no picture: the first
 * character of the name (a Chinese surname, an English initial). The tint marks the circle, so it has no ring.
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
  return (
    <Avatar aria-hidden size={size} className={cn('after:hidden', className)}>
      <AvatarFallback
        className={cn(
          'font-medium',
          // The letter keeps the default size's proportion (14px in 32px) at the small size too.
          size === 'sm' && 'group-data-[size=sm]/avatar:text-[0.65625rem]',
          avatarTone(id),
        )}
      >
        {Array.from(name)[0] ?? '?'}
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
        className='data-[size=sm]:size-5 [&_[data-slot=avatar-fallback]]:text-[0.625rem]'
      />
      <span className='truncate'>{children ?? name}</span>
    </span>
  );
}
