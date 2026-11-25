import type { LucideIcon } from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';
import { Link } from 'react-router';

import { PageHeader } from '#components/page-header';
import { TAB_ROW_NAV, tabLinkClassName } from '#components/tab-link';
import { cn } from 'cn';

export interface SectionTab {
  readonly key: string;
  readonly to: string;
  readonly icon: LucideIcon;
  /** The icon's colour, a semantic text token, as the tasks list colours its views' marks. */
  readonly iconClassName: string;
  readonly label: string;
  /** How many the tab holds, shown after its name; none while unknown. */
  readonly count?: number;
}

/**
 * The heading of pages that share one sidebar entry, such as Customers and Knowledge base: the entry's name, then its
 * pages as tabs (links, each a route of its own) with their counts, as mail's views sit beside its name, and the current
 * page's own tools at the far end. A description, when the page has one, takes the line under them.
 */
export function SectionHeader({
  title,
  tabs,
  current,
  actions,
  description,
}: {
  readonly title: string;
  readonly tabs: readonly SectionTab[];
  readonly current: string;
  readonly actions?: ReactNode;
  readonly description?: ReactNode;
}): ReactElement {
  return (
    <div className='flex flex-col gap-1 @container sm:gap-2'>
      <div className='flex flex-wrap items-center gap-x-6 gap-y-2'>
        <PageHeader title={title} />
        <nav aria-label={title} className={TAB_ROW_NAV}>
          {tabs.map(({ key, to, icon: Icon, iconClassName, label, count }) => (
            <Link
              key={key}
              aria-current={current === key ? 'page' : undefined}
              className={tabLinkClassName('default', 'gap-2')}
              to={to}
            >
              <Icon
                aria-hidden='true'
                className={cn('size-4 shrink-0', iconClassName)}
              />
              {label}
              {count !== undefined ? (
                <span className='font-normal text-muted-foreground tabular-nums'>
                  {count}
                </span>
              ) : null}
            </Link>
          ))}
        </nav>
        {actions ? (
          <div className='ml-auto flex flex-wrap items-center gap-1'>
            {actions}
          </div>
        ) : null}
      </div>
      {description ? (
        <p className='max-w-4xl text-sm leading-6 text-muted-foreground'>
          {description}
        </p>
      ) : null}
    </div>
  );
}
