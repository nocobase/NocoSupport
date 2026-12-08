import {
  ConnectionCopyField,
  type ConnectionFormProps,
  ConnectionSecretInput,
  ConnectionSetupSteps,
} from '@nocobase/app-plugin-connections/client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, type ReactNode, useState } from 'react';

import { Avatar, AvatarFallback, AvatarImage } from './ui/avatar.js';
import { Field, FieldError, FieldGroup, FieldLabel } from './ui/field.js';
import { Input } from './ui/input.js';

import {
  DEVELOPER_PORTAL,
  DISCORD_NS,
  inviteUrl,
  serverAcronym,
  serverIconUrl,
} from '../constants.js';

const ROLE_ID = /^\d{17,20}$/;

/**
 * The setup steps for what is switched on: chat needs the intent, notifications the channel permissions. The staff
 * roles step is optional: without them everyone counts as outside.
 */
function stepsFor(capabilities: readonly string[]): string[] {
  const chat = capabilities.includes('messaging');
  const notify = capabilities.includes('notifications');
  return [
    'create',
    ...(chat ? ['intent'] : []),
    'roles',
    'save',
    'invite',
    ...(notify ? ['notifications'] : []),
  ];
}

/** A step's text with the words that name a page made a link to it, or the link after the text when they are not in it. */
function withLink(text: string, words: string, link: ReactElement): ReactNode {
  const at = text.indexOf(words);
  if (at < 0)
    return (
      <>
        {text} {link}
      </>
    );
  return (
    <>
      {text.slice(0, at)}
      {link}
      {text.slice(at + words.length)}
    </>
  );
}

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

/**
 * A Discord connection's settings on the Connections page: the bot token, the staff roles and how to set the bot up
 * for what is switched on.
 */
export function DiscordConnectionForm({
  mode,
  connection,
  settings,
  onSettingsChange,
  secrets,
  onSecretsChange,
  secretsSet,
  capabilities,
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
  const servers = serversOf(connection?.identity?.servers);
  const invite =
    typeof applicationId === 'string' && applicationId
      ? inviteUrl(applicationId, capabilities)
      : null;
  return (
    <FieldGroup>
      <ConnectionSetupSteps defaultOpen={mode === 'create'}>
        <ol className='flex list-decimal flex-col gap-1 ps-5 text-sm text-muted-foreground'>
          {stepsFor(capabilities).map((step) => (
            <li key={step}>
              {step === 'create'
                ? withLink(
                    t('setup.create'),
                    t('setup.portal'),
                    <a
                      className='text-primary underline-offset-4 hover:underline'
                      href={DEVELOPER_PORTAL}
                      target='_blank'
                      rel='noreferrer'
                    >
                      {t('setup.portal')}
                    </a>,
                  )
                : t(`setup.${step}`)}
            </li>
          ))}
        </ol>
      </ConnectionSetupSteps>
      <ConnectionSecretInput
        field='botToken'
        label={t('form.botToken')}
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
          <FieldLabel>
            {t(servers ? 'form.servers' : 'form.invite')}
            {servers && servers.length > 0 ? (
              <span className='font-normal text-muted-foreground tabular-nums'>
                {servers.length}
              </span>
            ) : null}
          </FieldLabel>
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
        </Field>
      ) : null}
    </FieldGroup>
  );
}
