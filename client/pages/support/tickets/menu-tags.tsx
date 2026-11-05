import { useCan } from '@nocobase/app-plugin-authorization/client';
import { type ReactElement, useCallback, useEffect, useRef } from 'react';
import { Outlet, useLocation } from 'react-router';
import { TagIcon } from 'lucide-react';

import { ticketTagNavigation } from '#lib/navigation-transform';

import { AppNavigationItemsContext } from '../../../layouts/app-navigation-items.js';
import type { RouteNavigationItem } from '../../../routing/route-navigation.js';
import { useTicketOptions } from './options.js';
import { isPresetTagColor, type TagColor } from './types.js';

const MENU_ICONS = new Map<string, () => ReactElement>();

/** One for each colour, so that an entry keeps its icon, rather than a new one, as the menu is drawn again. */
function menuIcon(color: TagColor): () => ReactElement {
  let icon = MENU_ICONS.get(color);
  if (!icon) {
    // As a tag reads everywhere else: its icon, in its colour.
    const style = {
      color: isPresetTagColor(color) ? `var(--tag-${color})` : color,
    };
    icon = () => <TagIcon aria-hidden='true' style={style} />;
    MENU_ICONS.set(color, icon);
  }
  return icon;
}

/**
 * Above the staff shell (`client/routing/app-router.tsx`): gives All tickets' sidebar menu the enabled tags, which an
 * administrator can change. Read again on moving to another part of the application, so a change made in the settings
 * shows on leaving them.
 */
export function TicketMenuTags(): ReactElement {
  const access = useCan({
    resource: { type: 'page', id: 'support.tickets' },
    action: 'access',
  });
  const { options, reload } = useTicketOptions(access.can);
  const { pathname } = useLocation();
  const part = pathname.split('/')[1];
  const shownPartRef = useRef(part);
  useEffect(() => {
    if (shownPartRef.current === part) return;
    shownPartRef.current = part;
    if (access.can) reload();
  }, [part, access.can, reload]);

  const signature = JSON.stringify(
    (options?.tags ?? []).map(({ id, name, color }) => ({ id, name, color })),
  );
  const transform = useCallback(
    (items: readonly RouteNavigationItem[]) =>
      ticketTagNavigation(
        items,
        (
          JSON.parse(signature) as {
            id: string;
            name: string;
            color: TagColor;
          }[]
        ).map(({ id, name, color }) => ({ id, name, icon: menuIcon(color) })),
      ),
    [signature],
  );
  return (
    <AppNavigationItemsContext value={transform}>
      <Outlet />
    </AppNavigationItemsContext>
  );
}
