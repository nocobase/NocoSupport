import { createContext } from 'react';

/**
 * Application addition (`.agents/rules/components.md`): classes every `PageContainer` under it takes before its own,
 * which is how the shell keeps all of System settings to one column without each page asking for it. A page's own
 * `className` still wins, and outside a provider nothing is added.
 */
export const PageContainerClassContext = createContext<string | undefined>(
  undefined,
);
