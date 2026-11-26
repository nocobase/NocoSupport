import { useApiClient } from '@nocobase/app-client';
import { type ReactElement, use, useState } from 'react';

import { useViewerLanguage } from '../../languages.js';
import { AgentWordsTranslationContext } from './agent-words-context.js';
import { writtenIn } from './reply-language-data.js';
import { TranslationBlock } from './translation.js';
import type { Translation } from './translation-data.js';

/**
 * Under what the agents wrote (a draft, a handover's note, a reply they sent, a note, a summary): its translation for the
 * colleague to read, into their interface language by default or another they choose. Offered when the words look
 * written in another language than theirs; kept for everyone, so the next colleague who asks reads it with no model call
 * (`POST /tickets/:ticketId/textTranslations`). What the agents wrote stays as it is.
 */
export function AgentWordsTranslation({
  text,
}: {
  readonly text: string;
}): ReactElement | null {
  const context = use(AgentWordsTranslationContext);
  const api = useApiClient();
  const viewer = useViewerLanguage();
  const [shown, setShown] = useState<
    (Translation & { readonly of: string }) | undefined
  >();
  if (!context?.enabled || !text.trim()) return null;
  const translation = shown?.of === text ? shown : undefined;
  const offer = writtenIn(text, viewer) ? undefined : viewer;
  if (!offer && !translation) return null;
  const translate = async (language?: string, again = false) => {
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
    try {
      const { data } = await api.request<{ data: { text: string } }>({
        path: `tickets/${encodeURIComponent(context.ticketId)}/textTranslations`,
        method: 'POST',
        json: { text, language: target, ...(again ? { again } : {}) },
      });
      setShown({
        of: text,
        sourceKey: 'text',
        state: 'ready',
        targetLanguage: target,
        language: null,
        title: null,
        text: data.text,
      });
    } catch {
      setShown((current) =>
        current ? { ...current, state: 'failed' } : current,
      );
    }
  };
  return (
    <TranslationBlock
      translation={translation}
      offer={offer}
      onTranslate={(language, again) => void translate(language, again)}
    />
  );
}
