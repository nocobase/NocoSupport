import { createContext } from 'react';

import type { NavigationBadges } from './components/navigation-menu.js';

/**
 * Application change (`.agents/rules/shell.md`): the counts `AppLayout` passes to its sidebar menu, by route name. The
 * application provides them above the layout (`client/routing/app-router.tsx`, the inbox's count of waiting decisions),
 * so the layout itself needs no business services; without a provider there are none.
 */
export const AppNavigationBadgesContext = createContext<NavigationBadges>({});
