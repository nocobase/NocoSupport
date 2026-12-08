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
import { useGroupChannelChanges, useRefreshGroupChannels } from './channels.js';
import { useGroupFilters } from './filters.js';
import { ImGroupsSection } from '../im-channel/groups-section.js';
import {
  IM_GROUP_BASES,
  type ImGroup,
  type ImGroupProvider,
  type ImOutletContext,
  PERSON_PROVIDERS,
} from '../im-channel/types.js';

/** Internal and external are Feishu's and Slack's: Discord and Teams channels have no such thing. */
const KIND_CHANNELS: ReadonlySet<ImGroupProvider> = new Set([
  'feishu',
  'slack',
]);

/**
 * Routes `/channel-groups/<channel>`: one chat channel's groups (Feishu groups, or Slack, Discord or Teams channels; a
 * WhatsApp or WeChat customer each) and which company each is. Daily work, under Support > Channels beside the mail and the form requests, one entry per
 * channel (`ChannelGroupsMenu` leaves out one not connected); connecting the channel stays in its settings.
 */
export function ChannelGroupsPage({
  provider,
}: {
  readonly provider: ImGroupProvider;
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
  // A channel the bot just joined, or a new message waiting, shows without reloading the page.
  useGroupChannelChanges(provider, reloadList);
  const groups = { ...list, reload };
  const context: ImOutletContext = { reload, groups: list.data?.data };
  const showKind = KIND_CHANNELS.has(provider);
  const filters = useGroupFilters(list.data?.data, showKind);
  return (
    <>
      <PageContainer>
        {/* As the mail page's: the title and the list's tools on one line, no description under it. */}
        <PageHeader
          // The sidebar entry names the platform; the page says what it lists.
          title={t(`imChannel.groupsTitle.${provider}`)}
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
              <ChannelSettingsLink settings={`support.${provider}`} />
            </>
          }
        />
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
          // Feishu's are groups; Slack's, Discord's and Teams' are channels; WhatsApp's and WeChat's are customers.
          nameLabel={t(
            PERSON_PROVIDERS.has(provider)
              ? 'imChannel.fields.customer'
              : provider === 'feishu'
                ? 'imChannel.fields.groupName'
                : 'imChannel.fields.channelName',
          )}
          rows={filters.rows}
          filtered={filters.filtered}
          onClearFilters={filters.clear}
        />
      </PageContainer>
      <Outlet context={context} />
    </>
  );
}
