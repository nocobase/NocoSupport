import { createElement, type ReactElement } from 'react';

import { SubstatusIcon } from './substatus-icon.js';
import type { TicketState } from './types.js';

/**
 * The five statuses people read, in the order they are offered. `slug` is the word for each in an address, `?status=`,
 * which reads as people read it: the keys and the ids as the seed gives them (`substatus-<key>`) stay in the code.
 */
export const TICKET_STATUSES = [
  { key: 'pending', slug: 'open', state: 'pending' },
  { key: 'waitingCustomer', slug: 'waiting', state: 'paused' },
  { key: 'scheduled', slug: 'postponed', state: 'paused' },
  { key: 'resolved', slug: 'resolved', state: 'done' },
  { key: 'closed', slug: 'closed', state: 'done' },
] as const satisfies readonly {
  readonly key: string;
  readonly slug: string;
  readonly state: TicketState;
}[];

export type TicketStatusKey = (typeof TICKET_STATUSES)[number]['key'];
export type TicketStatusSlug = (typeof TICKET_STATUSES)[number]['slug'];

/** One component per status, so a menu entry keeps its icon as the menu is drawn again. */
export const TICKET_STATUS_ICONS = Object.fromEntries(
  TICKET_STATUSES.map(({ key, state }) => [
    key,
    () => createElement(SubstatusIcon, { status: state, substatusKey: key }),
  ]),
) as Readonly<Record<TicketStatusKey, () => ReactElement>>;
