import { useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { demoRefused, reasonOf } from '../../errors.js';
import { useLanguageName, useViewerLanguage } from '../../languages.js';
import {
  type TranslationReads,
  useTranslationReads,
} from './translation-reads.js';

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

/** `GET /tickets/:ticketId/translations`'s `meta`: whether translating is on, and the team's language. */
export interface TranslationMeta {
  readonly enabled: boolean;
  readonly teamLanguage: string;
}

/**
 * The ticket's translations, and asking for one (`POST …/translations/:sourceKey`): nothing is translated until a
 * colleague asks, for the first time or again. Each piece is kept in every language anyone asked for, for everyone;
 * each viewer reads each piece in the language they chose for it on this page, nothing shown translated when it opens.
 * Choosing a language a piece is already in shows it with no model call; only Translate again asks the model once more.
 */
export function useTicketTranslationState(
  ticketId: string,
  revision: unknown,
  /** The page's reads, for the page itself, which provides them to its parts (`TranslationReadsContext`). */
  pageReads?: TranslationReads,
  /**
   * The ticket's title as shown: renamed (saved here or by a colleague), the old title's translation is dropped and the
   * translations read again, none read before the rename taken for after it.
   */
  title?: string,
): {
  /** What this viewer reads of each piece. */
  readonly items: ReadonlyMap<string, Translation>;
  /** Every language each piece was translated into. */
  readonly translated: ReadonlyMap<string, readonly string[]>;
  /** Null until the first read. */
  readonly meta: TranslationMeta | null;
  /** This viewer's interface language, offered first. */
  readonly language: string;
  /**
   * Shows the piece in `language` (else the one it shows in, else the viewer's): as kept when it already is, else
   * translated. `again` asks the model once more even so; the earlier translation shows meanwhile. Each piece keeps its
   * own language: another piece's choice changes nothing here.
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
  const [state, setState] = useState<{
    /** Keyed by piece and language. */
    readonly all: ReadonlyMap<string, Translation>;
    readonly meta: TranslationMeta | null;
    readonly reads: number;
    /** Renames seen: each reads the translations again. */
    readonly renames: number;
  }>(() => ({ all: new Map(), meta: null, reads: 0, renames: 0 }));
  // What this viewer asked to have translated, until it is done: one that needed no translation says so to them once,
  // in passing, rather than under the message for everyone from then on.
  const askedRef = useRef(new Set<string>());
  // The pieces this viewer asked to read translated since the page opened, each in the language they chose for it:
  // kept translations are not shown until asked, so the page opens as the customer wrote it each time.
  const [shown, setShown] = useState<ReadonlyMap<string, string>>(
    () => new Map(),
  );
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

  // Shared with the page's other parts (the title, the timeline, the reply box): its first read and its reads again for
  // the same move of the timeline are one request between them (`translation-reads`).
  const reads = useTranslationReads(api, ticketId, pageReads);
  // A rename (saved here or by a colleague): what was translated of the old title is neither shown under the new one
  // nor offered as kept, and the translations are read again, none read before the rename taken for after it.
  const titleRef = useRef(title);
  useEffect(() => {
    if (title === undefined) return;
    reads.retitle(title);
    const before = titleRef.current;
    titleRef.current = title;
    if (before === undefined || before === title) return;
    setState((current) => ({
      ...current,
      all: new Map(
        [...current.all]
          .filter(([, item]) => item.sourceKey !== TITLE)
          .map(([key, item]) => [
            key,
            item.sourceKey === OPENING ? { ...item, title: null } : item,
          ]),
      ),
      renames: current.renames + 1,
    }));
    setShown((current) => {
      if (!current.has(TITLE)) return current;
      const next = new Map(current);
      next.delete(TITLE);
      return next;
    });
  }, [reads, title]);
  // The ticket last read, and the count of reads asked for then: a poll or a translation asked for reads anew. A rename
  // reads again for the same timeline, which the page's other parts join.
  const readRef = useRef<{ ticketId: string; reads: number } | null>(null);
  useEffect(() => {
    // Read with the timeline, not before it: the read it moves would only be sent again once it arrives.
    if (revision === undefined) return;
    const controller = new AbortController();
    const last = readRef.current;
    const first = last?.ticketId !== ticketId;
    const asked = last !== null && !first && last.reads !== state.reads;
    readRef.current = { ticketId, reads: state.reads };
    reads
      .read<{ data: Translation[]; meta: TranslationMeta }>(
        // A read asked for after a poll or a translation joins none started before it.
        { first, revision: asked ? {} : revision },
        controller.signal,
      )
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
  }, [reads, ticketId, revision, state.reads, state.renames]);

  // Their interface's language, not the agents' working language: each colleague may read in their own.
  const language = useViewerLanguage();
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
      // In the language the viewer chose for it, once they asked: another is a choice away in the menu.
      if (shown.get(item.sourceKey) === item.targetLanguage)
        items.set(item.sourceKey, item);
    }
    return { items, translated };
  }, [state.all, shown]);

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
      const target = choice ?? shown.get(sourceKey) ?? language;
      setShown((current) =>
        current.get(sourceKey) === target
          ? current
          : new Map([...current, [sourceKey, target]]),
      );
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
        // A demo's refusal is told by the Demo Mode toast; reading again below puts back what showed before.
        if (!demoRefused(error))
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
      shown,
      state.all,
      state.meta,
      saidNoneNeeded,
    ],
  );

  return { items, translated, meta: state.meta, language, translate };
}
