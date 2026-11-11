import type { ComponentType, ReactElement } from 'react';

/** An integration's mark in its tile: on its card on Integrations, and before its settings page's title. */
export function IntegrationTile({
  icon: Icon,
}: {
  readonly icon: ComponentType<{ className?: string }>;
}): ReactElement {
  return (
    <span className='flex size-10 shrink-0 items-center justify-center rounded-lg border bg-background'>
      <Icon className='size-5' />
    </span>
  );
}
