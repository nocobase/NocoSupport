import { createContext, use } from 'react';
import { useListData } from '#hooks/use-list-data';
import type { DraftInsights } from './agent-draft.js';
import type { Insights } from './assistant-panel.js';

type TicketInsights = DraftInsights & { data: Insights };

// The panel refreshes this snapshot on ticket revisions and while work is pending.
// Opening the composer or its draft later consumes the same settled answer.
export function usePageInsights(ticketId: string, active: boolean) {
  const { data, error, reload } = useListData<TicketInsights>(
    `tickets/${encodeURIComponent(ticketId)}/agentInsights`,
    { active },
  );
  return { ticketId, data, error, reload };
}

export const TicketInsightsContext = createContext<ReturnType<
  typeof usePageInsights
> | null>(null);

export function useTicketInsights(ticketId: string) {
  const page = use(TicketInsightsContext);
  const shared = page?.ticketId === ticketId;
  const own = usePageInsights(ticketId, !shared);
  return shared ? page : own;
}
