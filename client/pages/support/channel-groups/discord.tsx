import type { ReactElement } from 'react';

import { ChannelGroupsPage } from './page.js';

/** Route `/channel-groups/discord`. */
export default function DiscordGroupsPage(): ReactElement {
  return <ChannelGroupsPage provider='discord' />;
}
