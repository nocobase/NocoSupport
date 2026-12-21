import {
  defineUserMenuItemOverrides,
  defineUserMenuItems,
  type AppClientUserMenuItemDefinition,
  type AppClientUserMenuItemOverride,
} from '@nocobase/app-client/plugins';

import { ChangePasswordMenuItem } from './layouts/components/change-password-menu-item.js';

/**
 * The application's own entries in the account dropdown menu, beside those its plugins register. Each is
 * `{ name, order?, component, overlay?, visibility?, routeId? }`; the component receives `closeMenu` and renders a
 * dropdown menu item. Where they appear follows `userMenu` in `client/config/header-menu.ts`.
 */
export const userMenuItems: readonly AppClientUserMenuItemDefinition[] =
  defineUserMenuItems([
    // The plugins' menus have no way to change one's own password, and Better Auth offers only the call; the page is the
    // application's own (`.agents/rules/shell.md`).
    { name: 'changePassword', component: ChangePasswordMenuItem },
  ]);

/**
 * Hides or replaces an entry a plugin or the application registered, by its name: `{ name: 'agents.cli', hidden: true }`,
 * or `{ name: 'agents.cli', component: MyEntry }`.
 */
export const userMenuItemOverrides: readonly AppClientUserMenuItemOverride[] =
  defineUserMenuItemOverrides([]);
