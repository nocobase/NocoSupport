import { useEffect, useRef, useSyncExternalStore } from 'react';

/**
 * The ticket's latest investigation as the assistant panel last read it: which run, whether entries came after, the
 * note it wrote, and whether one may be asked for or is on its way. The timeline puts looking again on that note, and
 * the ticket's More menu offers it where there is none yet (decided 2026-11-30, when the side column's card of it went).
 */
export interface InvestigationFreshness {
  /** The latest that finished; null when none has. */
  readonly runId: string | null;
  readonly stale: boolean;
  /** The internal note it wrote on the timeline. */
  readonly noteEntryId: string | null;
  /** Whether one may be asked for: investigating is on, a model is chosen, and the ticket was not merged away. */
  readonly on: boolean;
  /** One is queued or running. */
  readonly pending: boolean;
  /** Asks for one, on the asker's word, and reads the panel again. */
  readonly investigate: () => void;
}

type Published = Omit<InvestigationFreshness, 'investigate'>;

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

const same = (a: Published, b: Published) =>
  a.runId === b.runId &&
  a.stale === b.stale &&
  a.noteEntryId === b.noteEntryId &&
  a.on === b.on &&
  a.pending === b.pending;

/**
 * For the assistant panel: shares what it read of the investigation, so a draft resting on it says when it is out of
 * date, and the timeline offers looking again, without reading the ticket's insights a second time.
 */
export function usePublishInvestigationFreshness(
  ticketId: string,
  shown: Published | null,
  investigate: () => void,
): void {
  // The panel's own function, new each render: shared through one that stays the same.
  const investigateRef = useRef(investigate);
  useEffect(() => {
    investigateRef.current = investigate;
  });
  const runId = shown?.runId ?? null;
  const stale = shown?.stale ?? false;
  const noteEntryId = shown?.noteEntryId ?? null;
  const on = shown?.on ?? false;
  const pending = shown?.pending ?? false;
  const known = shown !== null;
  useEffect(() => {
    const current = latest.get(ticketId);
    if (!known) {
      if (!current) return;
      latest.delete(ticketId);
    } else {
      const next = { runId, stale, noteEntryId, on, pending };
      if (current && same(current, next)) return;
      latest.set(ticketId, {
        ...next,
        investigate: () => investigateRef.current(),
      });
    }
    notify();
  }, [ticketId, known, runId, stale, noteEntryId, on, pending]);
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
 * Unknown (`false`) while the panel has said nothing of a finished one.
 */
export function basisOutOfDate(
  basisRunId: string,
  shown: InvestigationFreshness | undefined,
): boolean {
  if (!shown?.runId) return false;
  return shown.runId === basisRunId ? shown.stale : true;
}
