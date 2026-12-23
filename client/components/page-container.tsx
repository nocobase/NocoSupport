import { useContext, type ComponentProps, type ReactElement } from 'react';

import { cn } from 'cn';

import { PageContainerClassContext } from './page-container-context.js';

export type PageContainerProps = ComponentProps<'section'>;

/**
 * The frame of a page: the full width up to `max-w-page` (1440px), centred, the responsive padding, and the spacing
 * between its sections.
 *
 * A page renders one. Content that renders inside another page — an inline child route, a tab panel — already sits in
 * that page's container and adds none of its own, while a covering `RouteChildPage` is a surface of its own and
 * places one inside it.
 */
export function PageContainer({
  className,
  ...props
}: PageContainerProps): ReactElement {
  // Application addition: what the shell asks of every page under it (`PageContainerClassContext`).
  const fromShell = useContext(PageContainerClassContext);
  return (
    <section
      // Tighter on phones, so the first screen reaches the page's content (ui-rules.md M1.1).
      className={cn(
        'mx-auto w-full max-w-page space-y-4 p-4 sm:space-y-6 sm:p-6 md:p-8',
        fromShell,
        className,
      )}
      {...props}
    />
  );
}
