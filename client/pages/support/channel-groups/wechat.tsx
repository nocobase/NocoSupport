import type { ReactElement } from 'react';

import { ChannelGroupsPage } from './page.js';

/** Route `/channel-groups/wechat`. */
export default function WechatGroupsPage(): ReactElement {
  return <ChannelGroupsPage provider='wechat' />;
}
