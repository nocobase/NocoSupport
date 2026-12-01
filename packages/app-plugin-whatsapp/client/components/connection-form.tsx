import {
  ConnectionSecretInput,
  type ConnectionFormProps,
} from '@nocobase/app-plugin-connections/client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from './ui/field.js';
import { Input } from './ui/input.js';

import { DEVELOPER_PORTAL, WHATSAPP_NS } from '../constants.js';

const STEPS = ['create', 'number', 'token', 'secret', 'webhook'] as const;
const SETTINGS = [
  { field: 'phoneNumberId', required: true },
  { field: 'wabaId', required: false },
] as const;

const text = (value: unknown): string =>
  typeof value === 'string' ? value : '';

/**
 * A WhatsApp connection's settings on the Connections page: the number and business account, the access token, the app
 * secret and the webhook verify token, and how to set the number up in Meta's developer dashboard.
 */
export function WhatsappConnectionForm({
  connection,
  settings,
  onSettingsChange,
  secrets,
  onSecretsChange,
  secretsSet,
  errors,
  disabled,
}: ConnectionFormProps): ReactElement {
  const { t } = useTranslation(WHATSAPP_NS);
  const displayPhone = text(connection?.identity?.displayPhone);
  const displayName = text(connection?.identity?.name);
  return (
    <FieldGroup>
      <ol className='flex list-decimal flex-col gap-1 ps-5 text-sm text-muted-foreground'>
        {STEPS.map((step) => (
          <li key={step}>
            {t(`setup.${step}`)}
            {step === 'create' ? (
              <>
                {' '}
                <a
                  className='text-primary underline-offset-4 hover:underline'
                  href={DEVELOPER_PORTAL}
                  target='_blank'
                  rel='noreferrer'
                >
                  {t('setup.portal')}
                </a>
              </>
            ) : null}
          </li>
        ))}
      </ol>
      {SETTINGS.map(({ field, required }) => {
        const error = Object.entries(errors).find(([path]) =>
          path.startsWith(`settings.${field}`),
        )?.[1];
        const id = `whatsapp-${field}`;
        return (
          <Field key={field} data-invalid={Boolean(error)}>
            <FieldLabel htmlFor={id}>{t(`form.${field}`)}</FieldLabel>
            <Input
              id={id}
              value={text(settings[field])}
              disabled={disabled}
              required={required}
              aria-invalid={error ? true : undefined}
              onChange={(event) =>
                onSettingsChange({
                  ...settings,
                  [field]: event.target.value.trim() || (required ? '' : null),
                })
              }
            />
            <FieldDescription>{t(`form.${field}Hint`)}</FieldDescription>
            <FieldError errors={[error ? { message: error } : undefined]} />
          </Field>
        );
      })}
      {(['accessToken', 'appSecret', 'verifyToken'] as const).map((field) => (
        <ConnectionSecretInput
          key={field}
          field={field}
          label={t(`form.${field}`)}
          description={t(`form.${field}Hint`)}
          secrets={secrets}
          secretsSet={secretsSet}
          onSecretsChange={onSecretsChange}
          disabled={disabled}
        />
      ))}
      {displayPhone || displayName ? (
        <Field>
          <FieldLabel>{t('form.number')}</FieldLabel>
          <p className='text-sm'>
            {[displayName, displayPhone].filter(Boolean).join(' · ')}
          </p>
          <FieldDescription>{t('form.numberHint')}</FieldDescription>
        </Field>
      ) : null}
    </FieldGroup>
  );
}
