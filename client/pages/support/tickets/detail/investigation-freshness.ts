import { useEffect, useSyncExternalStore } from 'react';

/** The ticket's latest investigation as the assistant panel last read it: which run, and whether entries came after. */
export interface InvestigationFreshness {
  readonly runId: string;
  readonly stale: boolean;
}

const latest = new Map<string, InvestigationFreshness>();
const listeners = new Set<() => void>();
const notify = () => {
  for (const listener of [...listeners]) listener();
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/**
 * For the assistant panel: shares what it read of the investigation, so a draft resting on it says when it is out of
 * date without reading the ticket's insights a second time.
 */
export function usePublishInvestigationFreshness(
  ticketId: string,
  runId: string | null,
  stale: boolean,
): void {
  useEffect(() => {
    const current = latest.get(ticketId);
    if (!runId) {
      if (!current) return;
      latest.delete(ticketId);
    } else if (current?.runId === runId && current.stale === stale) return;
    else latest.set(ticketId, { runId, stale });
    notify();
  }, [ticketId, runId, stale]);
  useEffect(
    () => () => {
      latest.delete(ticketId);
      notify();
    },
    [ticketId],
  );
}

/** What the panel last read of the ticket's investigation; `undefined` while it has read none. */
export function useInvestigationFreshness(
  ticketId: string,
): InvestigationFreshness | undefined {
  return useSyncExternalStore(subscribe, () => latest.get(ticketId));
}

/**
 * Whether the investigation a draft rests on is out of date now: entries came after it, or a newer one replaced it.
 * Unknown (`false`) while the panel has said nothing.
 */
export function basisOutOfDate(
  basisRunId: string,
  shown: InvestigationFreshness | undefined,
): boolean {
  if (!shown) return false;
  return shown.runId === basisRunId ? shown.stale : true;
}
