import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ComponentType, ReactElement } from 'react';

import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { useListData } from '#hooks/use-list-data';

import { SETTINGS_IN_DRAWER } from '../channel-settings-drawer.js';
import { ChannelTile } from '../channels/channel-tile.js';
import { LoadError } from '../load-error.js';
import { settingsPage } from '../settings-layout.js';
import { SetupGuide, type SetupGroup, type SetupStep } from '../setup-guide.js';
import { TableSkeleton } from '../skeletons.js';
import { ImAutoRepliesSection } from './auto-replies.js';
import { ImGroupsElsewhere } from './groups-elsewhere.js';
import {
  IM_GROUP_BASES,
  PERSON_PROVIDERS,
  type ImGroupProvider,
} from './types.js';

export interface ChannelSettingsProps {
  readonly inDrawer?: boolean;
}

export interface ConnectionProps<App> {
  readonly app: App;
  readonly channel: ImGroupProvider;
  readonly editable: boolean;
  readonly onSaved: () => void;
}

export function ImChannelSettingsPage<
  App extends { readonly configured: boolean },
>({
  channel,
  inDrawer,
  steps,
  form: Form,
  formKey,
}: ChannelSettingsProps & {
  readonly channel: ImGroupProvider;
  readonly steps: (app: App) => SetupGroup[] | SetupStep[];
  readonly form: ComponentType<ConnectionProps<App>>;
  readonly formKey?: (app: App) => string;
}): ReactElement {
  const { t } = useTranslation();
  const { can: editable } = useCan({
    resource: { type: 'settings', id: `support.${channel}` },
    action: 'update',
  });
  const base = IM_GROUP_BASES[channel];
  const request = useListData<{ data: App }>(base);
  const app = request.data?.data;
  return (
    <PageContainer className={inDrawer ? SETTINGS_IN_DRAWER : settingsPage}>
      <PageHeader
        compact
        media={<ChannelTile source={channel} />}
        title={t(`${channel}.title`)}
        description={t(`${channel}.description`)}
      />
      {app ? (
        <SetupGuide
          standalone
          defaultOpen={!app.configured}
          steps={steps(app)}
        />
      ) : null}
      {request.error ? (
        <LoadError error={request.error} onRetry={request.reload} />
      ) : app ? (
        <Form
          key={formKey?.(app) ?? String(app.configured)}
          channel={channel}
          app={app}
          editable={editable}
          onSaved={request.reload}
        />
      ) : (
        <TableSkeleton />
      )}
      <ImGroupsElsewhere provider={channel} title={t(`${channel}.groups`)} />
      <ImAutoRepliesSection
        base={base}
        channel={channel}
        personal={PERSON_PROVIDERS.has(channel)}
        editable={editable}
      />
    </PageContainer>
  );
}
