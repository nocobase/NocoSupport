import { useApiClient } from '@nocobase/app-client';
import { useEffect, useState } from 'react';

import type { Entry } from '../types.js';

/** How often to look again while a triage is still queued or running. */
const POLL_MS = 4000;

export interface TriageSuggestion {
  readonly id: string;
  readonly action: 'addTag' | 'setPriority';
  readonly value: string;
  readonly tag: { readonly id: string; readonly name: string } | null;
  readonly status:
    'pending' | 'accepted' | 'edited' | 'rejected' | 'expired' | 'sent';
  readonly decidedBy: { readonly id: string; readonly name: string } | null;
  readonly decidedAt: string | null;
}

/** A finished triage on the ticket (`GET /tickets/:id/agentTriages`). */
export interface Triage {
  readonly runId: string;
  readonly at: string;
  readonly priority: string | null;
  readonly reason: string;
  readonly suggestions: readonly TriageSuggestion[];
}

/**
 * The ticket's triages, for its timeline. Read again whenever `revision` moves (the timeline was read again), and every
 * few seconds while one is still on its way, since nothing else says when it is done.
 */
export function useTriages(
  ticketId: string,
  revision: unknown,
): readonly Triage[] {
  const api = useApiClient();
  const [state, setState] = useState<{
    readonly triages: readonly Triage[];
    readonly pending: boolean;
    readonly reads: number;
  }>({ triages: [], pending: false, reads: 0 });

  useEffect(() => {
    const controller = new AbortController();
    api
      .request<{ data: Triage[]; meta: { pending: boolean } }>({
        path: `tickets/${encodeURIComponent(ticketId)}/agentTriages`,
        signal: controller.signal,
      })
      .then(
        (body) => {
          if (controller.signal.aborted) return;
          setState((current) => ({
            ...current,
            triages: body.data,
            pending: body.meta.pending,
          }));
        },
        // The timeline reads well without it: what triage proposed is also on the Agent card.
        () => undefined,
      );
    return () => controller.abort();
  }, [api, ticketId, revision, state.reads]);

  useEffect(() => {
    if (!state.pending) return;
    const timer = window.setTimeout(
      () => setState((current) => ({ ...current, reads: current.reads + 1 })),
      POLL_MS,
    );
    return () => window.clearTimeout(timer);
  }, [state.pending, state.triages]);

  return state.triages;
}

type Translate = (key: string, options?: Record<string, unknown>) => string;

/** One triage as a sentence: what it proposed, each with what became of it. */
export function triageSentence(triage: Triage, t: Translate): string {
  const priorityName = (value: string) => t(`services.priority.${value}`);
  if (!triage.suggestions.length)
    return triage.priority
      ? t('ticketAgent.triage.noneWithPriority', {
          priority: priorityName(triage.priority),
        })
      : t('ticketAgent.triage.none');
  const outcome = (suggestion: TriageSuggestion) => {
    const { status, decidedBy } = suggestion;
    if (status === 'accepted' || status === 'edited' || status === 'rejected')
      return decidedBy
        ? t(`ticketAgent.triage.outcome.${status}`, { name: decidedBy.name })
        : t(`ticketAgent.triage.outcome.${status}NoName`);
    return t(
      `ticketAgent.triage.outcome.${status === 'expired' ? 'expired' : 'pending'}`,
    );
  };
  // The priority first, as the card shows it.
  const ordered = [...triage.suggestions].sort(
    (a, b) =>
      Number(a.action !== 'setPriority') - Number(b.action !== 'setPriority'),
  );
  return t('ticketAgent.triage.line', {
    items: ordered
      .map((suggestion) =>
        t('ticketAgent.triage.item', {
          item:
            suggestion.action === 'setPriority'
              ? t('ticketAgent.triage.priority', {
                  priority: priorityName(suggestion.value),
                })
              : t('ticketAgent.triage.tag', {
                  name: suggestion.tag?.name ?? '—',
                }),
          outcome: outcome(suggestion),
        }),
      )
      .join(t('ticketAgent.triage.separator')),
  });
}

/**
 * The entries with each triage placed by its time, after the entries of that moment: a triage reads what was there. One
 * from before `from` waits for the earlier page that holds its moment.
 */
export function withTriages(
  entries: readonly Entry[],
  triages: readonly Triage[],
  from?: string,
): (Entry | Triage)[] {
  const items: (Entry | Triage)[] = [];
  const waiting = triages.filter((triage) => !from || triage.at >= from);
  let next = 0;
  for (const entry of entries) {
    for (
      let triage = waiting[next];
      triage && triage.at < entry.at;
      triage = waiting[++next]
    )
      items.push(triage);
    items.push(entry);
  }
  items.push(...waiting.slice(next));
  return items;
}
