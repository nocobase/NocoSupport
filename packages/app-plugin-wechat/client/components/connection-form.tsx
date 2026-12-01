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

import { ADMIN_CONSOLE, WECHAT_NS } from '../constants.js';

const STEPS = ['api', 'corpId', 'secret', 'callback', 'ip'] as const;

/**
 * A WeCom connection's settings on the Connections page: the enterprise ID, the app's secret, the callback's token and
 * key, and how to set the app up.
 */
export function WechatConnectionForm({
  settings,
  onSettingsChange,
  secrets,
  onSecretsChange,
  secretsSet,
  errors,
  disabled,
}: ConnectionFormProps): ReactElement {
  const { t } = useTranslation(WECHAT_NS);
  const corpId = typeof settings.corpId === 'string' ? settings.corpId : '';
  const corpError = errors['settings.corpId'];
  return (
    <FieldGroup>
      <ol className='flex list-decimal flex-col gap-1 ps-5 text-sm text-muted-foreground'>
        {STEPS.map((step) => (
          <li key={step}>
            {t(`setup.${step}`)}
            {step === 'api' ? (
              <>
                {' '}
                <a
                  className='text-primary underline-offset-4 hover:underline'
                  href={ADMIN_CONSOLE}
                  target='_blank'
                  rel='noreferrer'
                >
                  {t('setup.console')}
                </a>
              </>
            ) : null}
          </li>
        ))}
      </ol>
      <Field data-invalid={Boolean(corpError)}>
        <FieldLabel htmlFor='wechat-corp-id'>{t('form.corpId')}</FieldLabel>
        <Input
          id='wechat-corp-id'
          value={corpId}
          disabled={disabled}
          aria-invalid={corpError ? true : undefined}
          onChange={(event) =>
            onSettingsChange({ ...settings, corpId: event.target.value })
          }
        />
        <FieldError errors={[corpError ? { message: corpError } : undefined]} />
      </Field>
      <ConnectionSecretInput
        field='appSecret'
        label={t('form.appSecret')}
        description={t('form.secretHint')}
        secrets={secrets}
        secretsSet={secretsSet}
        onSecretsChange={onSecretsChange}
        disabled={disabled}
      />
      <ConnectionSecretInput
        field='callbackToken'
        label={t('form.callbackToken')}
        description={t('form.callbackHint')}
        secrets={secrets}
        secretsSet={secretsSet}
        onSecretsChange={onSecretsChange}
        disabled={disabled}
      />
      <ConnectionSecretInput
        field='encodingAesKey'
        label={t('form.encodingAesKey')}
        description={t('form.callbackHint')}
        secrets={secrets}
        secretsSet={secretsSet}
        onSecretsChange={onSecretsChange}
        disabled={disabled}
      />
      <Field>
        <FieldLabel>{t('form.callbackUrl')}</FieldLabel>
        <FieldDescription>{t('form.callbackUrlHint')}</FieldDescription>
      </Field>
    </FieldGroup>
  );
}
