import type { ReactElement } from 'react';
import { Navigate, useLocation } from 'react-router';

/** Where each address that Connections replaced now leads: the page, at the group that holds what was there. */
const GROUP_OF: Readonly<Record<string, string>> = {
  channels: '#channels',
  integrations: '#tasks',
};

/**
 * Routes `/settings/channels` and `/settings/integrations`: the two overviews Connections replaced. Each goes to
 * `/settings/connections`, at its group, keeping the search, so old links and bookmarks keep working.
 */
export default function LegacyConnectionsRedirect(): ReactElement {
  const location = useLocation();
  const last = location.pathname.replace(/\/+$/u, '').split('/').pop() ?? '';
  return (
    <Navigate
      replace
      to={{
        pathname: '/settings/connections',
        search: location.search,
        hash: GROUP_OF[last] ?? '',
      }}
    />
  );
}
