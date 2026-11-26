import { createContext } from 'react';

/**
 * Whether what the agents wrote on the ticket can be translated for whoever reads the page: translating is on and they
 * handle the ticket. The ticket page provides it; elsewhere nothing is offered.
 */
export const AgentWordsTranslationContext = createContext<{
  readonly ticketId: string;
  readonly enabled: boolean;
} | null>(null);
