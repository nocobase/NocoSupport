import {
  ConnectionSecretInput,
  type ConnectionFormProps,
} from '@nocobase/app-plugin-connections/client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { FieldGroup } from './ui/field.js';

import { GITHUB_NS, GITHUB_TOKENS_PAGE } from '../constants.js';

const STEPS = ['token', 'webhook', 'events', 'save'] as const;

/** A GitHub connection's settings on the Connections page: the token, the webhook's secret, and how to set them up. */
export function GithubConnectionForm({
  connection,
  secrets,
  onSecretsChange,
  secretsSet,
  disabled,
}: ConnectionFormProps): ReactElement {
  const { t } = useTranslation(GITHUB_NS);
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
                  href={GITHUB_TOKENS_PAGE}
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
