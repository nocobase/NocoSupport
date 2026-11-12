import { useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useState } from 'react';

import { Button } from '#components/ui/button';
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '#components/ui/field';
import { Spinner } from '#components/ui/spinner';
import { Switch } from '#components/ui/switch';
import { useListData } from '#hooks/use-list-data';

import { AckEditor, type AckTexts } from '../ack-editor.js';
import { statusOf } from '../errors.js';
import { LoadError } from '../load-error.js';
import { settingsCard, twoColumnFields } from '../settings-layout.js';
import { TableSkeleton } from '../skeletons.js';

type ReplyText =
  | 'ack'
  | 'finished'
  | 'unbound'
  | 'filesNotSent'
  | 'resolvePrompt'
  | 'resolveButton'
  | 'resolved';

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
}: {
  /** The channel's path under the API, such as `supportFeishu`. */
  readonly base: string;
  /** Its name, such as `feishu`. */
  readonly channel: string;
  /** One customer writing alone, who is told they are waiting to be recognised (WhatsApp, WeChat). */
  readonly personal?: boolean;
  readonly editable: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const request = useListData<{ data: AutoReplies }>(`${base}/autoReplies`);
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
      {request.error ? (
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
      )}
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
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const shown: readonly ReplyText[] = [
    'ack',
    'finished',
    ...(personal ? (['unbound'] as const) : []),
    'filesNotSent',
    // Only Feishu's bot asks with a button whether a ticket waiting for the customer is solved.
    ...(channel === 'feishu'
      ? (['resolvePrompt', 'resolveButton', 'resolved'] as const)
      : []),
  ];

  async function save(): Promise<void> {
    setError(undefined);
    setBusy(true);
    try {
      await api.request({
        path: `${base}/autoReplies`,
        method: 'PUT',
        json: { ackEnabled, texts },
      });
      toaster.show({ type: 'success', title: t('imChannel.saved') });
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
        if (!busy) void save();
      }}
    >
      <FieldGroup className={twoColumnFields}>
        <Field orientation='horizontal'>
          <Switch
            id={`${channel}-ack-enabled`}
            disabled={!editable}
            checked={ackEnabled}
            onCheckedChange={setAckEnabled}
          />
          <FieldLabel htmlFor={`${channel}-ack-enabled`}>
            {t('imChannel.autoReplies.ackEnabled')}
          </FieldLabel>
        </Field>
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
            rows={text === 'resolveButton' ? 1 : 3}
            texts={texts[text]}
            disabled={!editable || (text === 'ack' && !ackEnabled)}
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
