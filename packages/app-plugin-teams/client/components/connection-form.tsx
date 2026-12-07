import {
  type ConnectionFormProps,
  ConnectionRequiredMark,
  ConnectionSecretInput,
  ConnectionSetupSteps,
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
  const { t, i18n } = useTranslation(TEAMS_NS);
  // Chinese and Japanese run a link straight on from the text; other languages put a space before it.
  const gap = /^(zh|ja)\b/u.test(i18n.language) ? null : ' ';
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
        <FieldDescription>{t(`form.${key}Hint`)}</FieldDescription>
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
              {t(`setup.${step}`, {
                endpoint: connection
                  ? `/api/connections/${connection.id}/webhook`
                  : t('setup.endpointLater'),
              })}
              {step === 'create' ? (
                <>
                  {gap}
                  <a
                    className='text-primary underline-offset-4 hover:underline'
                    href={AZURE_PORTAL}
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
      </ConnectionSetupSteps>
      {guidField('appId')}
      {guidField('tenantId')}
      <ConnectionSecretInput
        field='appSecret'
        required
        label={t('form.appSecret')}
        description={t('form.appSecretHint')}
        secrets={secrets}
        secretsSet={secretsSet}
        onSecretsChange={onSecretsChange}
        disabled={disabled}
      />
      <Field orientation='horizontal'>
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
      <FieldDescription>{t('form.multiTenantHint')}</FieldDescription>
    </FieldGroup>
  );
}
