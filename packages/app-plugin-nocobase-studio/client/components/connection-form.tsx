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

import { STUDIO_NS } from '../constants.js';

const STEPS = ['key', 'server', 'owner', 'save'] as const;

const text = (value: unknown): string =>
  typeof value === 'string' ? value : '';

/** Whether a typed address is one: a host, with or without its scheme and application path. */
const validServer = (value: string): boolean => {
  const trimmed = value.trim().replace(/\/+$/u, '');
  try {
    return Boolean(
      new URL(/^https?:\/\//iu.test(trimmed) ? trimmed : `https://${trimmed}`)
        .hostname,
    );
  } catch {
    return false;
  }
};

/**
 * A NocoBase Studio connection's settings on the Connections page: the server's address, an API key and the default
 * owner of a new issue, and how to set them up. Studio sends no webhooks, so there is none to set up.
 */
export function StudioConnectionForm({
  mode,
  settings,
  onSettingsChange,
  secrets,
  onSecretsChange,
  secretsSet,
  errors,
  disabled,
}: ConnectionFormProps): ReactElement {
  const { t } = useTranslation(STUDIO_NS);
  const server = text(settings.server);
  const invalid = Boolean(server) && !validServer(server);
  const serverError = errors['settings.server'];
  const ownerError = errors['settings.defaultOwner'];
  return (
    <FieldGroup>
      <ConnectionSetupSteps defaultOpen={mode === 'create'}>
        <ol className='flex list-decimal flex-col gap-1 ps-5 text-sm text-muted-foreground'>
          {STEPS.map((step) => (
            <li key={step}>{t(`setup.${step}`)}</li>
          ))}
        </ol>
      </ConnectionSetupSteps>
      <Field data-invalid={invalid || Boolean(serverError)}>
        <FieldLabel htmlFor='studio-server'>
          {t('form.server')}
          <ConnectionRequiredMark />
        </FieldLabel>
        <Input
          id='studio-server'
          required
          value={server}
          placeholder='studio.example.com/main'
          disabled={disabled}
          aria-invalid={invalid || Boolean(serverError) ? true : undefined}
          onChange={(event) =>
            onSettingsChange({ ...settings, server: event.target.value.trim() })
          }
        />
        <FieldDescription>{t('form.serverHint')}</FieldDescription>
        <FieldError
          errors={[
            invalid
              ? { message: t('form.serverInvalid') }
              : serverError
                ? { message: serverError }
                : undefined,
          ]}
        />
      </Field>
      <ConnectionSecretInput
        field='token'
        required
        label={t('form.token')}
        description={t('form.tokenHint')}
        secrets={secrets}
        secretsSet={secretsSet}
        onSecretsChange={onSecretsChange}
        disabled={disabled}
      />
      <Field data-invalid={Boolean(ownerError)}>
        <FieldLabel htmlFor='studio-default-owner'>
          {t('form.defaultOwner')}
        </FieldLabel>
        <Input
          id='studio-default-owner'
          value={text(settings.defaultOwner)}
          disabled={disabled}
          aria-invalid={ownerError ? true : undefined}
          onChange={(event) =>
            onSettingsChange({
              ...settings,
              defaultOwner: event.target.value.trim() || null,
            })
          }
        />
        <FieldDescription>{t('form.defaultOwnerHint')}</FieldDescription>
        <FieldError
          errors={[ownerError ? { message: ownerError } : undefined]}
        />
      </Field>
    </FieldGroup>
  );
}
