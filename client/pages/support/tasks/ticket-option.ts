import { createElement } from 'react';

import type { CodedOption } from '../remote-picker.js';
import type { SubstatusRef } from '../tickets/types.js';
import { TicketOptionStatus } from './ticket-option-status.js';
import type { TicketRef } from './types.js';

/** A ticket as a picker offers it: its number, its title and, where the row carries it, its status. */
export function ticketOption(
  ticket: TicketRef & { readonly substatus?: SubstatusRef | null },
  format: { readonly number: (value: number) => string },
): CodedOption {
  return {
    id: ticket.id,
    code: format.number(ticket.number),
    name: ticket.title,
    ...(ticket.substatus
      ? {
          trailing: createElement(TicketOptionStatus, {
            substatus: ticket.substatus,
          }),
        }
      : {}),
  };
}
