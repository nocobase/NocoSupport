import type { ReactElement } from 'react';

import { ChannelGroupsPage } from './page.js';

/** Route `/channel-groups/slack`. */
export default function SlackGroupsPage(): ReactElement {
  return <ChannelGroupsPage provider='slack' />;
}
