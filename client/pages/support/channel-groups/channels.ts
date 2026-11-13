import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';

import type { ImGroupProvider } from '../im-channel/types.js';

/** A group channel as the sidebar needs it (`GET /supportImGroups/channels`). */
export interface GroupChannel {
  readonly provider: ImGroupProvider;
  readonly connected: boolean;
  readonly groups: number;
  /** Groups that need someone: not yet bound to a company, or with messages waiting or failed. */
  readonly pending: number;
}

const GROUP_CHANNELS_KEY = ['support', 'imGroups', 'channels'] as const;

// A message waits as soon as it arrives in an unbound group; the count follows within half a minute.
const REFRESH_MS = 30_000;

/**
 * The group channels in use and what waits in each, for the sidebar: which entries it shows (`ChannelGroupsMenu`) and
 * their counts (`useChannelGroupBadges`), read once for both. Nothing for someone who may not read the groups.
 */
export function useGroupChannels(): readonly GroupChannel[] | undefined {
  const api = useApiClient();
  const access = useCan({
    resource: { type: 'settings', id: 'support.imGroups' },
    action: 'read',
  });
  const query = useQuery({
    queryKey: GROUP_CHANNELS_KEY,
    queryFn: () =>
      api.request<{ data: GroupChannel[] }>({
        path: 'supportImGroups/channels',
      }),
    enabled: access.can,
    retry: false,
    refetchInterval: REFRESH_MS,
    staleTime: 15_000,
  });
  // An answer without its list (a proxy, an older server) reads as no channels rather than breaking the sidebar.
  const channels = query.data?.data;
  return access.can && !query.error && Array.isArray(channels)
    ? channels
    : undefined;
}

/** Each group channel's entry's count: the messages its page asks someone to deal with. */
export function useChannelGroupBadges(): Readonly<Record<string, number>> {
  const channels = useGroupChannels();
  const signature = (channels ?? [])
    .map(({ provider, pending }) => `${provider}:${pending}`)
    .join(',');
  return useMemo(
    () =>
      Object.fromEntries(
        (signature ? signature.split(',') : []).map((entry) => {
          const [provider, pending] = entry.split(':');
          return [`${provider}Groups`, Number(pending)];
        }),
      ),
    [signature],
  );
}

/** Reads the channels again, as when a group on a page was bound, removed or retried. */
export function useRefreshGroupChannels(): () => void {
  const queryClient = useQueryClient();
  return useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: GROUP_CHANNELS_KEY });
  }, [queryClient]);
}
