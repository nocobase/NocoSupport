import {
  type ConnectionFormProps,
  ConnectionRequiredMark,
  ConnectionSecretInput,
  ConnectionSetupSteps,
  ConnectionWebhookSection,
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
  const { t, i18n } = useTranslation(JIRA_NS);
  // Chinese and Japanese run a link straight on from the text; other languages put a space before it.
  const gap = /^(zh|ja)\b/u.test(i18n.language) ? null : ' ';
  const textField = (key: 'site' | 'email', type: 'text' | 'email') => {
    const serverError = errors[`settings.${key}`];
    return (
      <Field data-invalid={Boolean(serverError)}>
        <FieldLabel htmlFor={`jira-${key}`}>
          {t(`form.${key}`)}
          <ConnectionRequiredMark />
        </FieldLabel>
        <Input
          id={`jira-${key}`}
          required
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
      <ConnectionSetupSteps defaultOpen={mode === 'create'}>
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
                  {gap}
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
      </ConnectionSetupSteps>
      {textField('site', 'text')}
      {textField('email', 'email')}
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
      {/* The webhook's address and the secrets it is signed with, as one section. */}
      <ConnectionWebhookSection
        connection={connection}
        description={t('form.webhook')}
        className='col-span-full'
      >
        <ConnectionSecretInput
          field='webhookSecret'
          generate
          label={t('form.webhookSecret')}
          description={t('form.webhookSecretHint')}
          secrets={secrets}
          secretsSet={secretsSet}
          onSecretsChange={onSecretsChange}
          disabled={disabled}
        />
      </ConnectionWebhookSection>
    </FieldGroup>
  );
}
