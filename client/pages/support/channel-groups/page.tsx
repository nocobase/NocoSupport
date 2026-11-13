import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useCallback } from 'react';
import { Outlet } from 'react-router';

import { AppliedFiltersBar, FilterMenu } from '#components/filter-menu';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { Spinner } from '#components/ui/spinner';
import { useListData } from '#hooks/use-list-data';

import { ChannelSettingsLink } from '../channel-settings-link.js';
import { ChannelTile } from '../channels/channel-tile.js';
import { SetupGuide } from '../setup-guide.js';
import type { SetupGroup } from '../setup-guide.js';
import { useRefreshGroupChannels } from './channels.js';
import { useGroupFilters } from './filters.js';
import { ImGroupsSection } from '../im-channel/groups-section.js';
import {
  IM_GROUP_BASES,
  type ImGroup,
  type ImGroupProvider,
  type ImOutletContext,
} from '../im-channel/types.js';

/** Internal and external are Feishu's and Slack's: Discord and Teams channels have no such thing. */
const KIND_CHANNELS: ReadonlySet<ImGroupProvider> = new Set([
  'feishu',
  'slack',
]);

/**
 * Routes `/channel-groups/<channel>`: one group channel's groups (Feishu groups, or Slack, Discord or Teams channels) and
 * which company each is. Daily work, under Service > Channels beside the mail and the form requests, one entry per
 * channel (`ChannelGroupsMenu` leaves out one not connected); connecting the channel stays in its settings.
 */
export function ChannelGroupsPage({
  provider,
  guide,
}: {
  readonly provider: ImGroupProvider;
  /** How a group of this channel is set up, shown above its groups. */
  readonly guide?: SetupGroup;
}): ReactElement {
  const { t } = useTranslation();
  const can = useCan({
    resource: { type: 'settings', id: 'support.imGroups' },
    action: 'update',
  });
  const base = IM_GROUP_BASES[provider];
  const list = useListData<{ data: ImGroup[] }>(`${base}/groups`);
  // A binding, a removal or a retry changes what waits, so the sidebar's count is read again with the list.
  const refreshCounts = useRefreshGroupChannels();
  const { reload: reloadList } = list;
  const reload = useCallback(() => {
    reloadList();
    refreshCounts();
  }, [reloadList, refreshCounts]);
  const groups = { ...list, reload };
  const context: ImOutletContext = { reload, groups: list.data?.data };
  const showKind = KIND_CHANNELS.has(provider);
  const filters = useGroupFilters(list.data?.data, showKind);
  return (
    <>
      <PageContainer>
        <PageHeader
          compact
          media={<ChannelTile source={provider} />}
          title={t(`navigation.${provider}Groups`)}
          description={t(`${provider}.groupsHint`)}
          actions={
            <>
              {groups.loading && groups.data ? (
                <Spinner className='text-muted-foreground' />
              ) : null}
              <FilterMenu
                dimensions={filters.dimensions}
                keyword={filters.keyword}
                onClear={filters.clear}
              />
              <ChannelSettingsLink
                to={`/settings/${provider}`}
                settings={`support.${provider}`}
              />
            </>
          }
        />
        {guide && groups.data ? (
          // How a customer's group is set up, before the groups: open until there is one.
          <SetupGuide
            standalone
            defaultOpen={!groups.data.data.length}
            title={guide.title}
            steps={guide.steps}
          />
        ) : null}
        {/* The filters applied, at the top of the list. */}
        <AppliedFiltersBar
          dimensions={filters.dimensions}
          keyword={filters.keyword}
        />
        <ImGroupsSection
          bare
          request={groups}
          editable={can.can}
          base={base}
          showKind={showKind}
          rows={filters.rows}
          filtered={filters.filtered}
          onClearFilters={filters.clear}
        />
      </PageContainer>
      <Outlet context={context} />
    </>
  );
}
