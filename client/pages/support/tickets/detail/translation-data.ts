import { useApiClient, useToaster } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { reasonOf } from '../../errors.js';
import { useLanguageName, useViewerLanguage } from '../../languages.js';

/** The key of a ticket's opening among its translations; a message's is its entry's id. */
export const OPENING = 'ticket';
/** The key of a ticket's title, translated by itself. */
export const TITLE = 'title';
const POLL_MS = 4000;
const keyOf = (sourceKey: string, language: string) =>
  `${sourceKey}\u0000${language}`;

/** `GET /tickets/:ticketId/translations`: a piece of what the customer wrote, in the team's working language. */
export interface Translation {
  readonly sourceKey: string;
  readonly state: 'pending' | 'ready' | 'failed';
  /** The language it is translated into: the team's unless the colleague who asked chose another. */
  readonly targetLanguage: string;
  /** What asked for it: `person` when a colleague did, else what came in before translating waited to be asked. */
  readonly trigger?: string | null;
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

/** Where a viewer's chosen language is kept: in their own browser, as it changes only what they see. */
const languageKey = (userId: string | undefined) =>
  `${userId}:support:translation-language`;
function readLanguage(userId: string | undefined): string | null {
  try {
    return localStorage.getItem(languageKey(userId)) || null;
  } catch {
    return null;
  }
}
function writeLanguage(userId: string | undefined, language: string): void {
  try {
    localStorage.setItem(languageKey(userId), language);
  } catch {
    // The choice just lasts for this page.
  }
}

/**
 * The ticket's translations, and asking for one (`POST …/translations/:sourceKey`): nothing is translated until a
 * colleague asks, for the first time or again. Each piece is kept in every language anyone asked for, for everyone;
 * each viewer reads the one in their language (their interface's until they choose another, which their browser
 * remembers). Nothing is shown translated when the page opens, until the viewer asks for that piece; choosing a language
 * a piece is already in then shows it with no model call; only Translate again asks the model once more.
 */
export function useTicketTranslationState(
  ticketId: string,
  revision: unknown,
): {
  /** What this viewer reads of each piece. */
  readonly items: ReadonlyMap<string, Translation>;
  /** Every language each piece was translated into. */
  readonly translated: ReadonlyMap<string, readonly string[]>;
  /** Null until the first read. */
  readonly meta: TranslationMeta | null;
  /** The language this viewer reads translations in: the one they chose, else their interface's. */
  readonly language: string;
  /**
   * Shows the piece in `language` (else this viewer's), and chooses it for what they read from now on: as kept when it
   * already is, else translated. `again` asks the model once more even so; the earlier translation shows meanwhile.
   */
  readonly translate: (
    sourceKey: string,
    language?: string,
    again?: boolean,
  ) => Promise<void>;
} {
  const { t } = useTranslation();
  const toaster = useToaster();
  const api = useApiClient();
  const { session } = useAuthentication();
  const userId = session?.user.id;
  const [chosen, setChosen] = useState<string | null>(() =>
    readLanguage(userId),
  );
  const [state, setState] = useState<{
    /** Keyed by piece and language. */
    readonly all: ReadonlyMap<string, Translation>;
    readonly meta: TranslationMeta | null;
    readonly reads: number;
  }>(() => ({ all: new Map(), meta: null, reads: 0 }));
  // What this viewer asked to have translated, until it is done: one that needed no translation says so to them once,
  // in passing, rather than under the message for everyone from then on.
  const askedRef = useRef(new Set<string>());
  // The pieces this viewer asked to read translated since the page opened: kept translations are not shown until
  // asked, so the page opens as the customer wrote it each time.
  const [shown, setShown] = useState<ReadonlySet<string>>(() => new Set());
  const languageName = useLanguageName();
  const saidNoneNeeded = useCallback(
    (item: Translation) => {
      toaster.show({
        type: 'info',
        title: item.language
          ? t('tickets.translation.noneNeeded', {
              language: languageName(item.language),
            })
          : t('tickets.translation.noneNeededAny'),
      });
    },
    [toaster, t, languageName],
  );
  // The latest, for the read below, which is not done again for it: the language's name is made anew each render.
  const saidRef = useRef(saidNoneNeeded);
  useEffect(() => {
    saidRef.current = saidNoneNeeded;
  }, [saidNoneNeeded]);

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
          for (const item of body.data) {
            const key = keyOf(item.sourceKey, item.targetLanguage);
            if (item.state !== 'ready' || !askedRef.current.has(key)) continue;
            askedRef.current.delete(key);
            if (!item.text) saidRef.current(item);
          }
          setState((current) => ({
            ...current,
            all: new Map(
              body.data.map((item) => [
                keyOf(item.sourceKey, item.targetLanguage),
                item,
              ]),
            ),
            meta: body.meta,
          }));
        },
        // The original reads well without it.
        () => undefined,
      );
    return () => controller.abort();
  }, [api, ticketId, revision, state.reads]);

  // Their interface's language until they choose another, not the agents' working language: each colleague may read
  // in their own.
  const viewer = useViewerLanguage();
  const language = chosen ?? viewer;
  const { items, translated } = useMemo(() => {
    const items = new Map<string, Translation>();
    const translated = new Map<string, string[]>();
    for (const item of state.all.values()) {
      // Marked as translated only with a translation to read: one found to need none is not.
      if (item.state === 'ready' && item.text)
        translated.set(item.sourceKey, [
          ...(translated.get(item.sourceKey) ?? []),
          item.targetLanguage,
        ]);
      // In the viewer's language only, once they asked: another is a choice away in the menu, marked as translated.
      if (item.targetLanguage === language && shown.has(item.sourceKey))
        items.set(item.sourceKey, item);
    }
    return { items, translated };
  }, [state.all, language, shown]);

  const pending = [...state.all.values()].some(
    (item) => item.state === 'pending',
  );
  useEffect(() => {
    if (!pending) return;
    const timer = window.setTimeout(
      () => setState((current) => ({ ...current, reads: current.reads + 1 })),
      POLL_MS,
    );
    return () => window.clearTimeout(timer);
  }, [pending, state.all]);

  const translate = useCallback(
    async (sourceKey: string, choice?: string, again = false) => {
      const target = choice ?? language;
      setShown((current) =>
        current.has(sourceKey) ? current : new Set([...current, sourceKey]),
      );
      if (choice && choice !== chosen) {
        setChosen(choice);
        writeLanguage(userId, choice);
      }
      const kept = state.all.get(keyOf(sourceKey, target));
      // Already in that language, for everyone: shown as it is, with no model call; or found to need none, said so.
      if (!again && kept && kept.state !== 'failed') {
        if (kept.state === 'ready' && !kept.text) saidNoneNeeded(kept);
        return;
      }
      askedRef.current.add(keyOf(sourceKey, target));
      // On its way at once, the earlier translation kept: the poll above then reads it until it is done.
      setState((current) => {
        const all = new Map(current.all);
        const key = keyOf(sourceKey, target);
        all.set(key, {
          ...(all.get(key) ?? {
            sourceKey,
            targetLanguage: target,
            language: null,
            title: null,
            text: null,
          }),
          state: 'pending',
        });
        return { ...current, all };
      });
      try {
        await api.request({
          path: `tickets/${encodeURIComponent(ticketId)}/translations/${encodeURIComponent(sourceKey)}`,
          method: 'POST',
          ...(target !== state.meta?.teamLanguage
            ? { query: { language: target } }
            : {}),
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
    [
      api,
      ticketId,
      toaster,
      t,
      language,
      chosen,
      userId,
      state.all,
      state.meta,
      saidNoneNeeded,
    ],
  );

  return { items, translated, meta: state.meta, language, translate };
}
