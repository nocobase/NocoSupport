import type { ApiCall } from '@nocobase/app-testing/client';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import { HelpCenterControl } from '../../client/pages/support/help-center/control.js';
import { renderSupport } from '../helpers/support-client.js';

afterEach(cleanup);

const copy = enUS.helpCenter;

function apiFor(enabled: boolean) {
  let version = 3;
  return vi.fn((call: ApiCall) => {
    if (call.path === 'supportSettings/helpCenter' && call.method === 'GET')
      return { data: { version, values: { enabled } } };
    if (call.path === 'supportSettings/helpCenter' && call.method === 'PUT') {
      enabled = (call.json as { values: { enabled: boolean } }).values.enabled;
      version += 1;
      return { data: { version, values: { enabled } } };
    }
    return { data: {} };
  });
}

it('says on the knowledge base whether the help center is open, and turns it with its address at hand', async () => {
  const api = apiFor(false);
  await renderSupport(<HelpCenterControl />, {
    route: '/knowledge',
    api,
    grants: { 'settings:support.helpCenter': ['read', 'update'] },
  });
  const button = await screen.findByRole('button', {
    name: new RegExp(`${copy.title}.*${copy.closedShort}`, 'u'),
  });
  const user = userEvent.setup();
  await user.click(button);
  expect(await screen.findByText(copy.enabledHint)).toBeInTheDocument();
  // The address opens in a new tab from beside its Copy.
  expect(
    screen.getByRole('button', { name: copy.openLink, exact: true }),
  ).toHaveAttribute('href', expect.stringContaining('/help'));
  await user.click(screen.getByRole('switch', { name: copy.enabled }));
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'PUT',
        path: 'supportSettings/helpCenter',
        json: { version: 3, values: { enabled: true } },
      }),
    ),
  );
});

it('shows the switch greyed for whoever may only read the setting, and nothing at all without it', async () => {
  await renderSupport(<HelpCenterControl />, {
    route: '/knowledge',
    api: apiFor(true),
    grants: { 'settings:support.helpCenter': ['read'] },
  });
  const user = userEvent.setup();
  await user.click(
    await screen.findByRole('button', {
      name: new RegExp(`${copy.title}.*${copy.open}`, 'u'),
    }),
  );
  expect(
    await screen.findByRole('switch', { name: copy.enabled }),
  ).toHaveAttribute('aria-disabled', 'true');
  cleanup();

  const api = apiFor(true);
  await renderSupport(<HelpCenterControl />, {
    route: '/knowledge',
    api,
    grants: {},
  });
  await new Promise((resolve) => setTimeout(resolve, 200));
  expect(
    screen.queryByRole('button', { name: new RegExp(copy.title, 'u') }),
  ).toBeNull();
  expect(
    api.mock.calls.some(([call]) => call.path === 'supportSettings/helpCenter'),
  ).toBe(false);
});
