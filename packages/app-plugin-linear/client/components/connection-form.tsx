import {
  type ConnectionFormProps,
  ConnectionSecretInput,
  ConnectionSetupSteps,
  ConnectionWebhookSection,
} from '@nocobase/app-plugin-connections/client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { FieldGroup } from './ui/field.js';

import { LINEAR_API_SETTINGS, LINEAR_NS } from '../constants.js';

const STEPS = ['token', 'webhook', 'secret', 'save'] as const;

/** A Linear connection's settings on the Connections page: the API key, the webhook's signing secret, and how to set them up. */
export function LinearConnectionForm({
  mode,
  connection,
  secrets,
  onSecretsChange,
  secretsSet,
  disabled,
}: ConnectionFormProps): ReactElement {
  const { t, i18n } = useTranslation(LINEAR_NS);
  // Chinese and Japanese run a link straight on from the text; other languages put a space before it.
  const gap = /^(zh|ja)\b/u.test(i18n.language) ? null : ' ';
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
                    href={LINEAR_API_SETTINGS}
                    target='_blank'
                    rel='noreferrer'
                  >
                    {t('setup.settingsPage')}
                  </a>
                </>
              ) : null}
            </li>
          ))}
        </ol>
      </ConnectionSetupSteps>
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
