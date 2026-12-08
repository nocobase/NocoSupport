import {
  type ConnectionFormProps,
  ConnectionRequiredMark,
  ConnectionSecretInput,
  ConnectionSetupSteps,
  linkWithin,
} from '@nocobase/app-plugin-connections/client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { Field, FieldError, FieldGroup, FieldLabel } from './ui/field.js';
import { Input } from './ui/input.js';

import { AZURE_PORTAL, TEAMS_NS } from '../constants.js';

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const STEPS = [
  'create',
  'ids',
  'secret',
  'channel',
  'endpoint',
  'save',
] as const;

const text = (value: unknown): string =>
  typeof value === 'string' ? value : '';

/** A Teams connection's settings on the Connections page: the Azure Bot's App ID, tenant and secret, and how to set it up. */
export function TeamsConnectionForm({
  mode,
  connection,
  settings,
  onSettingsChange,
  secrets,
  onSecretsChange,
  secretsSet,
  errors,
  disabled,
}: ConnectionFormProps): ReactElement {
  const { t } = useTranslation(TEAMS_NS);
  // Chinese and Japanese run a link straight on from the text; other languages put a space before it.
  const guidField = (key: 'appId' | 'tenantId') => {
    const value = text(settings[key]);
    const invalid = Boolean(value) && !GUID.test(value);
    const serverError = errors[`settings.${key}`];
    return (
      <Field data-invalid={invalid || Boolean(serverError)}>
        <FieldLabel htmlFor={`teams-${key}`}>
          {t(`form.${key}`)}
          <ConnectionRequiredMark />
        </FieldLabel>
        <Input
          id={`teams-${key}`}
          required
          value={value}
          disabled={disabled}
          aria-invalid={invalid || Boolean(serverError) ? true : undefined}
          onChange={(event) =>
            onSettingsChange({ ...settings, [key]: event.target.value.trim() })
          }
        />
        <FieldError
          errors={[
            invalid
              ? { message: t('form.guidInvalid') }
              : serverError
                ? { message: serverError }
                : undefined,
          ]}
        />
      </Field>
    );
  };
  return (
    <FieldGroup>
      <ConnectionSetupSteps defaultOpen={mode === 'create'}>
        <ol className='flex list-decimal flex-col gap-1 ps-5 text-sm text-muted-foreground'>
          {STEPS.map((step) => (
            <li key={step}>
              {step === 'create'
                ? linkWithin(
                    t(`setup.${step}`, {
                      endpoint: connection
                        ? `/api/connections/${connection.id}/webhook`
                        : t('setup.endpointLater'),
                    }),
                    t('setup.portal'),
                    AZURE_PORTAL,
                  )
                : t(`setup.${step}`, {
                    endpoint: connection
                      ? `/api/connections/${connection.id}/webhook`
                      : t('setup.endpointLater'),
                  })}
            </li>
          ))}
        </ol>
      </ConnectionSetupSteps>
      {guidField('appId')}
      {guidField('tenantId')}
      <ConnectionSecretInput
        field='appSecret'
        required
        label={t('form.appSecret')}
        secrets={secrets}
        secretsSet={secretsSet}
        onSecretsChange={onSecretsChange}
        disabled={disabled}
      />
      {/* Beside the secret, level with its input box rather than in the middle of its label and box. */}
      <Field
        orientation='horizontal'
        className='items-center md:h-8 md:self-end'
      >
        <input
          id='teams-multi-tenant'
          type='checkbox'
          className='size-4 accent-primary'
          checked={settings.multiTenant === true}
          disabled={disabled}
          onChange={(event) =>
            onSettingsChange({ ...settings, multiTenant: event.target.checked })
          }
        />
        <FieldLabel htmlFor='teams-multi-tenant'>
          {t('form.multiTenant')}
        </FieldLabel>
      </Field>
    </FieldGroup>
  );
}
