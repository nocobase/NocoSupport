import {
  type ConnectionFormProps,
  ConnectionSecretInput,
  ConnectionSetupSteps,
} from '@nocobase/app-plugin-connections/client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { FieldGroup } from './ui/field.js';

import { DISCORD_NS } from '../constants.js';

const STEPS = ['open', 'create', 'save'] as const;

/** A Discord channel webhook's settings on the Connections page: its address, and where Discord gives it. */
export function DiscordWebhookConnectionForm({
  mode,
  secrets,
  onSecretsChange,
  secretsSet,
  disabled,
}: ConnectionFormProps): ReactElement {
  const { t } = useTranslation(DISCORD_NS);
  return (
    <FieldGroup>
      <ConnectionSetupSteps defaultOpen={mode === 'create'}>
        <ol className='flex list-decimal flex-col gap-1 ps-5 text-sm text-muted-foreground'>
          {STEPS.map((step) => (
            <li key={step}>{t(`webhook.setup.${step}`)}</li>
          ))}
        </ol>
      </ConnectionSetupSteps>
      <ConnectionSecretInput
        field='webhookUrl'
        label={t('webhook.url')}
        secrets={secrets}
        secretsSet={secretsSet}
        onSecretsChange={onSecretsChange}
        disabled={disabled}
        required
      />
    </FieldGroup>
  );
}
