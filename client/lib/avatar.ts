// A person's avatar without a picture: the text the account menu shows, in a colour of the person's own.
//
// The text is the platform's rule (`getAvatarInitials` from @nocobase/app-client), the same the header's account menu
// uses: a Chinese, Japanese or Korean name by its last two characters, any other by the first letters of its first two
// words. Every avatar of the application goes through here, so a person reads the same everywhere.

import { getAvatarInitials } from '@nocobase/app-client';

export function avatarInitials(name: string): string {
  return getAvatarInitials(name);
}

// The tag palette's hues (theme tokens, so dark themes follow), tinted behind the text. Written out whole so Tailwind
// sees each class.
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

/** A colour that looks picked at random but is the person's own, the same on every visit. */
export function avatarTone(id: string): string {
  // FNV-1a: ids that differ in one character (contact-1, contact-2) still land far apart.
  let hash = 0x811c9dc5;
  for (const char of id)
    hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193);
  return AVATAR_TONES[(hash >>> 0) % AVATAR_TONES.length] ?? AVATAR_TONES[0];
}

/**
 * The text's size, as a share of the avatar's width (the avatar is its container, `@container`), so two characters fit
 * any avatar from the 20px one beside a name to the large one heading a page.
 */
export function avatarTextSize(text: string): string {
  // Repeated for the small size, whose own text size the primitive sets through a more specific selector. Two
  // characters take a little over a third of the width, leaving the circle room around them at every size.
  return Array.from(text).length > 1
    ? 'text-[36cqw] group-data-[size=sm]/avatar:text-[36cqw]'
    : 'text-[44cqw] group-data-[size=sm]/avatar:text-[44cqw]';
}
