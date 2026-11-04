import type { ReactElement } from 'react';

import TicketPage from './index.js';

// Route `:ticketId` under a ticket list: the ticket's page, its company and contact opening in drawers over it.
export default function TicketPageWithCustomerDrawers(): ReactElement {
  return <TicketPage customerDrawers />;
}
