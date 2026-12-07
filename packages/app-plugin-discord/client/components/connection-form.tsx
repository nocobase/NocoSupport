import {
  ConnectionCopyField,
  type ConnectionFormProps,
  ConnectionSecretInput,
  ConnectionSetupSteps,
} from '@nocobase/app-plugin-connections/client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useState } from 'react';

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
  DEVELOPER_PORTAL,
  DISCORD_NS,
  inviteUrl,
  serverAcronym,
  serverIconUrl,
} from '../constants.js';

const ROLE_ID = /^\d{17,20}$/;
const STEPS = [
  'create',
  'token',
  'intent',
  'save',
  'invite',
  'roleId',
] as const;

const rolesOf = (settings: Readonly<Record<string, unknown>>): string[] =>
  Array.isArray(settings.staffRoleIds)
    ? settings.staffRoleIds.filter(
        (role): role is string => typeof role === 'string',
      )
    : [];

interface DiscordServerView {
  readonly id: string;
  readonly name: string;
  /** Absent on servers read before icons were. */
  readonly icon?: string | null;
}

// The servers the last test found the bot in; absent before a test has read them.
const serversOf = (value: unknown): DiscordServerView[] | undefined =>
  Array.isArray(value)
    ? value.filter(
        (server: unknown): server is { id: string; name: string } => {
          const { id, name } = (server ?? {}) as Record<string, unknown>;
          return typeof id === 'string' && typeof name === 'string';
        },
      )
    : undefined;

/** A Discord connection's settings on the Connections page: the bot token, the staff roles and how to set the bot up. */
export function DiscordConnectionForm({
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
  const { t, i18n } = useTranslation(DISCORD_NS);
  // Chinese and Japanese run a link straight on from the text; other languages put a space before it.
  const gap = /^(zh|ja)\b/u.test(i18n.language) ? null : ' ';
  const [roles, setRoles] = useState(() => rolesOf(settings).join(', '));
  const typed = roles.split(/[\s,，]+/u).filter(Boolean);
  const invalid = typed.some((role) => !ROLE_ID.test(role));
  const serverError = Object.entries(errors).find(([path]) =>
    path.startsWith('settings.staffRoleIds'),
  )?.[1];
  const applicationId = connection?.identity?.applicationId;
  const servers = serversOf(connection?.identity?.servers);
  const invite =
    typeof applicationId === 'string' && applicationId
      ? inviteUrl(applicationId)
      : null;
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
      </ConnectionSetupSteps>
      <ConnectionSecretInput
        field='botToken'
        label={t('form.botToken')}
        description={t('form.botTokenHint')}
        secrets={secrets}
        secretsSet={secretsSet}
        onSecretsChange={onSecretsChange}
        disabled={disabled}
        required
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
      {servers || invite ? (
        // Where the bot is and how to add it somewhere else, as one block across the form's row so the link shows whole.
        <Field className='col-span-full'>
          <FieldLabel>{t(servers ? 'form.servers' : 'form.invite')}</FieldLabel>
          {servers ? (
            servers.length > 0 ? (
              <ul className='flex flex-wrap gap-2'>
                {servers.map((server) => (
                  <li
                    key={server.id}
                    // Outlined, so the servers read apart from the muted invite link beneath them.
                    className='inline-flex h-8 max-w-full items-center gap-2 rounded-md border bg-background ps-1 pe-2.5 text-sm'
                  >
                    <Avatar size='sm' className='rounded-md after:rounded-md'>
                      {server.icon ? (
                        <AvatarImage
                          className='rounded-md'
                          src={serverIconUrl(server.id, server.icon)}
                          alt=''
                        />
                      ) : null}
                      <AvatarFallback className='rounded-md text-xs'>
                        {serverAcronym(server.name)}
                      </AvatarFallback>
                    </Avatar>
                    <span className='truncate'>{server.name}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className='text-sm text-muted-foreground'>
                {t('form.serversNone')}
              </p>
            )
          ) : null}
          {invite ? (
            <ConnectionCopyField
              value={invite}
              label={t('form.invite')}
              openable
            />
          ) : null}
          <FieldDescription>
            {t(servers ? 'form.serversHint' : 'form.inviteHint')}
          </FieldDescription>
        </Field>
      ) : null}
    </FieldGroup>
  );
}
