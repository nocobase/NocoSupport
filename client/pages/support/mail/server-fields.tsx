import { useTranslation } from '@nocobase/i18n/client';
import { Field, FieldDescription, FieldLabel } from '#components/ui/field';
import { Switch } from '#components/ui/switch';
import { Choice, TextField } from './shared.js';
import type { ServerEndpoints } from './server-endpoints.js';

const port = (value: string) => Number(value.replace(/\D/g, '').slice(0, 5));

/** The IMAP and SMTP endpoints of a mail server, for a field grid that lays them out two to a row. */
export function ServerFields<T extends ServerEndpoints>({
  value,
  onChange,
  disabled,
}: {
  readonly value: T;
  readonly onChange: (next: T) => void;
  readonly disabled: boolean;
}) {
  const { t } = useTranslation();
  const set = <K extends keyof ServerEndpoints>(key: K, next: T[K]) =>
    onChange({ ...value, [key]: next });
  return (
    <>
      <TextField
        label={t('mail.imapHost')}
        value={value.imapHost}
        onChange={(v) => set('imapHost', v)}
        required
        disabled={disabled}
      />
      <TextField
        label={t('mail.imapPort')}
        value={String(value.imapPort || '')}
        onChange={(v) => set('imapPort', port(v))}
        required
        disabled={disabled}
      />
      <TextField
        label={t('mail.smtpHost')}
        value={value.smtpHost}
        onChange={(v) => set('smtpHost', v)}
        required
        disabled={disabled}
      />
      <TextField
        label={t('mail.smtpPort')}
        value={String(value.smtpPort || '')}
        onChange={(v) => set('smtpPort', port(v))}
        required
        disabled={disabled}
      />
      <SecureSwitch
        id='mail-server-imap-secure'
        label={t('mail.imapSecure')}
        checked={value.imapSecure}
        onChange={(v) => set('imapSecure', v)}
        disabled={disabled}
      />
      <SecureSwitch
        id='mail-server-smtp-secure'
        label={t('mail.smtpSecure')}
        checked={value.smtpSecure}
        onChange={(v) => set('smtpSecure', v)}
        disabled={disabled}
      />
      <Field data-wide>
        <Choice
          label={t('mail.sentCopies')}
          value={value.sentCopyMode}
          options={[
            { value: 'server', label: t('mail.sentCopyServer') },
            { value: 'client', label: t('mail.sentCopyClient') },
          ]}
          onChange={(v) =>
            set('sentCopyMode', v as ServerEndpoints['sentCopyMode'])
          }
          disabled={disabled}
        />
        <FieldDescription>{t('mail.sentCopiesHint')}</FieldDescription>
      </Field>
    </>
  );
}

function SecureSwitch({
  id,
  label,
  checked,
  onChange,
  disabled,
}: {
  readonly id: string;
  readonly label: string;
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
  readonly disabled: boolean;
}) {
  return (
    <Field orientation='horizontal'>
      <Switch
        id={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={onChange}
      />
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
    </Field>
  );
}
