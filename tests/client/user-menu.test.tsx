import { AppThemeProvider } from '../../client/theme/index.js';
import { userMenuItems } from '../../client/user-menu.js';
import {
  divider,
  hideItems,
  HideUserMenuItems,
  remaining,
  userMenuGroup,
  userMenuItem,
} from '@nocobase/app-client';
import { defineClientPlugin } from '@nocobase/app-client/plugins';
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useSyncExternalStore, type ReactElement } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';

import { DropdownMenuItem } from '#components/ui/dropdown-menu';
import { UserMenu } from '../../client/layouts/components/user-menu.js';
import { createAuthenticatedClientRenderer } from '../helpers/authenticated-client.js';

const renderAuthenticatedClient = createAuthenticatedClientRenderer();

// jsdom has no media queries; the real account menu includes the theme provider.
beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addListener() {},
    removeListener() {},
  }));
});

it('uses CJK name endings in the avatar while retaining the full account name and picture', async () => {
  const view = await renderAuthenticatedClient(
    <AppThemeProvider>
      <UserMenu />
    </AppThemeProvider>,
  );
  const user = userEvent.setup();
  const trigger = screen.getByRole('button', { name: 'Open account menu' });
  await user.tab();
  for (const [name, expected] of [
    ['周建国', '建国'],
    ['欧阳娜娜', '娜娜'],
    ['李雷', '李雷'],
    ['周 建国', '建国'],
    ['Li Lei', 'LL'],
    ['周', '周'],
  ] as const) {
    await act(async () => {
      const response = await view.identity().client.updateUser({ name });
      expect(response.error).toBeNull();
      await view.identity().refresh();
    });
    expect(trigger).toHaveTextContent(expected);
    await user.keyboard('{Enter}');
    expect(
      within(screen.getByRole('menu')).getByText(name, { exact: true }),
    ).toBeVisible();
    await user.keyboard('{Escape}');
  }
  await act(async () => {
    const response = await view.identity().client.updateUser({ name: '' });
    expect(response.error).toBeNull();
    await view.identity().refresh();
  });
  expect(trigger).toHaveTextContent(view.session.user.email[0]!.toUpperCase());
  await act(async () => {
    const response = await view
      .identity()
      .client.updateUser({ image: 'https://example.test/avatar.png' });
    expect(response.error).toBeNull();
    await view.identity().refresh();
  });
  expect(trigger.querySelector('img')).toHaveAttribute(
    'src',
    'https://example.test/avatar.png',
  );
  expect(trigger).not.toHaveTextContent('周');
});

it("opens changing one's own password from the account menu", async () => {
  await renderAuthenticatedClient(
    <AppThemeProvider>
      <UserMenu />
    </AppThemeProvider>,
    // The application registers the entry itself (`client/user-menu.ts`); the harness composes plugins only.
    {
      extraPlugins: [
        defineClientPlugin({
          packageName: '@test/application',
          userMenuItems,
        })(),
      ],
    },
  );
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Open account menu' }));
  expect(
    within(screen.getByRole('menu')).getByRole('menuitem', {
      name: 'Change password',
    }),
  ).toHaveAttribute('href', expect.stringMatching(/\/account\/password$/));
});

