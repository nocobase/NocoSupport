import {
  ConnectionSecretInput,
  type ConnectionFormProps,
} from '@nocobase/app-plugin-connections/client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useState } from 'react';

import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from './ui/field.js';
import { Input } from './ui/input.js';

import { DEVELOPER_PORTAL, DISCORD_NS, inviteUrl } from '../constants.js';

const ROLE_ID = /^\d{17,20}$/;
const STEPS = ['create', 'token', 'intent', 'save', 'invite'] as const;

const rolesOf = (settings: Readonly<Record<string, unknown>>): string[] =>
  Array.isArray(settings.staffRoleIds)
    ? settings.staffRoleIds.filter(
        (role): role is string => typeof role === 'string',
      )
    : [];

/** A Discord connection's settings on the Connections page: the bot token, the staff roles and how to set the bot up. */
export function DiscordConnectionForm({
  connection,
  settings,
  onSettingsChange,
  secrets,
  onSecretsChange,
  secretsSet,
  errors,
  disabled,
}: ConnectionFormProps): ReactElement {
  const { t } = useTranslation(DISCORD_NS);
  const [roles, setRoles] = useState(() => rolesOf(settings).join(', '));
  const typed = roles.split(/[\s,，]+/u).filter(Boolean);
  const invalid = typed.some((role) => !ROLE_ID.test(role));
  const serverError = Object.entries(errors).find(([path]) =>
    path.startsWith('settings.staffRoleIds'),
  )?.[1];
  const applicationId = connection?.identity?.applicationId;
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
                  href={DEVELOPER_PORTAL}
                  target='_blank'
                  rel='noreferrer'
                >
                  {t('setup.portal')}
                </a>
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
      <Field data-invalid={invalid || Boolean(serverError)}>
        <FieldLabel htmlFor='discord-staff-roles'>
          {t('form.staffRoles')}
        </FieldLabel>
        <Input
          id='discord-staff-roles'
          value={roles}
          disabled={disabled}
          aria-invalid={invalid || Boolean(serverError) ? true : undefined}
          onChange={(event) => {
            setRoles(event.target.value);
            onSettingsChange({
              ...settings,
              staffRoleIds: event.target.value
                .split(/[\s,，]+/u)
                .filter(Boolean),
            });
          }}
        />
        <FieldDescription>{t('form.staffRolesHint')}</FieldDescription>
        <FieldError
          errors={[
            invalid
              ? { message: t('form.staffRolesInvalid') }
              : serverError
                ? { message: serverError }
                : undefined,
          ]}
        />
      </Field>
      {typeof applicationId === 'string' && applicationId ? (
        <Field>
          <FieldLabel>{t('form.invite')}</FieldLabel>
          <a
            className='break-all text-sm text-primary underline-offset-4 hover:underline'
            href={inviteUrl(applicationId)}
            target='_blank'
            rel='noreferrer'
          >
            {inviteUrl(applicationId)}
          </a>
          <FieldDescription>{t('form.inviteHint')}</FieldDescription>
        </Field>
      ) : null}
    </FieldGroup>
  );
}
