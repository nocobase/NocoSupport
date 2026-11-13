import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  TestI18nProvider,
  createTestI18nRuntime,
} from '@nocobase/i18n/testing';
import { NavigationGuardProvider } from '@nocobase/app-client';
import { useEffect, type ReactNode } from 'react';
import {
  MemoryRouter,
  Outlet,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router';
import { describe, expect, it } from 'vitest';

import { markFormSaved } from '../../client/components/discard-guard';
import { RouteDrawer } from '../../client/components/route-drawer';
import { useRouteOverlay } from '../../client/components/use-route-overlay';
import enUS from '../../client/locales/en-US.js';

// A plain `<form>` in a route overlay says when its save succeeded (`markFormSaved`), so the overlay does not ask to
// discard what it already saved: a settings page in a drawer that stays open, or an editor that closes itself.

const runtime = await createTestI18nRuntime({
  application: { namespace: '@nocobase/app-template-default', resources: enUS },
});

function I18n({ children }: { readonly children: ReactNode }) {
  return <TestI18nProvider runtime={runtime}>{children}</TestI18nProvider>;
}

function Cancel() {
  const { close } = useRouteOverlay();
  return <button onClick={() => void close()}>Cancel</button>;
}

/** Saves what is typed; "leave" also closes the drawer, as an editor does, anything else keeps it open. */
function SettingsDrawer() {
  const navigate = useNavigate();
  return (
    <RouteDrawer title='Settings' footer={<Cancel />}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const value = (form.elements.namedItem('name') as HTMLInputElement)
            .value;
          markFormSaved(form);
          if (value === 'leave') void navigate('..');
        }}
      >
        <input aria-label='Name' name='name' defaultValue='Pump' />
        <button type='submit'>Save</button>
      </form>
    </RouteDrawer>
  );
}

function setup() {
  const at: { path?: string } = {};
  function Probe() {
    const { pathname } = useLocation();
    useEffect(() => {
      at.path = pathname;
    });
    return null;
  }
  render(
    <MemoryRouter initialEntries={['/list', '/list/settings']} initialIndex={1}>
      <NavigationGuardProvider>
        <Probe />
        <Routes>
          <Route path='/list' element={<Outlet />}>
            <Route path='settings' element={<SettingsDrawer />} />
          </Route>
        </Routes>
      </NavigationGuardProvider>
    </MemoryRouter>,
    { wrapper: I18n },
  );
  return at;
}

describe('a plain form that says it is saved', () => {
  it('closes its drawer without asking once saved, and asks again once changed after that', async () => {
    const at = setup();
    const field = await screen.findByRole('textbox', { name: 'Name' });
    await userEvent.type(field, ' 2');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    // Changed again after the save: that is unsaved.
    await userEvent.type(field, '3');
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    const prompt = await screen.findByRole('alertdialog', {
      name: 'Discard changes?',
    });
    await userEvent.click(
      within(prompt).getByRole('button', { name: 'Keep editing' }),
    );
    await waitFor(() =>
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument(),
    );

    // Saved once more: the drawer closes without the question.
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(at.path).toBe('/list'));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('lets a save that closes the drawer leave without asking', async () => {
    const at = setup();
    const field = await screen.findByRole('textbox', { name: 'Name' });
    await userEvent.clear(field);
    await userEvent.type(field, 'leave');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(at.path).toBe('/list'));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });
});
