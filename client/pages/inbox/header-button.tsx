import { useInboxUnreadCount } from '@nocobase/app-plugin-notification-in-app/client/inbox';
import { useTranslation } from '@nocobase/i18n/client';
import { InboxIcon } from 'lucide-react';
import type { ReactElement } from 'react';
import { Link, useLocation } from 'react-router';

import { Button } from '#components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '#components/tooltip';

/**
 * The way to the inbox, in the header before the account menu on every staff page: its mark with the count of
 * unread notifications over its corner, nothing at none. The count is the in-app plugin's own, refreshed with every
 * inbox refresh (`badge.tsx` mounts it away from the inbox page).
 */
export function InboxHeaderButton(): ReactElement {
  const { t } = useTranslation();
  const unread = useInboxUnreadCount();
  const count = unread.data ?? 0;
  const { pathname } = useLocation();
  const current = pathname === '/inbox' || pathname.startsWith('/inbox/');
  const label = t('navigation.inbox');
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant='ghost'
            nativeButton={false}
            aria-label={
              count > 0 ? t('supportInbox.header.unread', { count }) : label
            }
            aria-current={current ? 'page' : undefined}
            // The account menu's own circle beside it: the same size, border and ground, so the two read as a pair.
            // A size down on a phone, where the header is lower.
            className='relative size-10 max-md:size-8 rounded-full border border-border bg-background/60 text-muted-foreground hover:bg-muted hover:text-foreground aria-[current=page]:bg-muted aria-[current=page]:text-foreground'
            render={<Link to='/inbox' />}
          />
        }
      >
        <InboxIcon className='size-4.5' />
        {count > 0 ? (
          // ui-component-exception: The unread count on the 16px dot at the circle's edge is 10px; text-xs (12px), the smallest step of the font scale, leaves no room around its digits.
          <span
            aria-hidden='true'
            data-slot='inbox-unread'
            // On the circle's edge, clear of the mark.
            className='absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[0.625rem] leading-none font-medium text-primary-foreground tabular-nums ring-2 ring-background'
          >
            {count > 99 ? '99+' : count}
          </span>
        ) : null}
      </TooltipTrigger>
      <TooltipContent side='bottom'>{label}</TooltipContent>
    </Tooltip>
  );
}
