import {
  type ConnectionFormProps,
  ConnectionSecretInput,
  ConnectionSetupSteps,
} from '@nocobase/app-plugin-connections/client';
import { useTranslation } from '@nocobase/i18n/client';
import { HashIcon, LockIcon } from 'lucide-react';
import type { ReactElement } from 'react';

import { Field, FieldGroup, FieldLabel } from './ui/field.js';

import { SLACK_APPS_PAGE, SLACK_MANIFEST, SLACK_NS } from '../constants.js';

const STEPS = ['create', 'appToken', 'install', 'save', 'invite'] as const;

interface SlackChannelView {
  readonly id: string;
  readonly name: string;
  readonly private?: boolean;
}

// The channels the last test found the bot in; absent before a test has read them.
const channelsOf = (value: unknown): SlackChannelView[] | undefined =>
  Array.isArray(value)
    ? value.filter((channel: unknown): channel is SlackChannelView => {
        const { id, name } = (channel ?? {}) as Record<string, unknown>;
        return typeof id === 'string' && typeof name === 'string';
      })
    : undefined;

/** A Slack connection's settings on the Connections page: the bot and app-level tokens and how to set the app up. */
export function SlackConnectionForm({
  mode,
  connection,
  secrets,
  onSecretsChange,
  secretsSet,
  disabled,
}: ConnectionFormProps): ReactElement {
  const { t, i18n } = useTranslation(SLACK_NS);
  // Chinese and Japanese run a link straight on from the text; other languages put a space before it.
  const gap = /^(zh|ja)\b/u.test(i18n.language) ? null : ' ';
  const channels = channelsOf(connection?.identity?.channels);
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
      </ConnectionSetupSteps>
      <ConnectionSecretInput
        field='botToken'
        required
        label={t('form.botToken')}
        secrets={secrets}
        secretsSet={secretsSet}
        onSecretsChange={onSecretsChange}
        disabled={disabled}
      />
      <ConnectionSecretInput
        field='appToken'
        required
        label={t('form.appToken')}
        secrets={secrets}
        secretsSet={secretsSet}
        onSecretsChange={onSecretsChange}
        disabled={disabled}
      />
      {channels ? (
        // Where the bot is, as one block across the form's row.
        <Field className='col-span-full'>
          <FieldLabel>
            {t('form.channels')}
            {channels.length > 0 ? (
              <span className='font-normal text-muted-foreground tabular-nums'>
                {channels.length}
              </span>
            ) : null}
          </FieldLabel>
          {channels.length > 0 ? (
            <ul className='flex flex-wrap gap-2'>
              {channels.map((channel) => {
                // Slack marks a private channel with a lock, any other with `#`.
                const Mark = channel.private ? LockIcon : HashIcon;
                return (
                  <li
                    key={channel.id}
                    className='inline-flex h-8 max-w-full items-center gap-1.5 rounded-md border bg-background px-2.5 text-sm'
                  >
                    <Mark
                      aria-hidden
                      className='size-3.5 shrink-0 text-muted-foreground'
                    />
                    <span className='truncate'>{channel.name}</span>
                  </li>
                );
              })}
            </ul>
          ) : null}
          {channels.length === 0 ? (
            <p className='text-sm text-muted-foreground'>
              {t('form.channelsNone')}
            </p>
          ) : null}
        </Field>
      ) : null}
    </FieldGroup>
  );
}
