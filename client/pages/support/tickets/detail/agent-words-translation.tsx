import type { ReactElement } from 'react';

import { TranslationBlock } from './translation.js';
import { useAgentWordsTranslation } from './use-agent-words-translation.js';

/**
 * The same, under what has no More button to stand beside (a draft, a handover's note, the summary): offered there where
 * the words look written in another language than the viewer's, the translation in its place once asked for.
 */
export function AgentWordsTranslation({
  text,
}: {
  readonly text: string;
}): ReactElement | null {
  const { offer, translation, translate, translated } =
    useAgentWordsTranslation(text);
  if (!offer && !translation) return null;
  return (
    <TranslationBlock
      translation={translation}
      offer={offer}
      translated={translated}
      onTranslate={translate}
    />
  );
}
