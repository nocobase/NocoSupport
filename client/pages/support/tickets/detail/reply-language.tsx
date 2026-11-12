import { useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { SparklesIcon } from 'lucide-react';
import { type ReactElement, useState } from 'react';

import { LongText } from '#components/long-text';
import { Button } from '#components/ui/button';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#components/ui/select';
import { Spinner } from '#components/ui/spinner';
import { useListData } from '#hooks/use-list-data';

import { reasonOf } from '../../errors.js';
import { TEAM_LANGUAGES, useLanguageName } from '../../languages.js';

/** `GET /tickets/:ticketId/translations`'s `meta`: whether translating is on, and the two languages. */
interface LanguageMeta {
  readonly enabled: boolean;
  readonly teamLanguage: string;
  readonly customerLanguage: string | null;
  readonly customerLanguageSource: 'detected' | 'requested' | 'person' | null;
}

const sameLanguage = (a: string, b: string): boolean =>
  a.split('-')[0].toLowerCase() === b.split('-')[0].toLowerCase();

/** The choice that gives the language back to what the customer's messages say. */
const FOUND = 'found';

/**
 * Under a reply's heading, while translating is on: which language the customer is answered in, which a colleague may
 * change, and, when it is not the team's, a button that puts the reply into it for the colleague to check before they
 * send it. What they wrote goes to `onTranslated` with the translation, to be kept beside what is sent.
 */
export function ReplyLanguage({
  ticketId,
  text,
  translated,
  original,
  disabled,
  onTranslated,
  onRestore,
}: {
  readonly ticketId: string;
  readonly text: string;
  /** The language the box now holds a translation into, until it is put back. */
  readonly translated: string | null;
  /** What was written before it was translated, shown beside the translation to check it against. */
  readonly original: string | null;
  readonly disabled?: boolean;
  readonly onTranslated: (
    translation: string,
    original: { readonly content: string; readonly language: string },
    language: string,
  ) => void;
  readonly onRestore: () => void;
}): ReactElement | null {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const languageName = useLanguageName();
  const meta = useListData<{ meta: LanguageMeta }>(
    `tickets/${encodeURIComponent(ticketId)}/translations`,
  );
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const info = meta.data?.meta;
  if (!info?.enabled) return null;
  const team = info.teamLanguage;
  const customer = info.customerLanguage;
  const differs = Boolean(customer && !sameLanguage(customer, team));
  const languages: string[] = [...TEAM_LANGUAGES];
  if (customer && !languages.some((tag) => sameLanguage(tag, customer)))
    languages.push(customer);
  // The value the list shows: one of its own tags for the customer's language, which may be written another way.
  const shown = customer
    ? (languages.find((tag) => sameLanguage(tag, customer)) ?? customer)
    : '';

  async function choose(value: string): Promise<void> {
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
  }

  async function translate(): Promise<void> {
    if (!customer || !text.trim()) return;
    setBusy(true);
    try {
      const { data } = await api.request<{
        data: { runId: string; text: string };
      }>({
        path: `tickets/${encodeURIComponent(ticketId)}/replyTranslation`,
        method: 'POST',
        json: { text: text.trim(), language: customer },
      });
      onTranslated(
        data.text,
        { content: text.trim(), language: team },
        customer,
      );
    } catch (error: unknown) {
      toaster.show({
        type: 'error',
        title:
          reasonOf(error) === 'AGENT_OFF' ||
          reasonOf(error) === 'AGENT_MODEL_REQUIRED'
            ? t('tickets.replyLanguage.off')
            : t('tickets.replyLanguage.failed'),
      });
    } finally {
      setBusy(false);
    }
  }

  const sourceHint =
    info.customerLanguageSource === 'person'
      ? t('tickets.replyLanguage.sources.person')
      : info.customerLanguageSource === 'requested'
        ? t('tickets.replyLanguage.sources.requested')
        : info.customerLanguageSource === 'detected'
          ? t('tickets.replyLanguage.sources.detected')
          : null;

  return (
    <div className='flex flex-col gap-1.5'>
      <div className='flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm'>
        <span className='text-muted-foreground'>
          {t('tickets.replyLanguage.label')}
        </span>
        <Select
          value={shown}
          disabled={disabled || saving}
          items={{
            ...Object.fromEntries(
              languages.map((tag) => [tag, languageName(tag)]),
            ),
            [FOUND]: t('tickets.replyLanguage.found'),
          }}
          onValueChange={(value) => {
            if (value) void choose(value);
          }}
        >
          <SelectTrigger
            size='sm'
            aria-label={t('tickets.replyLanguage.label')}
            className='h-7 w-auto min-w-28'
          >
            <SelectValue placeholder={t('tickets.replyLanguage.unknown')} />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {languages.map((tag) => (
                <SelectItem key={tag} value={tag}>
                  {languageName(tag)}
                </SelectItem>
              ))}
              {info.customerLanguageSource === 'person' ? (
                <SelectItem value={FOUND}>
                  {t('tickets.replyLanguage.found')}
                </SelectItem>
              ) : null}
            </SelectGroup>
          </SelectContent>
        </Select>
        {sourceHint ? (
          <span className='text-xs text-muted-foreground'>{sourceHint}</span>
        ) : null}
        {/* Once it holds a translation, what is left is to check it or put back what was written. */}
        {differs && customer && !translated ? (
          <Button
            type='button'
            variant='outline'
            size='sm'
            className='ml-auto'
            disabled={disabled || busy || !text.trim()}
            onClick={() => void translate()}
          >
            {busy ? (
              <Spinner data-icon='inline-start' />
            ) : (
              <SparklesIcon data-icon='inline-start' />
            )}
            {t('tickets.replyLanguage.translate', {
              language: languageName(customer),
            })}
          </Button>
        ) : null}
      </div>
      {translated ? (
        <p className='text-xs text-muted-foreground'>
          {t('tickets.replyLanguage.translated', {
            language: languageName(translated),
          })}{' '}
          <Button
            type='button'
            variant='link'
            size='sm'
            className='h-auto p-0 text-xs'
            onClick={onRestore}
          >
            {t('tickets.replyLanguage.restore')}
          </Button>
        </p>
      ) : null}
      {translated && original ? (
        <div className='flex flex-col gap-1 rounded-md bg-muted/60 px-3 py-2 text-sm'>
          <span className='text-xs text-muted-foreground'>
            {t('tickets.original.label', {
              language: languageName(team),
            })}
          </span>
          <LongText lines={3}>
            <p className='break-words whitespace-pre-wrap text-muted-foreground'>
              {original}
            </p>
          </LongText>
        </div>
      ) : null}
    </div>
  );
}
