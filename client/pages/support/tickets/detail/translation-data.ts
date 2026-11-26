import { useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useCallback, useEffect, useState } from 'react';

import { reasonOf } from '../../errors.js';

/** The key of a ticket's opening among its translations; a message's is its entry's id. */
export const OPENING = 'ticket';
const POLL_MS = 4000;

/** `GET /tickets/:ticketId/translations`: a piece of what the customer wrote, in the team's working language. */
export interface Translation {
  readonly sourceKey: string;
  readonly state: 'pending' | 'ready' | 'failed';
  /** The language it is translated into: the team's unless the colleague who asked chose another. */
  readonly targetLanguage?: string;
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
  return useTicketTranslationState(ticketId, revision).items;
}

/** `GET /tickets/:ticketId/translations`'s `meta`: whether translating is on, and the team's language. */
export interface TranslationMeta {
  readonly enabled: boolean;
  readonly teamLanguage: string;
}

/**
 * The ticket's translations, and asking for one (`POST …/translations/:sourceKey`): nothing is translated until a
 * colleague asks, for the first time or again.
 */
export function useTicketTranslationState(
  ticketId: string,
  revision: unknown,
): {
  readonly items: ReadonlyMap<string, Translation>;
  /** Null until the first read. */
  readonly meta: TranslationMeta | null;
  /** Translates the piece, into `language` when one is chosen, else the team's; an earlier translation shows meanwhile. */
  readonly translate: (sourceKey: string, language?: string) => Promise<void>;
} {
  const { t } = useTranslation();
  const toaster = useToaster();
  const api = useApiClient();
  const [state, setState] = useState<{
    readonly items: ReadonlyMap<string, Translation>;
    readonly meta: TranslationMeta | null;
    readonly reads: number;
  }>(() => ({ items: new Map(), meta: null, reads: 0 }));

  useEffect(() => {
    const controller = new AbortController();
    api
      .request<{ data: Translation[]; meta: TranslationMeta }>({
        path: `tickets/${encodeURIComponent(ticketId)}/translations`,
        signal: controller.signal,
      })
      .then(
        (body) => {
          if (controller.signal.aborted) return;
          setState((current) => ({
            ...current,
            items: new Map(body.data.map((item) => [item.sourceKey, item])),
            meta: body.meta,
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

  const translate = useCallback(
    async (sourceKey: string, language?: string) => {
      // On its way at once, the earlier translation kept: the poll above then reads it until it is done.
      setState((current) => {
        const items = new Map(current.items);
        items.set(sourceKey, {
          ...(items.get(sourceKey) ?? {
            sourceKey,
            language: null,
            title: null,
            text: null,
          }),
          state: 'pending',
        });
        return { ...current, items };
      });
      try {
        await api.request({
          path: `tickets/${encodeURIComponent(ticketId)}/translations/${encodeURIComponent(sourceKey)}`,
          method: 'POST',
          ...(language ? { query: { language } } : {}),
        });
      } catch (error: unknown) {
        toaster.show({
          type: 'error',
          title:
            reasonOf(error) === 'AGENT_OFF'
              ? t('tickets.replyLanguage.off')
              : t('tickets.translation.translateFailed'),
        });
      }
      setState((current) => ({ ...current, reads: current.reads + 1 }));
    },
    [api, ticketId, toaster, t],
  );

  return { items: state.items, meta: state.meta, translate };
}
