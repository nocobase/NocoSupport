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
import { SETTINGS_IN_DRAWER } from '../channel-settings-drawer.js';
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
import { useListData } from '#hooks/use-list-data';

import { SecretField } from '../api-clients/secret-field.js';
import { AckEditor } from '../ack-editor.js';
import { reasonOf, statusOf } from '../errors.js';
import { LoadError } from '../load-error.js';
import { settingsCard, twoColumnFields } from '../settings-layout.js';
import { TableSkeleton } from '../skeletons.js';

interface Setting {
  readonly version: number;
  readonly values: {
    readonly enabled: boolean;
    readonly mailboxId: string | null;
    readonly acknowledge?: boolean;
    /** Every language's text, as the server answers it. */
    readonly acks?: Readonly<Record<string, string>>;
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
export default function WebFormPage({
  inDrawer = false,
}: {
  /** Shown in a drawer over a page under Service > Channels (`ChannelSettingsDrawer`). */
  readonly inDrawer?: boolean;
} = {}): ReactElement {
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
    <PageContainer className={inDrawer ? SETTINGS_IN_DRAWER : undefined}>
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
  // Every language's text, as shipped until someone changes one.
  const [acks, setAcks] = useState(setting.values.acks ?? {});
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function save(): Promise<void> {
    if (enabled && !mailboxId) {
      setError(t('webForm.mailboxRequired'));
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
          values: { enabled, mailboxId, acknowledge, acks },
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
    // Across the page in cards, as every channel's settings are: the form itself, then its acknowledgement; one Save
    // for both, under them.
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <section className={settingsCard}>
        <h2 className='text-base font-medium'>{t('webForm.formCard')}</h2>
        <FieldGroup className={twoColumnFields}>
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
          <Field>
            <FieldLabel>{t('webForm.address')}</FieldLabel>
            <SecretField
              value={`${window.location.origin}${href}`}
              label={t('webForm.address')}
            />
            <FieldDescription>{t('webForm.addressHint')}</FieldDescription>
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
        </FieldGroup>
      </section>
      <section className={settingsCard}>
        <div className='flex flex-col gap-1.5'>
          <h2 className='text-base font-medium'>{t('webForm.acknowledge')}</h2>
          <p className='text-sm text-muted-foreground'>
            {t('webForm.ackHint')}
          </p>
        </div>
        <FieldGroup>
          <Field orientation='horizontal'>
            <Switch
              id='web-form-ack'
              disabled={!editable}
              checked={acknowledge}
              onCheckedChange={setAcknowledge}
            />
            <FieldLabel htmlFor='web-form-ack'>
              {t('webForm.sendAck')}
            </FieldLabel>
          </Field>
          <AckEditor
            kind='webForm'
            label={t('webForm.ackContent')}
            texts={acks}
            disabled={!editable}
            onChange={setAcks}
          />
        </FieldGroup>
      </section>
      {error ? <FieldError errors={[{ message: error }]} /> : null}
      {editable ? (
        <Button type='submit' disabled={busy}>
          {busy ? <Spinner data-icon='inline-start' /> : null}
          {t('webForm.save')}
        </Button>
      ) : null}
    </form>
  );
}
