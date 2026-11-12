import { useApiClient, useToaster } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useState } from 'react';
import { useHref } from 'react-router';

import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { Button } from '#components/ui/button';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '#components/ui/field';
import { ChannelTile } from '../channels/channel-tile.js';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#components/ui/select';
import { Spinner } from '#components/ui/spinner';
import { Switch } from '#components/ui/switch';
import { Textarea } from '#components/ui/textarea';
import { useListData } from '#hooks/use-list-data';

import { SecretField } from '../api-clients/secret-field.js';
import { reasonOf, statusOf } from '../errors.js';
import { LoadError } from '../load-error.js';
import { TableSkeleton } from '../skeletons.js';

interface Setting {
  readonly version: number;
  readonly values: {
    readonly enabled: boolean;
    readonly mailboxId: string | null;
    readonly acknowledge?: boolean;
    readonly ack?: string;
  };
}
interface Mailbox {
  readonly id: string;
  readonly address: string;
  readonly displayName: string;
}

const mailboxLabel = ({ displayName, address }: Mailbox) =>
  `${displayName} <${address}>`;

/** Route `/settings/web-form`: whether the public form is open, and which mailbox answers from it. */
export default function WebFormPage(): ReactElement {
  const { t } = useTranslation();
  const can = useCan({
    resource: { type: 'settings', id: 'support.webForm' },
    action: 'update',
  });
  const setting = useListData<{ data: Setting }>('supportSettings/webForm');
  const mailboxes = useListData<{ data: Mailbox[] }>(
    'supportWebForm/mailboxes',
  );
  const failure = setting.error ?? mailboxes.error;
  return (
    <PageContainer>
      <PageHeader
        compact
        media={<ChannelTile source='form' />}
        title={t('webForm.title')}
        description={t('webForm.description')}
      />
      {failure ? (
        <LoadError
          error={failure}
          onRetry={() => {
            setting.reload();
            mailboxes.reload();
          }}
        />
      ) : setting.data && mailboxes.data ? (
        <Form
          key={setting.data.data.version}
          setting={setting.data.data}
          mailboxes={mailboxes.data.data}
          editable={can.can}
          onSaved={setting.reload}
        />
      ) : (
        <TableSkeleton />
      )}
    </PageContainer>
  );
}

function Form({
  setting,
  mailboxes,
  editable,
  onSaved,
}: {
  readonly setting: Setting;
  readonly mailboxes: readonly Mailbox[];
  readonly editable: boolean;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const href = useHref('/support-request');
  const [enabled, setEnabled] = useState(setting.values.enabled);
  const [mailboxId, setMailboxId] = useState(setting.values.mailboxId);
  const [acknowledge, setAcknowledge] = useState(
    setting.values.acknowledge ?? false,
  );
  // Never written yet: the suggested words, in the reader's language, to start from.
  const [ack, setAck] = useState(
    () =>
      setting.values.ack || t('webForm.defaultAck', { number: '{{number}}' }),
  );
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function save(): Promise<void> {
    if (enabled && !mailboxId) {
      setError(t('webForm.mailboxRequired'));
      return;
    }
    if (acknowledge && !ack.trim()) {
      setError(t('webForm.ackRequired'));
      return;
    }
    setError(undefined);
    setBusy(true);
    try {
      await api.request({
        path: 'supportSettings/webForm',
        method: 'PUT',
        json: {
          version: setting.version,
          values: { enabled, mailboxId, acknowledge, ack },
        },
      });
      toaster.show({ type: 'success', title: t('webForm.saved') });
      onSaved();
    } catch (failure: unknown) {
      setError(
        reasonOf(failure) === 'WEB_FORM_MAILBOX_REQUIRED'
          ? t('webForm.mailboxRequired')
          : statusOf(failure) === 409
            ? t('webForm.changed')
            : statusOf(failure) === 403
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
      className='flex max-w-2xl flex-col gap-6'
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor='web-form-mailbox'>
            {t('webForm.mailbox')}
          </FieldLabel>
          <Select
            value={mailboxId ?? ''}
            disabled={!editable || !mailboxes.length}
            items={Object.fromEntries(
              mailboxes.map((mailbox) => [mailbox.id, mailboxLabel(mailbox)]),
            )}
            onValueChange={(value) => setMailboxId(value)}
          >
            <SelectTrigger id='web-form-mailbox' className='w-full'>
              <SelectValue placeholder={t('webForm.chooseMailbox')} />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {mailboxes.map((mailbox) => (
                  <SelectItem key={mailbox.id} value={mailbox.id}>
                    {mailboxLabel(mailbox)}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          <FieldDescription>
            {mailboxes.length
              ? t('webForm.mailboxHint')
              : t('webForm.noMailbox')}
          </FieldDescription>
        </Field>
        <Field orientation='horizontal'>
          <Switch
            id='web-form-enabled'
            disabled={!editable}
            checked={enabled}
            onCheckedChange={setEnabled}
          />
          <FieldLabel htmlFor='web-form-enabled'>
            {t('webForm.enabled')}
          </FieldLabel>
        </Field>
        <Field>
          <FieldLabel>{t('webForm.acknowledge')}</FieldLabel>
          <FieldDescription>{t('webForm.ackHint')}</FieldDescription>
        </Field>
        <Field orientation='horizontal'>
          <Switch
            id='web-form-ack'
            disabled={!editable}
            checked={acknowledge}
            onCheckedChange={setAcknowledge}
          />
          <FieldLabel htmlFor='web-form-ack'>{t('webForm.sendAck')}</FieldLabel>
        </Field>
        <Field>
          <FieldLabel htmlFor='web-form-ack-text'>
            {t('webForm.ackContent')}
          </FieldLabel>
          <Textarea
            id='web-form-ack-text'
            rows={6}
            maxLength={10000}
            value={ack}
            disabled={!editable}
            onChange={(event) => setAck(event.target.value)}
          />
          <FieldDescription>
            {t('mail.numberHint', { number: '{{number}}' })}
          </FieldDescription>
        </Field>
        {error ? <FieldError errors={[{ message: error }]} /> : null}
        {editable ? (
          <div>
            <Button type='submit' disabled={busy}>
              {busy ? <Spinner data-icon='inline-start' /> : null}
              {t('webForm.save')}
            </Button>
          </div>
        ) : null}
      </FieldGroup>
      <Field>
        <FieldLabel>{t('webForm.address')}</FieldLabel>
        <SecretField
          value={`${window.location.origin}${href}`}
          label={t('webForm.address')}
        />
        <FieldDescription>{t('webForm.addressHint')}</FieldDescription>
      </Field>
    </form>
  );
}
