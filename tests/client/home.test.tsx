import { screen } from '@testing-library/react';
import { Route, Routes, useLocation } from 'react-router';
import { expect, it } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import HomePage from '../../client/pages/home/index.js';
import { createAuthenticatedClientRenderer } from '../helpers/authenticated-client.js';

const renderAuthenticatedClient = createAuthenticatedClientRenderer();

function Where() {
  return <output aria-label='Route'>{useLocation().pathname}</output>;
}

const page = (
  <Routes>
    <Route path='/' element={<HomePage />} />
    <Route path='*' element={<Where />} />
  </Routes>
);

it('goes straight on to My tickets for whoever may open it', async () => {
  await renderAuthenticatedClient(page, {
    route: '/',
    member: true,
    grants: [
      {
        resource: { type: 'page', id: 'support.myTickets' },
        actions: [{ action: 'access' }],
      },
    ],
  });
  expect(
    await screen.findByRole('status', { name: 'Route' }),
  ).toHaveTextContent('/my-tickets');
});

it('tells an account with no role yet to ask an administrator, rather than refusing it', async () => {
  await renderAuthenticatedClient(page, { route: '/', member: true });
  expect(
    await screen.findByText(enUS.landing.noRole.title),
  ).toBeInTheDocument();
  expect(screen.getByText(enUS.landing.noRole.description)).toBeInTheDocument();
  expect(screen.queryByRole('status', { name: 'Route' })).toBeNull();
});
