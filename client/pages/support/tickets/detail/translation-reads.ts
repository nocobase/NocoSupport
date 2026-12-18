import type { useApiClient } from '@nocobase/app-client';
import { createContext, use, useMemo } from 'react';

type ApiClient = ReturnType<typeof useApiClient>;

interface Read {
  /** What it was read again for (the timeline's entries), when anything. */
  readonly revision: unknown;
  /** The ticket's title when it was started (`retitle`): a read from before a rename is never joined after it. */
  readonly generation: number;
  readonly answer: Promise<unknown>;
  readonly controller: AbortController;
  readers: number;
  done: boolean;
  failed: boolean;
}

/**
 * The reads of one ticket's `GET /tickets/:ticketId/translations` on its page, shared by the parts that show them (the
 * title, the timeline, the reply box), whichever arrives first:
 *
 * - A part's first read takes the newest read there is, under way or answered, rather than sending another.
 * - A read again for a change (the timeline moved, a translation is pending or was asked for) joins one under way for
 *   the same change, else is a request of its own, and the newest from then on.
 * - Whatever answers, a newer read started meanwhile answers instead: an older answer arriving late does not stand over
 *   what a write since brought.
 * - Only while the title stays as it was (`retitle`): a rename, saved here or by a colleague, takes the title's
 *   translations away, so no read from before it is joined after it.
 */
export interface TranslationReads {
  readonly ticketId: string;
  /** The ticket's title as the page shows it; a change from the last one leaves every read before it behind. */
  retitle(title: string): void;
  read<T>(
    options: { readonly first: boolean; readonly revision?: unknown },
    signal: AbortSignal,
  ): Promise<T>;
}

export function createTranslationReads(
  api: ApiClient,
  ticketId: string,
): TranslationReads {
  const path = `tickets/${encodeURIComponent(ticketId)}/translations`;
  let latest: Read | null = null;
  let title: string | null = null;
  let generation = 0;

  const start = (revision: unknown): Read => {
    const controller = new AbortController();
    const answer = api.request<unknown>({ path, signal: controller.signal });
    const started: Read = {
      revision,
      generation,
      answer,
      controller,
      readers: 0,
      done: false,
      failed: false,
    };
    answer.then(
      () => {
        started.done = true;
      },
      () => {
        started.done = true;
        started.failed = true;
        if (latest === started) latest = null;
      },
    );
    latest = started;
    return started;
  };

  // The newest answer once `read` answers: a read started after it answers in its place, unless that one fails.
  const newest = async (read: Read, body: unknown): Promise<unknown> => {
    const next = latest;
    if (!next || next === read || next.failed) return body;
    try {
      return await newest(next, await next.answer);
    } catch {
      return body;
    }
  };

  return {
    ticketId,
    retitle(next) {
      if (title !== null && title !== next) generation += 1;
      title = next;
    },
    async read<T>(
      { first, revision }: { first: boolean; revision?: unknown },
      signal: AbortSignal,
    ): Promise<T> {
      const current = latest;
      const joined =
        current &&
        !current.failed &&
        current.generation === generation &&
        (first || (!current.done && current.revision === revision))
          ? current
          : start(revision);
      joined.readers += 1;
      signal.addEventListener(
        'abort',
        () => {
          joined.readers -= 1;
          if (joined.readers > 0 || joined.done) return;
          // Nobody waits for it any more: cancelled, and not to be joined.
          joined.failed = true;
          if (latest === joined) latest = null;
          joined.controller.abort();
        },
        { once: true },
      );
      const body = await joined.answer;
      return (await newest(joined, body)) as T;
    },
  };
}

/** The ticket page's reads of its translations, for the parts under it; elsewhere each part reads its own. */
export const TranslationReadsContext = createContext<TranslationReads | null>(
  null,
);

/** `reads` when given, else the page's for this ticket, else this part's own. */
export function useTranslationReads(
  api: ApiClient,
  ticketId: string,
  reads?: TranslationReads,
): TranslationReads {
  const page = use(TranslationReadsContext);
  const own = useMemo(
    () => createTranslationReads(api, ticketId),
    [api, ticketId],
  );
  if (reads?.ticketId === ticketId) return reads;
  if (page?.ticketId === ticketId) return page;
  return own;
}
