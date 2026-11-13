import { expect, it } from 'vitest';

import { allTicketsLink } from '../../client/pages/support/tickets/all-tickets-link.js';

it('opens a ticket among All tickets, which lists every ticket whatever its status', () => {
  expect(allTicketsLink({ id: 't-1' })).toEqual({
    pathname: '/tickets/everything/t-1',
  });
  expect(allTicketsLink({ id: 't 1' })).toEqual({
    pathname: '/tickets/everything/t%201',
  });
});
