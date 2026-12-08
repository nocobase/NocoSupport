import { useApiClient, useToaster } from '@nocobase/app-client';
import { useLocale, useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useState } from 'react';

import { markFormSaved } from '#components/discard-guard';
import { Button } from '#components/ui/button';
import { FieldError, FieldGroup } from '#components/ui/field';
import { Spinner } from '#components/ui/spinner';
import { Switch } from '#components/ui/switch';
import { useListData } from '#hooks/use-list-data';

import { AckEditor, AckLanguagePicker, type AckTexts } from '../ack-editor.js';
import { statusOf } from '../errors.js';
import { LoadError } from '../load-error.js';
import { settingsCard } from '../settings-layout.js';
import { TableSkeleton } from '../skeletons.js';

type ReplyText = 'ack' | 'unbound' | 'filesNotSent';

interface AutoReplies {
  readonly ackEnabled: boolean;
  readonly texts: Readonly<Record<ReplyText, AckTexts>>;
}

/**
 * What a channel's bot says to customers by itself, each text kept in the twelve languages a team can work in: the
 * customer is sent the one in their language, English when theirs is not known. As a mailbox's acknowledgement is set.
 */
export function ImAutoRepliesSection({
  base,
  channel,
  personal = false,
  editable,
  inTab = false,
}: {
  /** The channel's path under the API, such as `supportFeishu`. */
  readonly base: string;
  /** Its name, such as `feishu`. */
  readonly channel: string;
  /** One customer writing alone, who is told they are waiting to be recognised (WhatsApp, WeChat). */
  readonly personal?: boolean;
  readonly editable: boolean;
  /**
   * In a tab of a connection's page, which draws the card and names it in the tab: the form alone, with no heading or
   * line above it, since each text's language picker already shows it is kept in each language.
   */
  readonly inTab?: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const request = useListData<{ data: AutoReplies }>(`${base}/autoReplies`);
  const body = request.error ? (
    <LoadError error={request.error} onRetry={request.reload} />
  ) : request.data ? (
    <AutoRepliesForm
      key={request.revision}
      replies={request.data.data}
      base={base}
      channel={channel}
      personal={personal}
      editable={editable}
      onSaved={request.reload}
    />
  ) : (
    <TableSkeleton />
  );
  if (inTab) return body;
  return (
    <section className={settingsCard}>
      <div className='flex flex-col gap-1.5'>
        <h2 className='text-base font-medium'>
          {t('imChannel.autoReplies.title')}
        </h2>
        <p className='text-sm text-muted-foreground'>
          {t('imChannel.autoReplies.hint')}
        </p>
      </div>
      {body}
    </section>
  );
}

function AutoRepliesForm({
  replies,
  base,
  channel,
  personal,
  editable,
  onSaved,
}: {
  readonly replies: AutoReplies;
  readonly base: string;
  readonly channel: string;
  readonly personal: boolean;
  readonly editable: boolean;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const [ackEnabled, setAckEnabled] = useState(replies.ackEnabled);
  const [texts, setTexts] = useState(replies.texts);
  // One language for every text, opened on the reader's own, Chinese or else English: they are one set, read together.
  const { locale } = useLocale();
  const [language, setLanguage] = useState(
    locale.startsWith('zh') ? 'zh-CN' : 'en-US',
  );
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const shown: readonly ReplyText[] = [
    'ack',
    ...(personal ? (['unbound'] as const) : []),
    'filesNotSent',
  ];

  async function save(form: HTMLFormElement): Promise<void> {
    setError(undefined);
    setBusy(true);
    try {
      await api.request({
        path: `${base}/autoReplies`,
        method: 'PUT',
        json: { ackEnabled, texts },
      });
      toaster.show({ type: 'success', title: t('imChannel.saved') });
      // Saved: closing the drawer it may be in does not ask to discard it.
      markFormSaved(form);
      onSaved();
    } catch (failure: unknown) {
      setError(
        statusOf(failure) === 403
          ? t('support.saveError.forbidden')
          : t('supportEdit.saveFailed'),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!busy) void save(event.currentTarget);
      }}
    >
      <FieldGroup>
        <AckLanguagePicker
          id={`${channel}-replies-language`}
          value={language}
          onChange={setLanguage}
        />
        {shown.map((text) => (
          <AckEditor
            key={text}
            kind='channel'
            channel={channel}
            label={t(`imChannel.autoReplies.${text}`)}
            hint={t(`imChannel.autoReplies.${text}Hint`, {
              number: '{{number}}',
              count: '{{count}}',
            })}
            rows={3}
            language={language}
            texts={texts[text]}
            disabled={!editable || (text === 'ack' && !ackEnabled)}
            // Only the new ticket confirmation can be turned off, so its switch sits in its own label.
            toggle={
              text === 'ack' ? (
                <Switch
                  aria-label={t('imChannel.autoReplies.ackEnabled')}
                  disabled={!editable}
                  checked={ackEnabled}
                  onCheckedChange={setAckEnabled}
                />
              ) : undefined
            }
            onChange={(next) =>
              setTexts((current) => ({ ...current, [text]: next }))
            }
          />
        ))}
        {error ? <FieldError errors={[{ message: error }]} /> : null}
        {editable ? (
          <div>
            <Button type='submit' disabled={busy}>
              {busy ? <Spinner data-icon='inline-start' /> : null}
              {t('actions.save')}
            </Button>
          </div>
        ) : null}
      </FieldGroup>
    </form>
  );
}
