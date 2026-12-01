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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from './ui/select.js';

import { DEVELOPER_CONSOLES, FEISHU_NS } from '../constants.js';

const STEPS = [
  'create',
  'permissions',
  'credentials',
  'events',
  'save',
] as const;
const DOMAINS = ['feishu', 'lark'] as const;
type Domain = (typeof DOMAINS)[number];

const domainOf = (settings: Readonly<Record<string, unknown>>): Domain =>
  settings.domain === 'lark' ? 'lark' : 'feishu';

/** A Feishu connection's settings on the Connections page: the app, its secret, which of Feishu or Lark, and setup. */
export function FeishuConnectionForm({
  settings,
  onSettingsChange,
  secrets,
  onSecretsChange,
  secretsSet,
  errors,
  disabled,
}: ConnectionFormProps): ReactElement {
  const { t } = useTranslation(FEISHU_NS);
  const domain = domainOf(settings);
  const appId = typeof settings.appId === 'string' ? settings.appId : '';
  const appIdError = errors['settings.appId'];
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
                  href={DEVELOPER_CONSOLES[domain]}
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
      <Field>
        <FieldLabel htmlFor='feishu-domain'>{t('form.domain')}</FieldLabel>
        <Select
          value={domain}
          disabled={disabled}
          onValueChange={(value) =>
            onSettingsChange({ ...settings, domain: value })
          }
        >
          <SelectTrigger id='feishu-domain'>
            <SelectValue>
              {(value: Domain) => t(`form.domains.${value}`)}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            {DOMAINS.map((option) => (
              <SelectItem key={option} value={option}>
                {t(`form.domains.${option}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <Field data-invalid={Boolean(appIdError)}>
        <FieldLabel htmlFor='feishu-app-id'>{t('form.appId')}</FieldLabel>
        <Input
          id='feishu-app-id'
          value={appId}
          disabled={disabled}
          placeholder='cli_…'
          aria-invalid={appIdError ? true : undefined}
          onChange={(event) =>
            onSettingsChange({ ...settings, appId: event.target.value.trim() })
          }
        />
        <FieldError
          errors={[appIdError ? { message: appIdError } : undefined]}
        />
      </Field>
      <ConnectionSecretInput
        field='appSecret'
        label={t('form.appSecret')}
        description={t('form.appSecretHint')}
        secrets={secrets}
        secretsSet={secretsSet}
        onSecretsChange={onSecretsChange}
        disabled={disabled}
      />
      <FieldDescription>{t('form.longConnectionHint')}</FieldDescription>
    </FieldGroup>
  );
}
