import { useApiClient, useToaster } from '@nocobase/app-client';
import { useLocale, useTranslation } from '@nocobase/i18n/client';
import { SparklesIcon } from 'lucide-react';
import { useId, useState, type ReactElement } from 'react';

import { Button } from '#components/ui/button';
import { Field, FieldDescription, FieldLabel } from '#components/ui/field';
import { Label } from '#components/ui/label';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#components/ui/select';
import { Spinner } from '#components/ui/spinner';
import { Textarea } from '#components/ui/textarea';

import { reasonOf } from './errors.js';
import { TEAM_LANGUAGES, useLanguageName } from './languages.js';

/** A new ticket's acknowledgement by language: each of the twelve a team can work in. */
export type AckTexts = Readonly<Record<string, string>>;

/**
 * A new ticket's acknowledgement in each of the twelve languages, one shown at a time: the customer is sent the one in
 * their language as written. A language a person changed can be made the source of the others, translated from it by
 * the agents' model into the form, to check before saving.
 */
export function AckEditor({
  kind,
  channel,
  label,
  hint,
  rows = 9,
  texts,
  disabled,
  onChange,
}: {
  /** A mailbox's, answering mail, the web form's, or one of a group channel's automatic replies. */
  readonly kind: 'mail' | 'webForm' | 'channel';
  /** Whose automatic reply, for `channel`. */
  readonly channel?: string;
  readonly label: string;
  /** What the text may hold, in place of the ticket number's placeholder. */
  readonly hint?: string;
  readonly rows?: number;
  /** Every language's text; one not loaded yet reads empty. */
  readonly texts: AckTexts;
  readonly disabled: boolean;
  readonly onChange: (texts: AckTexts) => void;
}): ReactElement {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const api = useApiClient();
  const toaster = useToaster();
  const languageName = useLanguageName();
  const id = useId();
  // Opened on the reader's own language, Chinese or else English.
  const [language, setLanguage] = useState<string>(
    locale.startsWith('zh') ? 'zh-CN' : 'en-US',
  );
  // The languages changed here since the page opened: one of them may be made the source of the others.
  const [edited, setEdited] = useState<ReadonlySet<string>>(() => new Set());
  const [translating, setTranslating] = useState(false);
  const items = TEAM_LANGUAGES.map((tag) => ({
    value: tag,
    label: languageName(tag),
  }));

  async function translateOthers(): Promise<void> {
    setTranslating(true);
    try {
      const { data } = await api.request<{
        data: { texts: Record<string, string>; failed: string[] };
      }>({
        path: 'supportAcknowledgements/translate',
        method: 'POST',
        json: {
          kind,
          ...(channel ? { channel } : {}),
          language,
          text: texts[language] ?? '',
        },
      });
      onChange({ ...texts, ...data.texts });
      setEdited(new Set());
      toaster.show(
        data.failed.length
          ? {
              type: 'warning',
              title: t('acknowledgements.partlyTranslated', {
                languages: data.failed
                  .map(languageName)
                  .join(t('acknowledgements.separator')),
              }),
            }
          : {
              type: 'success',
              title: t('acknowledgements.translated', {
                language: languageName(language),
              }),
            },
      );
    } catch (error) {
      const reason = reasonOf(error);
      toaster.show({
        type: 'error',
        title:
          reason === 'AGENT_OFF' || reason === 'AGENT_MODEL_REQUIRED'
            ? t('acknowledgements.unavailable')
            : t('acknowledgements.failed'),
      });
    } finally {
      setTranslating(false);
    }
  }

  return (
    <Field>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        {/* Which language's text is shown, named beside it. */}
        <div className='flex items-center gap-2'>
          <Label htmlFor={`${id}-language`}>
            {t('acknowledgements.language')}
          </Label>
          <Select
            items={items}
            value={language}
            onValueChange={(value: string | null) => {
              if (value) setLanguage(value);
            }}
          >
            <SelectTrigger id={`${id}-language`} size='sm' className='w-40'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {items.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>
      </div>
      <Textarea
        id={id}
        rows={rows}
        maxLength={10000}
        lang={language}
        value={texts[language] ?? ''}
        disabled={disabled}
        onChange={(event) => {
          onChange({ ...texts, [language]: event.target.value });
          setEdited((old) => new Set(old).add(language));
        }}
      />
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <FieldDescription>
          {hint ?? t('mail.numberHint', { number: '{{number}}' })}
        </FieldDescription>
        {/* Only from a language changed here: the others are replaced in the form, and saved with it. */}
        <Button
          type='button'
          variant='outline'
          size='sm'
          disabled={
            disabled ||
            translating ||
            !edited.has(language) ||
            !texts[language]?.trim()
          }
          title={t('acknowledgements.translateOthersHint')}
          onClick={() => void translateOthers()}
        >
          {translating ? (
            <Spinner data-icon='inline-start' />
          ) : (
            <SparklesIcon data-icon='inline-start' />
          )}
          {t('acknowledgements.translateOthers', {
            language: languageName(language),
          })}
        </Button>
      </div>
    </Field>
  );
}
