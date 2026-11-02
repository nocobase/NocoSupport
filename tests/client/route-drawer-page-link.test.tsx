import { screen, within } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import { RouteDrawer } from '../../client/components/route-drawer.js';
import enUS from '../../client/locales/en-US.js';
import { apiError, renderSupport } from '../helpers/support-client.js';

const api = vi.fn(() => apiError(404, 'NOT_HANDLED'));

function Drawer({ pageTo }: { readonly pageTo?: string }) {
  return (
    <Routes>
      <Route
        path='/list/:id'
        element={
          <RouteDrawer title='Acme Robotics' pageTo={pageTo}>
            <p>Body</p>
          </RouteDrawer>
        }
      />
    </Routes>
  );
}

describe('route drawer', () => {
  it('offers the record’s own page beside Close when it has one', async () => {
    await renderSupport(<Drawer pageTo='/companies/c-1/services' />, {
      route: '/list/c-1',
      grants: {},
      api,
    });

    const drawer = await screen.findByRole('dialog', { name: 'Acme Robotics' });
    expect(
      within(drawer).getByRole('button', {
        name: enUS['routeOverlay.openPage'],
      }),
    ).toHaveAttribute('href', '/companies/c-1/services');
  });

  it('offers no page for a record that only has its drawer', async () => {
    await renderSupport(<Drawer />, { route: '/list/c-1', grants: {}, api });

    const drawer = await screen.findByRole('dialog', { name: 'Acme Robotics' });
    expect(
      within(drawer).queryByRole('button', {
        name: enUS['routeOverlay.openPage'],
      }),
    ).not.toBeInTheDocument();
  });
});
