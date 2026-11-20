import { createContext, type ReactNode } from 'react';

/**
 * Application change (`.agents/rules/shell.md`): what `HeaderActions` shows before the account menu, such as the
 * Inbox button with its unread count. The application provides it above the layout
 * (`client/pages/inbox/badge.tsx`), so the layout itself needs no business services; without a provider there is
 * nothing.
 */
export const AppHeaderActionsContext = createContext<ReactNode>(null);
