import { createContext } from 'react';

import type { RouteNavigationItem } from '../routing/route-navigation.js';

/**
 * Application change (`.agents/rules/shell.md`): what `AppLayout` does to its menu after the routes have made it, for
 * entries that come from data rather than from a route. As with the counts, the application provides it above the layout
 * (`client/routing/app-router.tsx`), so the layout itself needs no business services; without a provider it does nothing.
 */
export const AppNavigationItemsContext = createContext<
  (items: readonly RouteNavigationItem[]) => readonly RouteNavigationItem[]
>((items) => items);
