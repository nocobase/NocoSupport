import type { ReactElement } from 'react';

import { IntegrationTile } from '../integrations/integration-tile.js';
import { TicketChannelIcon } from '../tickets/channel.js';
import type { TicketSource } from '../tickets/types.js';

/** A channel's mark before its settings page's title, as its card on Channels shows it. */
export function ChannelTile({
  source,
}: {
  readonly source: TicketSource;
}): ReactElement {
  return (
    <IntegrationTile size='sm'>
      <TicketChannelIcon source={source} className='size-4' colored />
    </IntegrationTile>
  );
}
