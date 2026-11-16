import { useApiClient } from '@nocobase/app-client';
import { useEffect, useRef, useState } from 'react';

import type { Entry, TagRef } from '../types.js';

/** How often to look again while a triage is still queued or running. */
const POLL_MS = 4000;

export interface TriageSuggestion {
  readonly id: string;
  readonly action: 'addTag' | 'setPriority' | 'setProblemType';
  readonly value: string;
  readonly tag: {
    readonly id: string;
    readonly name: string;
    readonly color: TagRef['color'];
  } | null;
  readonly status:
    'pending' | 'accepted' | 'edited' | 'rejected' | 'expired' | 'sent';
  readonly decidedBy: { readonly id: string; readonly name: string } | null;
  readonly decidedAt: string | null;
}

/** A finished triage on the ticket (`GET /tickets/:id/agentTriages`). */
export interface Triage {
  readonly runId: string;
  /** What started it, and on whose word: absent from an older server. */
  readonly trigger?: string | null;
  readonly authorizedBy?: { readonly id: string; readonly name: string } | null;
  readonly at: string;
  readonly priority: string | null;
  readonly reason: string;
  readonly suggestions: readonly TriageSuggestion[];
}

const listeners = new Set<(ticketId: string) => void>();

/**
 * Says that a ticket's suggestions were decided, so the Agent card and the timeline, which each offer them, read them
 * again: whichever a person used, the other shows what became of them.
 */
export function suggestionsChanged(ticketId: string): void {
  for (const listener of [...listeners]) listener(ticketId);
}

/** Calls `onChange` whenever this ticket's suggestions were decided, here or in the other place that offers them. */
export function useSuggestionsChanged(
  ticketId: string,
  onChange: () => void,
): void {
  const latestRef = useRef(onChange);
  useEffect(() => {
    latestRef.current = onChange;
  });
  useEffect(() => {
    const listener = (id: string) => {
      if (id === ticketId) latestRef.current();
    };
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, [ticketId]);
}

/**
 * What accepting suggestions writes: the ticket's ordinary update carrying them out, with their ids, so it counts as
 * accepting them (`settleSuggestionsOnUpdate`). Tags are added to those the ticket has.
 */
export function acceptedValues(
  tags: readonly { readonly id: string }[],
  chosen: readonly {
    readonly id: string;
    readonly action: string;
    readonly value: string;
  }[],
): Record<string, unknown> {
  const tagIds = chosen.flatMap((item) =>
    item.action === 'addTag' ? [item.value] : [],
  );
  const priority = chosen.find((item) => item.action === 'setPriority');
  const problemType = chosen.find((item) => item.action === 'setProblemType');
  return {
    suggestionIds: chosen.map((item) => item.id),
    ...(tagIds.length
      ? { tagIds: [...tags.map((tag) => tag.id), ...tagIds] }
      : {}),
    ...(priority ? { priority: priority.value } : {}),
    ...(problemType ? { problemType: problemType.value } : {}),
  };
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
  useSuggestionsChanged(ticketId, () =>
    setState((current) => ({ ...current, reads: current.reads + 1 })),
  );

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

const priorityName = (value: string, t: Translate) =>
  t(`services.priority.${value}`);

/** One triage as a sentence: what it proposed, each with what became of it. */
export function triageSentence(triage: Triage, t: Translate): string {
  if (!triage.suggestions.length)
    return triage.priority
      ? t('ticketAgent.triage.noneWithPriority', {
          priority: priorityName(triage.priority, t),
        })
      : t('ticketAgent.triage.none');
  // One outcome for all of them, as when a customer's message overtook the lot, is said once for the line.
  const [first, ...rest] = triage.suggestions;
  if (
    first &&
    rest.every(
      (one) =>
        one.status === first.status &&
        one.decidedBy?.id === first.decidedBy?.id,
    )
  )
    return t('ticketAgent.triage.lineAll', {
      outcome: outcomeOf(first, t),
      items: triageItems(triage.suggestions, t, false),
    });
  return t('ticketAgent.triage.line', {
    items: triageItems(triage.suggestions, t),
  });
}

/** What became of a proposal, in words. */
function outcomeOf(suggestion: TriageSuggestion, t: Translate): string {
  const { status, decidedBy } = suggestion;
  if (status === 'accepted' || status === 'edited' || status === 'rejected')
    return decidedBy
      ? t(`ticketAgent.triage.outcome.${status}`, { name: decidedBy.name })
      : t(`ticketAgent.triage.outcome.${status}NoName`);
  return t(
    `ticketAgent.triage.outcome.${status === 'expired' ? 'expired' : 'pending'}`,
  );
}

/** The order proposals are listed in: the priority, then the problem type, then tags. */
export const ORDER: Record<TriageSuggestion['action'], number> = {
  setPriority: 0,
  setProblemType: 1,
  addTag: 2,
};

/** Proposals listed, the priority first as the card shows it, each with what became of it. */
export function triageItems(
  suggestions: readonly TriageSuggestion[],
  t: Translate,
  /** Each with what became of it; false when the line says it once for all. */
  withOutcomes = true,
): string {
  const ordered = [...suggestions].sort(
    (a, b) => ORDER[a.action] - ORDER[b.action],
  );
  return ordered
    .map((suggestion) => {
      const item =
        suggestion.action === 'setPriority'
          ? t('ticketAgent.triage.priority', {
              priority: priorityName(suggestion.value, t),
            })
          : suggestion.action === 'setProblemType'
            ? t('ticketAgent.triage.problemType', {
                type: t(`problemTypes.${suggestion.value}`),
              })
            : t('ticketAgent.triage.tag', {
                name: suggestion.tag?.name ?? '—',
              });
      return withOutcomes
        ? t('ticketAgent.triage.item', {
            item,
            outcome: outcomeOf(suggestion, t),
          })
        : item;
    })
    .join(t('ticketAgent.triage.separator'));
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
