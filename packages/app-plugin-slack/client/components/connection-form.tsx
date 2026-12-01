import {
  ConnectionSecretInput,
  type ConnectionFormProps,
} from '@nocobase/app-plugin-connections/client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { FieldGroup } from './ui/field.js';

import { SLACK_APPS_PAGE, SLACK_MANIFEST, SLACK_NS } from '../constants.js';

const STEPS = ['create', 'appToken', 'install', 'save', 'invite'] as const;

/** A Slack connection's settings on the Connections page: the bot and app-level tokens and how to set the app up. */
export function SlackConnectionForm({
  connection,
  secrets,
  onSecretsChange,
  secretsSet,
  disabled,
}: ConnectionFormProps): ReactElement {
  const { t } = useTranslation(SLACK_NS);
  const team = connection?.identity?.teamName;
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
                  href={SLACK_APPS_PAGE}
                  target='_blank'
                  rel='noreferrer'
                >
                  {t('setup.apps')}
                </a>
                <pre className='mt-2 max-h-48 overflow-auto rounded-md bg-muted p-2 font-mono text-xs text-foreground'>
                  {SLACK_MANIFEST}
                </pre>
              </>
            ) : null}
          </li>
        ))}
      </ol>
      <ConnectionSecretInput
        field='botToken'
        label={t('form.botToken')}
        description={t('form.botTokenHint')}
        secrets={secrets}
        secretsSet={secretsSet}
        onSecretsChange={onSecretsChange}
        disabled={disabled}
      />
      <ConnectionSecretInput
        field='appToken'
        label={t('form.appToken')}
        description={t('form.appTokenHint')}
        secrets={secrets}
        secretsSet={secretsSet}
        onSecretsChange={onSecretsChange}
        disabled={disabled}
      />
      {typeof team === 'string' && team ? (
        <p className='text-sm text-muted-foreground'>
          {t('form.workspace', { name: team })}
        </p>
      ) : null}
    </FieldGroup>
  );
}
