import { useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState } from 'react';

import { useListData } from '#hooks/use-list-data';

import { reasonOf } from '../../errors.js';
import { TEAM_LANGUAGES } from '../../languages.js';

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

/** The choice that gives this reply's language back to what the customer's messages say. */
export const FOUND = 'found';

/** The reply box's languages: the team's, the customer's, and what changing and translating into it do. */
export interface ReplyLanguageState {
  readonly enabled: boolean;
  readonly team: string;
  /** The language this reply goes in: the customer's, or one a colleague chose for it. */
  readonly customer: string | null;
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
  /** The text in the customer's language, or null when it could not be had (the person was told why). */
  readonly translate: (text: string) => Promise<string | null>;
}

/**
 * The ticket's reply languages, read when the reply box opens. A language a colleague chooses is this reply's alone: the
 * next starts from the customer's again.
 */
export function useReplyLanguage(ticketId: string): ReplyLanguageState {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const meta = useListData<{ meta: LanguageMeta }>(
    `tickets/${encodeURIComponent(ticketId)}/translations`,
  );
  const [chosen, setChosen] = useState<string | null>(null);
  const [translating, setTranslating] = useState(false);
  const info = meta.data?.meta;
  const team = info?.teamLanguage ?? '';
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
    async translate(text) {
      if (!customer || !text.trim()) return null;
      setTranslating(true);
      try {
        const { data } = await api.request<{
          data: { runId: string; text: string };
        }>({
          path: `tickets/${encodeURIComponent(ticketId)}/replyTranslation`,
          method: 'POST',
          json: { text: text.trim(), language: customer },
        });
        return data.text;
      } catch (error: unknown) {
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
