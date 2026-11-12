import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { feishuGroupSteps } from '../setup-guides.js';
import { ChannelGroupsPage } from './page.js';

/** Route `/channel-groups/feishu`. */
export default function FeishuGroupsPage(): ReactElement {
  const { t } = useTranslation();
  return <ChannelGroupsPage provider='feishu' guide={feishuGroupSteps(t)[0]} />;
}
