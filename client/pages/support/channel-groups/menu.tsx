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
import {
  useFormChannelOn,
  useFormRequestsTotal,
  useRefreshFormChannelOn,
} from '../form-requests/pending-count.js';
import {
  useMailChannelOn,
  usePendingMailTotal,
  useRefreshMailChannelOn,
} from '../mail/pending-count.js';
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

/** Whether a channel is off with nothing left on its page: only then is its entry left out. */
const unused = (on: boolean | undefined, waiting: number | undefined) =>
  on === false && waiting === 0;

/**
 * Above the staff shell (`client/routing/app-router.tsx`), inside the tags' menu: leaves out of Service > Channels each
 * channel not in use, so the menu offers only the channels set up on the Connections page: a group channel neither
 * connected nor with a group, Mail with no mailbox receiving and no mail waiting, Forms with the web form off and no
 * request waiting; what still waits keeps its entry, so it can be dealt with after the channel is turned off. Until
 * the answers come, and for someone who may not read a channel's page, the entries stay as the routes made them (the
 * route's own permission already hides them from the latter). Read again on moving to another part of the
 * application, so a channel set up in the settings shows on leaving them.
 */
export function ChannelGroupsMenu(): ReactElement {
  const outer = useContext(AppNavigationItemsContext);
  const channels = useGroupChannels();
  const refreshGroups = useRefreshGroupChannels();
  const refreshMail = useRefreshMailChannelOn();
  const refreshForm = useRefreshFormChannelOn();
  const mailOn = useMailChannelOn();
  const mailWaiting = usePendingMailTotal();
  const formOn = useFormChannelOn();
  const formWaiting = useFormRequestsTotal();
  const { pathname } = useLocation();
  const part = pathname.split('/')[1];
  const shownPartRef = useRef(part);
  useEffect(() => {
    if (shownPartRef.current === part) return;
    shownPartRef.current = part;
    refreshGroups();
    refreshMail();
    refreshForm();
  }, [part, refreshGroups, refreshMail, refreshForm]);

  const hidden = [
    ...(channels ?? [])
      .filter(({ connected, groups }) => !connected && groups === 0)
      .map(({ provider }) => `${provider}Groups`),
    ...(unused(mailOn, mailWaiting) ? ['pendingMail'] : []),
    ...(unused(formOn, formWaiting) ? ['formRequests'] : []),
  ].join(',');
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