it('renders plugin user menu items with keyboard navigation and keeps their overlays mounted after menu dismissal', async () => {
  let overlayOpen = false;
  const listeners = new Set<() => void>();
  const setOverlayOpen = (next: boolean) => {
    overlayOpen = next;
    for (const listener of listeners) listener();
  };
  function TestOverlay(): ReactElement | null {
    const open = useSyncExternalStore(
      (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      () => overlayOpen,
    );
    return open ? <div role='dialog'>Plugin CLI dialog</div> : null;
  }
  const plugin = defineClientPlugin({
    packageName: '@test/user-menu-plugin',
    userMenuItems: [
      {
        name: 'test.cli',
        order: 100,
        component: ({ closeMenu }) => (
          <DropdownMenuItem
            onClick={() => {
              closeMenu();
              setOverlayOpen(true);
            }}
          >
            Use in agent
          </DropdownMenuItem>
        ),
        overlay: TestOverlay,
      },
    ],
  });

  await renderAuthenticatedClient(
    <AppThemeProvider>
      <UserMenu />
    </AppThemeProvider>,
    { extraPlugins: [plugin()] },
  );
  const user = userEvent.setup();
  screen.getByRole('button', { name: 'Open account menu' }).focus();
  await user.keyboard('{Enter}');
  const menu = await screen.findByRole('menu');
  expect(
    within(menu).getByRole('menuitem', { name: 'Use in agent' }),
  ).toBeVisible();

  // Navigate into the plugin item and activate it via click; dropdown closes while overlay remains open.
  await user.click(
    within(menu).getByRole('menuitem', { name: 'Use in agent' }),
  );
  expect(await screen.findByRole('dialog')).toHaveTextContent(
    'Plugin CLI dialog',
  );
  expect(screen.queryByRole('menu')).toBeNull();
});

it('composes the account menu from configuration, hiding empty groups, stray dividers and unused overlays', async () => {
  const plugin = defineClientPlugin({
    packageName: '@test/user-menu-composition',
    userMenuItems: [
      {
        name: 'test.docs',
        visibility: 'optional',
        component: () => <DropdownMenuItem>Docs</DropdownMenuItem>,
      },
      { name: 'test.empty', component: () => null },
      {
        name: 'test.cli',
        component: () => <DropdownMenuItem>Use CLI</DropdownMenuItem>,
        overlay: () => <div data-testid='cli-overlay' />,
      },
      {
        name: 'test.hidden',
        component: () => <DropdownMenuItem>Hidden</DropdownMenuItem>,
        overlay: () => <div data-testid='hidden-overlay' />,
      },
    ],
  });
  await renderAuthenticatedClient(
    <AppThemeProvider>
      <UserMenu
        menu={[
          userMenuGroup({
            id: 'help',
            title: { 'en-US': 'Help', 'zh-CN': '帮助' },
            children: [userMenuItem('test.docs')],
          }),
          divider(),
          userMenuGroup({
            id: 'tools',
            title: { 'en-US': 'Tools' },
            children: [userMenuItem('test.empty')],
          }),
          divider(),
          remaining(),
          divider(),
          userMenuItem('language'),
          divider(),
          userMenuItem('signOut'),
          hideItems('test.hidden', 'theme'),
        ]}
      />
    </AppThemeProvider>,
    { extraPlugins: [plugin()] },
  );
  expect(screen.getByTestId('cli-overlay')).toBeInTheDocument();
  expect(screen.queryByTestId('hidden-overlay')).toBeNull();
  const user = userEvent.setup();
  screen.getByRole('button', { name: 'Open account menu' }).focus();
  await user.keyboard('{Enter}');
  const menu = await screen.findByRole('menu');
  expect(
    within(menu)
      .getAllByRole('menuitem')
      .map((item) => item.textContent),
  ).toEqual([
    'Docs',
    'Personal settings',
    'Use CLI',
    'LanguageEnglish',
    'Sign out',
  ]);
  expect(within(menu).getByText('Help')).toBeVisible();
  expect(within(menu).getByText('Tools')).not.toBeVisible();
  expect(
    menu.querySelectorAll('[data-user-menu-divider]:not([hidden])'),
  ).toHaveLength(4);
});

it('hides a divider left directly below a group title once the entry above it renders nothing', async () => {
  const plugin = defineClientPlugin({
    packageName: '@test/user-menu-group-divider',
    userMenuItems: [
      { name: 'test.empty', component: () => null },
      {
        name: 'test.docs',
        component: () => <DropdownMenuItem>Docs</DropdownMenuItem>,
      },
    ],
  });
  await renderAuthenticatedClient(
    <AppThemeProvider>
      <UserMenu
        menu={[
          userMenuGroup({
            id: 'help',
            title: { 'en-US': 'Help' },
            children: [
              userMenuItem('test.empty'),
              divider(),
              userMenuItem('test.docs'),
            ],
          }),
          divider(),
          userMenuItem('signOut'),
        ]}
      />
    </AppThemeProvider>,
    { extraPlugins: [plugin()] },
  );
  const user = userEvent.setup();
  screen.getByRole('button', { name: 'Open account menu' }).focus();
  await user.keyboard('{Enter}');
  const menu = await screen.findByRole('menu');
  const group = menu.querySelector('[data-user-menu-group="help"]');
  expect(group).not.toBeNull();
  expect(within(menu).getByText('Help')).toBeVisible();
  expect(
    group!.querySelectorAll('[data-user-menu-divider]:not([hidden])'),
  ).toHaveLength(0);
  // The line under the name and email and the one between the group and Sign out stay.
  expect(
    menu.querySelectorAll('[data-user-menu-divider]:not([hidden])'),
  ).toHaveLength(2);
});

it('leaves out a built-in entry a plugin hides, with the divider above it', async () => {
  await renderAuthenticatedClient(
    <AppThemeProvider>
      <HideUserMenuItems names={['signOut']}>
        <UserMenu />
      </HideUserMenuItems>
    </AppThemeProvider>,
  );
  const user = userEvent.setup();
  screen.getByRole('button', { name: 'Open account menu' }).focus();
  await user.keyboard('{Enter}');
  const menu = await screen.findByRole('menu');
  expect(within(menu).queryByText('Sign out')).toBeNull();
  expect(within(menu).getByText('Theme')).toBeVisible();
  // Only the line under the name and email stays.
  expect(
    menu.querySelectorAll('[data-user-menu-divider]:not([hidden])'),
  ).toHaveLength(1);
});
