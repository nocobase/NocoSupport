import { createContext } from 'react';

/**
 * Whether what the agents wrote on the ticket can be translated for whoever reads the page: translating is on and they
 * handle the ticket. The ticket page provides it; elsewhere nothing is offered.
 */
export const AgentWordsTranslationContext = createContext<{
  readonly ticketId: string;
  readonly enabled: boolean;
  /** The languages each of their words is kept translated into, by the words' SHA-256 (hex), for the menu to mark. */
  readonly kept?: ReadonlyMap<string, readonly string[]>;
  /** Reads those again, after a translation is kept. */
  readonly refresh?: () => void;
} | null>(null);
