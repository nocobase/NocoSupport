import {
  type AppClientBadge,
  defineHeaderActionOverrides,
  defineHeaderActions,
  type AppClientHeaderActionDefinition,
  type AppClientHeaderActionOverride,
} from '@nocobase/app-client/plugins';
import { DemoModeMenu } from '@nocobase/app-plugin-demo-mode/client/menu';
import { useInboxBadge } from '@nocobase/app-plugin-notification-in-app/client';

/**
 * The application's own buttons in the header, left of the account menu, beside those its plugins register. Each is
 * `{ name, order, component, auth?, badge?, placement?, visibility?, routeId? }`; lower `order` goes further left.
 * Where they appear follows `headerActionsMenu` in `client/config/header-menu.ts`.
 */
export const headerActions: readonly AppClientHeaderActionDefinition[] =
  defineHeaderActions([
    // Demo Mode's notice and account switch (`.agents/rules/demo-data.md`), first and never inside More on a phone
    // (`beforeAccount`): it renders nothing outside a public demo deployment.
    {
      name: 'supportDemoMode',
      order: 5,
      placement: 'beforeAccount',
      component: DemoModeMenu,
    },
  ]);

/**
 * Hides or replaces a button someone registered, by its name: `{ name: 'inbox', hidden: true }`, or
 * `{ name: 'inbox', component: MyInboxButton }`.
 */
export const headerActionOverrides: readonly AppClientHeaderActionOverride[] =
  defineHeaderActionOverrides([
    // The in-app plugin's button and count, always in the theme's primary colour: the plugin keeps that for what waits
    // on the viewer and draws a plain unread count grey.
    { name: 'inbox', badge: usePrimaryInboxBadge },
  ]);

function usePrimaryInboxBadge(): AppClientBadge | undefined {
  const badge = useInboxBadge();
  return badge && { ...badge, tone: 'attention' };
}
