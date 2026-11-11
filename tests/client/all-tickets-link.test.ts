import { expect, it } from 'vitest';

import { allTicketsLink } from '../../client/pages/support/tickets/all-tickets-link.js';

it('opens a ticket among All tickets with a list it is in', () => {
  // Still to be done: All tickets' own list has it.
  expect(
    allTicketsLink({ id: 't-1', status: 'open', substatus: null }),
  ).toEqual({ pathname: '/tickets/all/t-1' });
  expect(
    allTicketsLink({
      id: 't-1',
      status: 'paused',
      substatus: { key: 'waitingCustomer' },
    }),
  ).toEqual({ pathname: '/tickets/all/t-1' });
  // Finished: among those of its own status.
  expect(
    allTicketsLink({
      id: 't-1',
      status: 'done',
      substatus: { key: 'resolved' },
    }),
  ).toEqual({ pathname: '/tickets/all/t-1', search: '?status=resolved' });
  expect(
    allTicketsLink({ id: 't-1', status: 'done', substatus: { key: 'closed' } }),
  ).toEqual({ pathname: '/tickets/all/t-1', search: '?status=closed' });
  // Its status not known, or finished without one: among every ticket.
  expect(allTicketsLink({ id: 't 1' })).toEqual({
    pathname: '/tickets/all/t%201',
    search: '?status=all',
  });
  expect(
    allTicketsLink({ id: 't-1', status: 'done', substatus: null }),
  ).toEqual({ pathname: '/tickets/all/t-1', search: '?status=all' });
});
