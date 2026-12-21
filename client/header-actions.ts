import {
  defineHeaderActionOverrides,
  defineHeaderActions,
  type AppClientHeaderActionDefinition,
  type AppClientHeaderActionOverride,
} from '@nocobase/app-client/plugins';
import { DemoModeMenu } from '@nocobase/app-plugin-demo-mode/client/menu';

import { InboxHeaderButton } from './pages/inbox/header-button.js';

/**
 * The application's own buttons in the header, left of the account menu, beside those its plugins register. Each is
 * `{ name, order, component, auth?, badge?, placement?, visibility?, routeId? }`; lower `order` goes further left.
 * Where they appear follows `headerActionsMenu` in `client/config/header-menu.ts`.
 */
export const headerActions: readonly AppClientHeaderActionDefinition[] =
  defineHeaderActions([
    // Demo Mode's notice and account switch (`.agents/rules/demo-data.md`), first: it renders nothing outside a public
    // demo deployment.
    {
      name: 'supportDemoMode',
      order: 5,
      component: DemoModeMenu,
    },
    // The application's inbox, with the count of unread notifications: its own page (`/inbox`, `client/pages/inbox/`)
    // lists the support notices beside the in-app plugin's, so it stands in for the plugin's button, hidden below.
    {
      name: 'supportInbox',
      order: 10,
      component: InboxHeaderButton,
    },
  ]);

/**
 * Hides or replaces a button someone registered, by its name: `{ name: 'inbox', hidden: true }`, or
 * `{ name: 'inbox', component: MyInboxButton }`.
 */
export const headerActionOverrides: readonly AppClientHeaderActionOverride[] =
  defineHeaderActionOverrides([
    // The in-app plugin's inbox button and page: the application's own stand in for them.
    { name: 'inbox', hidden: true },
  ]);
