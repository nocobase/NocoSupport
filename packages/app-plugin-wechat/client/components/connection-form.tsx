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

import { ADMIN_CONSOLE, WECHAT_NS } from '../constants.js';

const STEPS = ['api', 'corpId', 'secret', 'callback', 'ip'] as const;

/**
 * A WeCom connection's settings on the Connections page: the enterprise ID, the app's secret, the callback's token and
 * key, and how to set the app up.
 */
export function WechatConnectionForm({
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
  const { t, i18n } = useTranslation(WECHAT_NS);
  // Chinese and Japanese run a link straight on from the text; other languages put a space before it.
  const gap = /^(zh|ja)\b/u.test(i18n.language) ? null : ' ';
  const corpId = typeof settings.corpId === 'string' ? settings.corpId : '';
  const corpError = errors['settings.corpId'];
  return (
    <FieldGroup>
      <ConnectionSetupSteps defaultOpen={mode === 'create'}>
        <ol className='flex list-decimal flex-col gap-1 ps-5 text-sm text-muted-foreground'>
          {STEPS.map((step) => (
            <li key={step}>
              {t(`setup.${step}`)}
              {step === 'api' ? (
                <>
                  {gap}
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
      </ConnectionSetupSteps>
      <Field data-invalid={Boolean(corpError)}>
        <FieldLabel htmlFor='wechat-corp-id'>
          {t('form.corpId')}
          <ConnectionRequiredMark />
        </FieldLabel>
        <Input
          id='wechat-corp-id'
          required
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
        required
        label={t('form.appSecret')}
        description={t('form.secretHint')}
        secrets={secrets}
        secretsSet={secretsSet}
        onSecretsChange={onSecretsChange}
        disabled={disabled}
      />
      {/* The webhook's address and the secrets it is signed with, as one section. */}
      <ConnectionWebhookSection
        connection={connection}
        className='col-span-full'
      >
        <ConnectionSecretInput
          field='callbackToken'
          required
          label={t('form.callbackToken')}
          description={t('form.callbackHint')}
          secrets={secrets}
          secretsSet={secretsSet}
          onSecretsChange={onSecretsChange}
          disabled={disabled}
        />
        <ConnectionSecretInput
          field='encodingAesKey'
          required
          label={t('form.encodingAesKey')}
          description={t('form.callbackHint')}
          secrets={secrets}
          secretsSet={secretsSet}
          onSecretsChange={onSecretsChange}
          disabled={disabled}
        />
        {/* WeCom also checks its callback address with a GET, which this address does not answer. */}
        <FieldDescription className='md:col-span-2'>
          {t('form.callbackUrlHint')}
        </FieldDescription>
      </ConnectionWebhookSection>
    </FieldGroup>
  );
}
