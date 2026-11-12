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
  readonly customerLanguageSource: 'detected' | 'requested' | 'person' | null;
}

export const sameLanguage = (a: string, b: string): boolean =>
  a.split('-')[0].toLowerCase() === b.split('-')[0].toLowerCase();

/** The choice that gives the language back to what the customer's messages say. */
export const FOUND = 'found';

/** The reply box's languages: the team's, the customer's, and what changing and translating into it do. */
export interface ReplyLanguageState {
  readonly enabled: boolean;
  readonly team: string;
  readonly customer: string | null;
  readonly source: LanguageMeta['customerLanguageSource'];
  /** The customer reads another language than the team writes in: a reply is to be translated before it goes. */
  readonly differs: boolean;
  /** The languages offered, the customer's among them however it is written. */
  readonly languages: readonly string[];
  /** The customer's language as one of `languages`, or empty while it is not known. */
  readonly shown: string;
  readonly saving: boolean;
  readonly translating: boolean;
  readonly choose: (value: string) => Promise<void>;
  /** The text in the customer's language, or null when it could not be had (the person was told why). */
  readonly translate: (text: string) => Promise<string | null>;
}

/** The ticket's reply languages, read when the reply box opens and again after a person changes the customer's. */
export function useReplyLanguage(ticketId: string): ReplyLanguageState {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const meta = useListData<{ meta: LanguageMeta }>(
    `tickets/${encodeURIComponent(ticketId)}/translations`,
  );
  const [saving, setSaving] = useState(false);
  const [translating, setTranslating] = useState(false);
  const info = meta.data?.meta;
  const team = info?.teamLanguage ?? '';
  const customer = info?.customerLanguage ?? null;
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
    source: info?.customerLanguageSource ?? null,
    differs: Boolean(
      info?.enabled && customer && team && !sameLanguage(customer, team),
    ),
    languages,
    shown,
    saving,
    translating,
    async choose(value) {
      setSaving(true);
      try {
        await api.request({
          path: `tickets/${encodeURIComponent(ticketId)}/customerLanguage`,
          method: 'PUT',
          json: { language: value === FOUND ? null : value },
        });
        meta.reload();
      } catch {
        toaster.show({
          type: 'error',
          title: t('tickets.replyLanguage.saveFailed'),
        });
      } finally {
        setSaving(false);
      }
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
