import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import { useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactNode, use, useMemo, useState } from 'react';

import {
  TEAM_LANGUAGES,
  useLanguageName,
  useViewerLanguage,
} from '../../languages.js';
import { demoRefused } from '../../errors.js';
import { AgentWordsTranslationContext } from './agent-words-context.js';
import { writtenIn } from './reply-language-data.js';
import { TranslateControl, TranslationBlock } from './translation.js';
import type { Translation } from './translation-data.js';

/**
 * What the agents wrote (a draft, a handover's note, a reply they sent, a note, a summary), translated for the colleague
 * to read, into their interface language by default or another they choose; kept for everyone, so the next colleague
 * who asks reads it with no model call (`POST /tickets/:ticketId/textTranslations`). What the agents wrote stays as it
 * is. `control` is the way to ask, for beside a message's More button, while nothing is translated; `block` the
 * translation under it, with Translate again and the languages. Both null where translating is off or not theirs.
 */
export function useAgentWordsTranslation(
  text: string,
  /** A reply translated before sending: the language it was written in, which choosing shows (`show`) with no model. */
  // One of the two shows at a time: choosing another language folds the original away (`hide`).
  original?: {
    /** Null when the original's words did not tell its language: then none is marked as the original. */
    readonly language: string | null;
    readonly show: () => void;
    readonly hide: () => void;
  },
  /** `whole`: the translation shown whole rather than folded, where what holds it scrolls (a draft's card). */
  options?: { readonly whole?: boolean },
): {
  readonly control: ReactNode;
  readonly block: ReactNode;
  readonly translation: Translation | undefined;
  readonly translate: (language?: string, again?: boolean) => void;
  /** The languages it is kept translated into, for the menu to mark. */
  readonly translated: readonly string[];
} {
  const context = use(AgentWordsTranslationContext);
  const api = useApiClient();
  const viewer = useViewerLanguage();
  const toaster = useToaster();
  const { t } = useTranslation();
  const languageName = useLanguageName();
  const noneNeeded = (language: string): void => {
    toaster.show({
      type: 'info',
      title: t('tickets.translation.noneNeeded', {
        language: languageName(language),
      }),
    });
  };
  const [shown, setShown] = useState<
    (Translation & { readonly of: string }) | undefined
  >();
  const enabled = Boolean(context?.enabled && text.trim());
  const translation = enabled && shown?.of === text ? shown : undefined;
  // The language the words are in, told with no model, for the translation to say what it is from; none when it
  // cannot be told.
  const source = useMemo(
    () =>
      enabled
        ? (TEAM_LANGUAGES.find((language) => writtenIn(text, language)) ?? null)
        : null,
    [enabled, text],
  );
  // Kept for everyone, as the server keys them, and what this page translated since.
  const hash = useMemo(
    () => (enabled ? bytesToHex(sha256(utf8ToBytes(text))) : ''),
    [enabled, text],
  );
  // Not a language the words are plainly in already, whatever was kept for it before.
  const translated = [
    ...new Set([
      ...(context?.kept?.get(hash) ?? []),
      ...(translation?.state === 'ready' && translation.text
        ? [translation.targetLanguage]
        : []),
    ]),
  ].filter(
    (language) => !writtenIn(text, language) && language !== original?.language,
  );
  // Asked for the first time, nothing to show yet: said beside the More button, where it was asked for.
  const firstPending = translation?.state === 'pending' && !translation.text;
  const translate = (language?: string, again = false): void => {
    if (!context) return;
    const target = language ?? translation?.targetLanguage ?? viewer;
    // The language it was written in: its original, shown as it is.
    if (!again && original && target === original.language) {
      setShown(undefined);
      original.show();
      return;
    }
    // Plainly in that language already, told with no model: nothing to translate, said in passing.
    if (!again && writtenIn(text, target)) {
      noneNeeded(target);
      return;
    }
    // What shows stays until the translation is in, so the message does not fold and unfold meanwhile: one kept for
    // everyone comes back at once, with nothing said about it being on its way; the original folds away only then.
    const previous = shown;
    if (again || !translated.includes(target))
      setShown({
        of: text,
        sourceKey: 'text',
        state: 'pending',
        targetLanguage: target,
        language: source,
        title: null,
        text: translation?.text ?? null,
      });
    void api
      .request<{ data: { text: string; unchanged?: boolean } }>({
        path: `tickets/${encodeURIComponent(context.ticketId)}/textTranslations`,
        method: 'POST',
        json: { text, language: target, ...(again ? { again } : {}) },
      })
      .then(
        ({ data }) => {
          // The model found it in that language already: nothing shown under it, the asker told in passing.
          if (data.unchanged) {
            setShown(undefined);
            noneNeeded(target);
            return;
          }
          context.refresh?.();
          original?.hide();
          setShown({
            of: text,
            sourceKey: 'text',
            state: 'ready',
            targetLanguage: target,
            language: source,
            title: null,
            text: data.text,
          });
        },
        // A demo's refusal is told by the Demo Mode toast: what showed before asking comes back, not a failure.
        (error: unknown) =>
          setShown((current) =>
            demoRefused(error)
              ? previous
              : current
                ? { ...current, state: 'failed' }
                : current,
          ),
      );
  };
  return {
    control: enabled ? (
      <TranslateControl
        pending={firstPending}
        translated={translated}
        original={original?.language ?? undefined}
        onTranslate={translate}
      />
    ) : null,
    block:
      translation && !firstPending ? (
        <TranslationBlock
          translation={translation}
          languagesAbove
          whole={options?.whole}
          onTranslate={translate}
        />
      ) : null,
    translation,
    translate,
    translated,
  };
}
