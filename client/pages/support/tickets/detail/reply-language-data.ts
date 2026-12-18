import { useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { franc } from 'franc-min';
import { useEffect, useState } from 'react';

import { demoRefused, reasonOf } from '../../errors.js';
import { TEAM_LANGUAGES, useViewerLanguage } from '../../languages.js';
import { useTranslationReads } from './translation-reads.js';

/** `GET /tickets/:ticketId/translations`'s `meta`: whether translating is on, and the two languages. */
interface LanguageMeta {
  readonly enabled: boolean;
  readonly teamLanguage: string;
  readonly customerLanguage: string | null;
  readonly customerLanguageSource: 'detected' | 'requested' | null;
}

/** What a tag is read as: its primary subtag, and for Chinese its script, Traditional and Simplified being apart. */
function writtenAs(tag: string): string {
  const parts = tag.toLowerCase().split('-');
  if (parts[0] !== 'zh') return parts[0] ?? '';
  return parts.some((part) => ['hant', 'tw', 'hk', 'mo'].includes(part))
    ? 'zh-hant'
    : 'zh-hans';
}

/** Whether a reply in one needs no translation for a reader of the other, as the server judges it. */
export const sameLanguage = (a: string, b: string): boolean =>
  writtenAs(a) === writtenAs(b);

/**
 * The language some words are plainly in, by their script, as the server reads a group reply's
 * (`scriptLanguage` in server/support/im-auto-replies.ts): Japanese by its kana, Korean, Russian, or Chinese (Traditional
 * by the forms only it has); null for a Latin or other script, which could be any of several.
 */
export function scriptLanguage(words: string): string | null {
  if (/[\u3040-\u30ff]/u.test(words)) return 'ja-JP';
  if (/[\uac00-\ud7af]/u.test(words)) return 'ko-KR';
  if (/[\u0400-\u04ff]/u.test(words)) return 'ru-RU';
  if (/\p{Script=Han}/u.test(words))
    return /[們這個說請問會對時沒還應該寫謝麼]/u.test(words)
      ? 'zh-TW'
      : 'zh-CN';
  return null;
}

/**
 * The team languages written in the Latin script, as the language detector names them (ISO 639-3): a script alone
 * cannot tell these apart, so their words are weighed by `franc-min`, in the browser, with no model to wait for.
 */
const LATIN_LANGUAGES: Readonly<Record<string, string>> = {
  eng: 'en',
  spa: 'es',
  por: 'pt',
  fra: 'fr',
  deu: 'de',
  vie: 'vi',
  ind: 'id',
};

/** Below this many characters a Latin text is too short to tell its language, and the reply is asked about. */
const LATIN_MIN_LENGTH = 20;

/**
 * Whether a reply is plainly written in a reader's language already, so it needs no translating: by its script for
 * Japanese, Korean, Russian and Chinese; for a Latin-script language, by its words, once it is long enough to tell.
 */
export function writtenIn(words: string, language: string): boolean {
  const script = scriptLanguage(words);
  if (script !== null) return sameLanguage(script, language);
  const found = franc(words, {
    only: Object.keys(LATIN_LANGUAGES),
    minLength: LATIN_MIN_LENGTH,
  });
  const tag = LATIN_LANGUAGES[found];
  return tag !== undefined && sameLanguage(tag, language);
}

/**
 * The language a reply is plainly written in, as `writtenIn` tells it (script, then words for a Latin-script one long
 * enough to tell), or null when it cannot be told.
 */
export function writtenLanguage(words: string): string | null {
  const script = scriptLanguage(words);
  if (script !== null) return script;
  const found = franc(words, {
    only: Object.keys(LATIN_LANGUAGES),
    minLength: LATIN_MIN_LENGTH,
  });
  return LATIN_LANGUAGES[found] ?? null;
}

/** The choice that gives this reply's language back to what the customer's messages say. */
export const FOUND = 'found';

/** The reply box's languages: the team's, the customer's, and what changing and translating into it do. */
export interface ReplyLanguageState {
  readonly enabled: boolean;
  readonly team: string;
  /** The language this reply goes in: the customer's, or one a colleague chose for it. */
  readonly customer: string | null;
  /** The customer's language as their messages or request say, whatever a colleague chose for this reply. */
  readonly detected: string | null;
  /** `person` once a colleague chose this reply's language. */
  readonly source: LanguageMeta['customerLanguageSource'] | 'person';
  /** The customer reads another language than the team writes in: a reply is to be translated before it goes. */
  readonly differs: boolean;
  /** The languages offered, the customer's among them however it is written. */
  readonly languages: readonly string[];
  /** The customer's language as one of `languages`, or empty while it is not known. */
  readonly shown: string;
  readonly saving: boolean;
  readonly translating: boolean;
  /** This reply's language, not kept for the next: `FOUND` gives it back to the customer's. */
  readonly choose: (value: string) => Promise<void>;
  /** Back to the customer's language, for the next reply. */
  readonly reset: () => void;
  /**
   * The text in `language`, the customer's by default, or null when it could not be had (the person was told why).
   */
  readonly translate: (
    text: string,
    language?: string,
  ) => Promise<string | null>;
}

/**
 * The ticket's reply languages, read when the reply box opens. A language a colleague chooses is this reply's alone: the
 * next starts from the customer's again.
 */
export function useReplyLanguage(ticketId: string): ReplyLanguageState {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  // The page's first read of the ticket's translations, shared with the title's and the timeline's whichever opens
  // first (`translation-reads`).
  const reads = useTranslationReads(api, ticketId);
  const [meta, setMeta] = useState<{
    readonly ticketId: string;
    readonly meta: LanguageMeta;
  } | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    reads.read<{ meta: LanguageMeta }>({ first: true }, controller.signal).then(
      (body) => {
        if (!controller.signal.aborted) setMeta({ ticketId, meta: body.meta });
      },
      // Replied in the team's language until it is read.
      () => undefined,
    );
    return () => controller.abort();
  }, [reads, ticketId]);
  const [chosen, setChosen] = useState<string | null>(null);
  const [translating, setTranslating] = useState(false);
  const info = meta?.ticketId === ticketId ? meta.meta : undefined;
  // Who writes the reply writes in the language they read the application in, not the agents' working language.
  const team = useViewerLanguage();
  const customer = chosen ?? info?.customerLanguage ?? null;
  const languages: string[] = [...TEAM_LANGUAGES];
  if (customer && !languages.some((tag) => sameLanguage(tag, customer)))
    languages.push(customer);
  const shown = customer
    ? (languages.find((tag) => sameLanguage(tag, customer)) ?? customer)
    : '';
  return {
    enabled: Boolean(info?.enabled),
    team,
    customer,
    detected: info?.customerLanguage ?? null,
    source: chosen ? 'person' : (info?.customerLanguageSource ?? null),
    differs: Boolean(
      info?.enabled && customer && team && !sameLanguage(customer, team),
    ),
    languages,
    shown,
    saving: false,
    translating,
    choose(value) {
      setChosen(value === FOUND ? null : value);
      return Promise.resolve();
    },
    reset() {
      setChosen(null);
    },
    async translate(text, language = customer ?? undefined) {
      if (!language || !text.trim()) return null;
      setTranslating(true);
      try {
        const { data } = await api.request<{
          data: { runId: string; text: string };
        }>({
          path: `tickets/${encodeURIComponent(ticketId)}/replyTranslation`,
          method: 'POST',
          json: { text: text.trim(), language },
        });
        return data.text;
      } catch (error: unknown) {
        // A demo's refusal is told by the Demo Mode toast.
        if (!demoRefused(error))
          toaster.show({
            type: 'error',
            title:
              reasonOf(error) === 'AGENT_OFF' ||
              reasonOf(error) === 'AGENT_MODEL_REQUIRED'
                ? t('tickets.replyLanguage.off')
                : t('tickets.replyLanguage.failed'),
          });
        return null;
      } finally {
        setTranslating(false);
      }
    },
  };
}
