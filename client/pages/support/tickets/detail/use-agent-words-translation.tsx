import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import { useApiClient } from '@nocobase/app-client';
import { type ReactNode, use, useMemo, useState } from 'react';

import { useViewerLanguage } from '../../languages.js';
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
export function useAgentWordsTranslation(text: string): {
  readonly control: ReactNode;
  readonly block: ReactNode;
  /** In another language than the viewer's: the language offered. */
  readonly offer: string | undefined;
  readonly translation: Translation | undefined;
  readonly translate: (language?: string, again?: boolean) => void;
  /** The languages it is kept translated into, for the menu to mark. */
  readonly translated: readonly string[];
} {
  const context = use(AgentWordsTranslationContext);
  const api = useApiClient();
  const viewer = useViewerLanguage();
  const [shown, setShown] = useState<
    (Translation & { readonly of: string }) | undefined
  >();
  const enabled = Boolean(context?.enabled && text.trim());
  const translation = enabled && shown?.of === text ? shown : undefined;
  const offer = enabled && !writtenIn(text, viewer) ? viewer : undefined;
  // Kept for everyone, as the server keys them, and what this page translated since.
  const hash = useMemo(
    () => (enabled ? bytesToHex(sha256(utf8ToBytes(text))) : ''),
    [enabled, text],
  );
  const translated = [
    ...new Set([
      ...(context?.kept?.get(hash) ?? []),
      ...(translation?.state === 'ready' && translation.text
        ? [translation.targetLanguage]
        : []),
    ]),
  ];
  // Asked for the first time, nothing to show yet: said beside the More button, where it was asked for.
  const firstPending = translation?.state === 'pending' && !translation.text;
  const translate = (language?: string, again = false): void => {
    if (!context) return;
    const target = language ?? translation?.targetLanguage ?? viewer;
    setShown({
      of: text,
      sourceKey: 'text',
      state: 'pending',
      targetLanguage: target,
      language: null,
      title: null,
      text: translation?.text ?? null,
    });
    void api
      .request<{ data: { text: string } }>({
        path: `tickets/${encodeURIComponent(context.ticketId)}/textTranslations`,
        method: 'POST',
        json: { text, language: target, ...(again ? { again } : {}) },
      })
      .then(
        ({ data }) => {
          context.refresh?.();
          setShown({
            of: text,
            sourceKey: 'text',
            state: 'ready',
            targetLanguage: target,
            language: null,
            title: null,
            text: data.text,
          });
        },
        () =>
          setShown((current) =>
            current ? { ...current, state: 'failed' } : current,
          ),
      );
  };
  return {
    control: enabled ? (
      <TranslateControl
        pending={firstPending}
        translated={translated}
        onTranslate={translate}
      />
    ) : null,
    block:
      translation && !firstPending ? (
        <TranslationBlock
          translation={translation}
          languagesAbove
          onTranslate={translate}
        />
      ) : null,
    offer,
    translation,
    translate,
    translated,
  };
}
