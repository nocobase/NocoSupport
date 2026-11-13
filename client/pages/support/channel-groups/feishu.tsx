import type { ReactElement } from 'react';

import { ChannelGroupsPage } from './page.js';

/** Route `/channel-groups/feishu`. */
export default function FeishuGroupsPage(): ReactElement {
  return <ChannelGroupsPage provider='feishu' />;
}
