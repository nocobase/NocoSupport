import {
  type ConnectionFormProps,
  ConnectionRequiredMark,
  ConnectionSecretInput,
  ConnectionSetupSteps,
} from '@nocobase/app-plugin-connections/client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { Avatar, AvatarFallback, AvatarImage } from './ui/avatar.js';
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

import { DEVELOPER_CONSOLES, FEISHU_NS, groupAcronym } from '../constants.js';

const STEPS = [
  'create',
  'permissions',
  'credentials',
  'events',
  'save',
] as const;
const DOMAINS = ['feishu', 'lark'] as const;
type Domain = (typeof DOMAINS)[number];

interface FeishuGroupView {
  readonly id: string;
  readonly name: string;
  readonly avatar?: string | null;
}

// The groups the last test found the bot in; absent before a test has read them.
const groupsOf = (value: unknown): FeishuGroupView[] | undefined =>
  Array.isArray(value)
    ? value.filter((group: unknown): group is FeishuGroupView => {
        const { id, name } = (group ?? {}) as Record<string, unknown>;
        return typeof id === 'string' && typeof name === 'string';
      })
    : undefined;

const domainOf = (settings: Readonly<Record<string, unknown>>): Domain =>
  settings.domain === 'lark' ? 'lark' : 'feishu';

/** A Feishu connection's settings on the Connections page: the app, its secret, which of Feishu or Lark, and setup. */
export function FeishuConnectionForm({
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
  const { t, i18n } = useTranslation(FEISHU_NS);
  // Chinese and Japanese run a link straight on from the text; other languages put a space before it.
  const gap = /^(zh|ja)\b/u.test(i18n.language) ? null : ' ';
  const domain = domainOf(settings);
  const appId = typeof settings.appId === 'string' ? settings.appId : '';
  const appIdError = errors['settings.appId'];
  const groups = groupsOf(connection?.identity?.groups);
  return (
    <FieldGroup>
      <ConnectionSetupSteps defaultOpen={mode === 'create'}>
        <ol className='flex list-decimal flex-col gap-1 ps-5 text-sm text-muted-foreground'>
          {STEPS.map((step) => (
            <li key={step}>
              {t(`setup.${step}`)}
              {step === 'create' ? (
                <>
                  {gap}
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
      </ConnectionSetupSteps>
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
        <FieldLabel htmlFor='feishu-app-id'>
          {t('form.appId')}
          <ConnectionRequiredMark />
        </FieldLabel>
        <Input
          id='feishu-app-id'
          required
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
        required
        label={t('form.appSecret')}
        description={t('form.appSecretHint')}
        secrets={secrets}
        secretsSet={secretsSet}
        onSecretsChange={onSecretsChange}
        disabled={disabled}
      />
      <FieldDescription>{t('form.longConnectionHint')}</FieldDescription>
      {groups ? (
        // Where the bot is, as one block across the form's row.
        <Field className='col-span-full'>
          <FieldLabel>{t('form.groups')}</FieldLabel>
          {groups.length > 0 ? (
            <ul className='flex flex-wrap gap-2'>
              {groups.map((group) => (
                <li
                  key={group.id}
                  className='inline-flex h-8 max-w-full items-center gap-2 rounded-md border bg-background ps-1 pe-2.5 text-sm'
                >
                  <Avatar size='sm' className='rounded-md after:rounded-md'>
                    {group.avatar ? (
                      <AvatarImage
                        className='rounded-md'
                        src={group.avatar}
                        alt=''
                      />
                    ) : null}
                    <AvatarFallback className='rounded-md text-xs'>
                      {groupAcronym(group.name)}
                    </AvatarFallback>
                  </Avatar>
                  <span className='truncate'>{group.name}</span>
                </li>
              ))}
            </ul>
          ) : null}
          {/* With no list, one line says both what to do and when it updates. */}
          <FieldDescription>
            {t(groups.length > 0 ? 'form.groupsHint' : 'form.groupsNone')}
          </FieldDescription>
        </Field>
      ) : null}
    </FieldGroup>
  );
}
