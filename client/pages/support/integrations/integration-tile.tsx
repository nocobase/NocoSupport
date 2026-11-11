import type { ComponentType, ReactElement, ReactNode } from 'react';

import { cn } from 'cn';

/**
 * An integration's or a channel's mark in its tile: on its card, and, smaller, before its settings page's title, where
 * it is as tall as the title's line. The mark is a component to draw at the tile's size, or `children` drawn as given.
 */
export function IntegrationTile({
  icon: Icon,
  size = 'default',
  children,
}: {
  readonly icon?: ComponentType<{ className?: string }>;
  readonly size?: 'default' | 'sm';
  readonly children?: ReactNode;
}): ReactElement {
  return (
    <span
      className={cn(
        'flex shrink-0 items-center justify-center rounded-lg border bg-background',
        // Small, it is as tall as the title's line; the page header lifts its media by 4px, as suits a logo, which
        // this gives back so it stays centred on the title.
        size === 'sm' ? 'mt-1 size-8' : 'size-10',
      )}
    >
      {Icon ? <Icon className={size === 'sm' ? 'size-4' : 'size-5'} /> : null}
      {children}
    </span>
  );
}
