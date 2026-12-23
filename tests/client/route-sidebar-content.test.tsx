import type {
  AppClientRegisteredRoute,
  AppClientRouteSidebarContentProps,
} from '@nocobase/app-client/plugins';
import { renderWithApp } from '@nocobase/app-testing/client';
import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SidebarProvider } from '../../client/components/ui/sidebar.js';
import {
  RouteSidebarContent,
  RouteSidebarTop,
} from '../../client/layouts/components/route-sidebar-controls.js';
import enUS from '../../client/locales/en-US.js';
import packageMetadata from '../../package.json' with { type: 'json' };

// What a module draws in its own sidebar, as the Mail plugin's `/mailboxes` does: content in place of the menu, and a
// primary action that acts on the page.

const namespace = packageMetadata.name;
const options = {
  namespace,
  namespaces: { [namespace]: enUS },
};

const route = (
  sidebar: AppClientRegisteredRoute['sidebar'],
): AppClientRegisteredRoute => ({
  name: 'mailboxes',
  id: `${namespace}:mailboxes`,
  path: '/mailboxes',
  auth: 'required',
  packageName: namespace,
  source: 'application',
  sidebar,
});

describe('a route sidebar of its own', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('draws the content the route loads', async () => {
    const Content = ({ collapsed }: AppClientRouteSidebarContentProps) => (
      <nav aria-label='Folders'>{collapsed ? 'narrow' : 'wide'}</nav>
    );
    const loader = () => Promise.resolve({ default: Content });
    // The content suspends while it loads, so the render is awaited inside `act`.
    await act(async () => {
      await renderWithApp(
        <SidebarProvider>
          <RouteSidebarContent
            sidebarRoute={route({})}
            contentLoader={loader}
          />
        </SidebarProvider>,
        options,
      );
    });
    expect(
      await screen.findByRole('navigation', { name: 'Folders' }),
    ).toHaveTextContent('wide');
  });

  it('runs a primary action in place, beside the way back', async () => {
    const onSelect = vi.fn();
    await renderWithApp(
      <SidebarProvider>
        <RouteSidebarTop
          sidebarRoute={route({
            primaryAction: {
              title: { 'en-US': 'Compose' },
              useAction: () => ({ onSelect }),
            },
          })}
        />
      </SidebarProvider>,
      options,
    );
    expect(screen.getByRole('link', { name: 'Back' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Compose' }));
    expect(onSelect).toHaveBeenCalledOnce();
  });
});
