import { useApiClient } from '@nocobase/app-client';
import { useEffect, useState } from 'react';

/** The key of a ticket's opening among its translations; a message's is its entry's id. */
export const OPENING = 'ticket';
const POLL_MS = 4000;

/** `GET /tickets/:ticketId/translations`: a piece of what the customer wrote, in the team's working language. */
export interface Translation {
  readonly sourceKey: string;
  readonly state: 'pending' | 'ready' | 'failed';
  /** The language the customer wrote their own words in; null for none. */
  readonly language: string | null;
  readonly title: string | null;
  /** Null when it needed no translation. */
  readonly text: string | null;
}

/**
 * The ticket's translations by what they translate. Read again whenever `revision` moves (the timeline was read again,
 * which a finished translation causes), and every few seconds while one is on its way.
 */
export function useTicketTranslations(
  ticketId: string,
  revision: unknown,
): ReadonlyMap<string, Translation> {
  const api = useApiClient();
  const [state, setState] = useState<{
    readonly items: ReadonlyMap<string, Translation>;
    readonly reads: number;
  }>(() => ({ items: new Map(), reads: 0 }));

  useEffect(() => {
    const controller = new AbortController();
    api
      .request<{ data: Translation[] }>({
        path: `tickets/${encodeURIComponent(ticketId)}/translations`,
        signal: controller.signal,
      })
      .then(
        (body) => {
          if (controller.signal.aborted) return;
          setState((current) => ({
            ...current,
            items: new Map(body.data.map((item) => [item.sourceKey, item])),
          }));
        },
        // The original reads well without it.
        () => undefined,
      );
    return () => controller.abort();
  }, [api, ticketId, revision, state.reads]);

  const pending = [...state.items.values()].some(
    (item) => item.state === 'pending',
  );
  useEffect(() => {
    if (!pending) return;
    const timer = window.setTimeout(
      () => setState((current) => ({ ...current, reads: current.reads + 1 })),
      POLL_MS,
    );
    return () => window.clearTimeout(timer);
  }, [pending, state.items]);

  return state.items;
}
