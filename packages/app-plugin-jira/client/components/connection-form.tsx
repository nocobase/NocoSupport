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

import { ATLASSIAN_TOKENS_PAGE, JIRA_NS } from '../constants.js';

const STEPS = ['token', 'webhook', 'events', 'save'] as const;

const text = (value: unknown): string =>
  typeof value === 'string' ? value : '';

/**
 * A Jira connection's settings on the Connections page: the site, the account's email, its API token and the webhook's
 * secret, and how to set them up.
 */
export function JiraConnectionForm({
  connection,
  settings,
  onSettingsChange,
  secrets,
  onSecretsChange,
  secretsSet,
  errors,
  disabled,
}: ConnectionFormProps): ReactElement {
  const { t } = useTranslation(JIRA_NS);
  const textField = (key: 'site' | 'email', type: 'text' | 'email') => {
    const serverError = errors[`settings.${key}`];
    return (
      <Field data-invalid={Boolean(serverError)}>
        <FieldLabel htmlFor={`jira-${key}`}>{t(`form.${key}`)}</FieldLabel>
        <Input
          id={`jira-${key}`}
          type={type}
          value={text(settings[key])}
          disabled={disabled}
          aria-invalid={serverError ? true : undefined}
          onChange={(event) =>
            onSettingsChange({ ...settings, [key]: event.target.value.trim() })
          }
        />
        <FieldDescription>{t(`form.${key}Hint`)}</FieldDescription>
        <FieldError
          errors={[serverError ? { message: serverError } : undefined]}
        />
      </Field>
    );
  };
  return (
    <FieldGroup>
      <ol className='flex list-decimal flex-col gap-1 ps-5 text-sm text-muted-foreground'>
        {STEPS.map((step) => (
          <li key={step}>
            {t(`setup.${step}`, {
              endpoint: connection
                ? `/api/connections/${connection.id}/webhook`
                : t('setup.endpointLater'),
            })}
            {step === 'token' ? (
              <>
                {' '}
                <a
                  className='text-primary underline-offset-4 hover:underline'
                  href={ATLASSIAN_TOKENS_PAGE}
                  target='_blank'
                  rel='noreferrer'
                >
                  {t('setup.tokensPage')}
                </a>
              </>
            ) : null}
          </li>
        ))}
      </ol>
      {textField('site', 'text')}
      {textField('email', 'email')}
      <ConnectionSecretInput
        field='token'
        label={t('form.token')}
        description={t('form.tokenHint')}
        secrets={secrets}
        secretsSet={secretsSet}
        onSecretsChange={onSecretsChange}
        disabled={disabled}
      />
      <ConnectionSecretInput
        field='webhookSecret'
        label={t('form.webhookSecret')}
        description={t('form.webhookSecretHint')}
        secrets={secrets}
        secretsSet={secretsSet}
        onSecretsChange={onSecretsChange}
        disabled={disabled}
      />
    </FieldGroup>
  );
}
