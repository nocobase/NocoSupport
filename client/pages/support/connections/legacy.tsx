import type { ReactElement } from 'react';
import { Navigate, useLocation } from 'react-router';

/** Where each address that Connections replaced now leads: the page, at the group that holds what was there. */
const GROUP_OF: Readonly<Record<string, string>> = {
  channels: '#channels',
  integrations: '#tasks',
};

const PLATFORM_CONNECTIONS = /\/settings\/platform-connections(\/.*)?$/u;

/**
 * Routes `/settings/channels`, `/settings/integrations` and `/settings/platform-connections/*`, the addresses the
 * Connections page replaced: the two overviews go to it at their group, and the Connections plugin's page and the pages
 * over it to the same page at `/settings/connections`, keeping the search, so old links and bookmarks keep working.
 */
export default function LegacyConnectionsRedirect(): ReactElement {
  const location = useLocation();
  const platform = PLATFORM_CONNECTIONS.exec(location.pathname);
  if (platform)
    return (
      <Navigate
        replace
        to={{
          pathname: `/settings/connections${platform[1] ?? ''}`,
          search: location.search,
          hash: location.hash,
        }}
      />
    );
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
