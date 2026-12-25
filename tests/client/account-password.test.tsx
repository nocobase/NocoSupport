import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, Route, Routes } from 'react-router';
import { afterEach, expect, it } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import AccountPasswordPage from '../../client/pages/account/password.js';
import { renderSupport } from '../helpers/support-client.js';

afterEach(cleanup);

it('asks before leaving with a password typed, and not without one', async () => {
  const user = userEvent.setup();
  await renderSupport(
    <>
      <Link to='/elsewhere'>Elsewhere</Link>
      <Link to='/account/password'>Password</Link>
      <Routes>
        <Route path='/account/password' element={<AccountPasswordPage />} />
        <Route path='/elsewhere' element={<p>Another page</p>} />
      </Routes>
    </>,
    { api: () => ({ data: {} }), grants: {}, route: '/account/password' },
  );
  await user.click(await screen.findByRole('link', { name: 'Elsewhere' }));
  expect(await screen.findByText('Another page')).toBeTruthy();
  await user.click(screen.getByRole('link', { name: 'Password' }));

  const current = await screen.findByLabelText(
    new RegExp(enUS.portal.password.current),
  );
  await user.type(current, 'typed-value');
  await user.click(screen.getByRole('link', { name: 'Elsewhere' }));
  await user.click(
    within(await screen.findByRole('alertdialog')).getByRole('button', {
      name: enUS.settings.cancel,
    }),
  );
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  expect(current).toHaveValue('typed-value');

  await user.click(screen.getByRole('link', { name: 'Elsewhere' }));
  await user.click(
    within(await screen.findByRole('alertdialog')).getByRole('button', {
      name: enUS.settings.confirm,
    }),
  );
  expect(await screen.findByText('Another page')).toBeTruthy();
});
