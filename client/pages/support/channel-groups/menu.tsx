import {
  type ReactElement,
  useCallback,
  useContext,
  useEffect,
  useRef,
} from 'react';
import { Outlet, useLocation } from 'react-router';

import { AppNavigationItemsContext } from '../../../layouts/app-navigation-items.js';
import type { RouteNavigationItem } from '../../../routing/route-navigation.js';
import { useGroupChannels, useRefreshGroupChannels } from './channels.js';

/**
 * Leaves out, wherever it stands in the menu, the entry of each channel named, and a group left with no entry (the
 * Channels group of someone who may open only those).
 */
function withoutChannels(
  items: readonly RouteNavigationItem[],
  hidden: ReadonlySet<string>,
): RouteNavigationItem[] {
  return items.flatMap((item) => {
    if (hidden.has(item.route.name)) return [];
    if (!item.children.length) return [item];
    const children = withoutChannels(item.children, hidden);
    return children.length ? [{ ...item, children }] : [];
  });
}

/**
 * Above the staff shell (`client/routing/app-router.tsx`), inside the tags' menu: leaves out of Service > Channels each
 * group channel that is neither connected nor has a group, so the menu offers only the channels in use. Until the
 * answer comes, and for someone who may not read the groups, the entries stay as the routes made them (the route's
 * own permission already hides them from the latter). Read again on moving to another part of the application, so a
 * channel connected in the settings shows on leaving them.
 */
export function ChannelGroupsMenu(): ReactElement {
  const outer = useContext(AppNavigationItemsContext);
  const channels = useGroupChannels();
  const refresh = useRefreshGroupChannels();
  const { pathname } = useLocation();
  const part = pathname.split('/')[1];
  const shownPartRef = useRef(part);
  useEffect(() => {
    if (shownPartRef.current === part) return;
    shownPartRef.current = part;
    refresh();
  }, [part, refresh]);

  const hidden = (channels ?? [])
    .filter(({ connected, groups }) => !connected && groups === 0)
    .map(({ provider }) => `${provider}Groups`)
    .join(',');
  const transform = useCallback(
    (items: readonly RouteNavigationItem[]) => {
      const inner = outer(items);
      return hidden
        ? withoutChannels(inner, new Set(hidden.split(',')))
        : inner;
    },
    [outer, hidden],
  );
  return (
    <AppNavigationItemsContext value={transform}>
      <Outlet />
    </AppNavigationItemsContext>
  );
}
