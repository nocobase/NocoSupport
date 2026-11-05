import { useCan } from '@nocobase/app-plugin-authorization/client';
import { type ReactElement, useCallback, useEffect, useRef } from 'react';
import { Outlet, useLocation } from 'react-router';

import { ticketSubstatusNavigation } from '#lib/navigation-transform';

import { AppNavigationItemsContext } from '../../../layouts/app-navigation-items.js';
import type { RouteNavigationItem } from '../../../routing/route-navigation.js';
import { useTicketFormat } from './format.js';
import { useTicketOptions } from './options.js';
import { SubstatusIcon } from './substatus-icon.js';
import { TICKET_STATES, type TicketState } from './types.js';

const MENU_ICONS = new Map<string, () => ReactElement>();

/** One for each sub-status, so that an entry keeps its icon, rather than a new one, as the menu is drawn again. */
function menuIcon(status: TicketState, key: string): () => ReactElement {
  const id = `${status}:${key}`;
  let icon = MENU_ICONS.get(id);
  if (!icon) {
    icon = () => <SubstatusIcon status={status} substatusKey={key} />;
    MENU_ICONS.set(id, icon);
  }
  return icon;
}

/**
 * Above the staff shell (`client/routing/app-router.tsx`): gives All tickets' Status group in the sidebar the sub-statuses,
 * which an administrator can change. Read again on moving to another part of the application, so a change made in the
 * settings shows on leaving them.
 */
export function TicketMenuSubstatuses(): ReactElement {
  const access = useCan({
    resource: { type: 'page', id: 'support.tickets' },
    action: 'access',
  });
  const { options, reload } = useTicketOptions(access.can);
  const format = useTicketFormat();
  const { pathname } = useLocation();
  const part = pathname.split('/')[1];
  const shownPartRef = useRef(part);
  useEffect(() => {
    if (shownPartRef.current === part) return;
    shownPartRef.current = part;
    if (access.can) reload();
  }, [part, access.can, reload]);

  const substatuses = TICKET_STATES.flatMap((status) =>
    (options?.substatuses[status] ?? []).map((item) => ({
      id: item.id,
      status,
      key: item.key,
      label: format.substatusName(item),
    })),
  );
  const signature = JSON.stringify(substatuses);
  const transform = useCallback(
    (items: readonly RouteNavigationItem[]) =>
      ticketSubstatusNavigation(
        items,
        (JSON.parse(signature) as typeof substatuses).map((item) => ({
          ...item,
          icon: menuIcon(item.status, item.key),
        })),
      ),
    [signature],
  );
  return (
    <AppNavigationItemsContext value={transform}>
      <Outlet />
    </AppNavigationItemsContext>
  );
}
