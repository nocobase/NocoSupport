import type { ReactElement } from 'react';

import { ChannelGroupsPage } from './page.js';

/** Route `/channel-groups/whatsapp`. */
export default function WhatsappGroupsPage(): ReactElement {
  return <ChannelGroupsPage provider='whatsapp' />;
}
