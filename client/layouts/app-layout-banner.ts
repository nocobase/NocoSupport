import { createContext, type ReactNode } from 'react';

/**
 * Application change (`.agents/rules/shell.md`): a notice `AppLayout` shows above every page, such as the demo-data
 * banner. The application provides it above the layout (`client/routing/app-router.tsx`), so the layout itself needs
 * no business services; without a provider there is none.
 */
export const AppLayoutBannerContext = createContext<ReactNode>(null);
