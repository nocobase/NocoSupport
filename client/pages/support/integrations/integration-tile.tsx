import type { ComponentType, ReactElement } from 'react';

import { cn } from 'cn';

/**
 * An integration's mark in its tile: on its card on Integrations, and, smaller, before its settings page's title, where
 * it is as tall as the title's line.
 */
export function IntegrationTile({
  icon: Icon,
  size = 'default',
}: {
  readonly icon: ComponentType<{ className?: string }>;
  readonly size?: 'default' | 'sm';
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
      <Icon className={size === 'sm' ? 'size-4' : 'size-5'} />
    </span>
  );
}
