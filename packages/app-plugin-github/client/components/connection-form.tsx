import {
  type ConnectionFormProps,
  ConnectionSecretInput,
  ConnectionSetupSteps,
  ConnectionWebhookSection,
} from '@nocobase/app-plugin-connections/client';
import { useTranslation } from '@nocobase/i18n/client';
import { BookIcon, ChevronRightIcon, LockIcon } from 'lucide-react';
import type { ReactElement } from 'react';

import { Field, FieldDescription, FieldGroup, FieldLabel } from './ui/field.js';

import { GITHUB_NS, GITHUB_TOKENS_PAGE } from '../constants.js';

/** The token permission each capability needs, in the order GitHub's token settings list them; Metadata comes with any. */
const PERMISSIONS = ['issues', 'pullRequests', 'code'] as const;
/** The webhook event each capability needs, as GitHub names it in the webhook's settings. */
const EVENTS: Readonly<Record<string, string>> = {
  issues: 'Issues',
  pullRequests: 'Pull requests',
};

/** Where a step's sentence places a link, split out after translating; no translation contains it. */
const PAGE_MARK = '\u0000';

interface GithubRepositoryView {
  readonly fullName: string;
  readonly private?: boolean;
}

// The repositories the last test found the token reaching; absent before a test has read them.
const repositoriesOf = (value: unknown): GithubRepositoryView[] | undefined =>
  Array.isArray(value)
    ? value.filter(
        (repository: unknown): repository is GithubRepositoryView =>
          typeof (repository as { fullName?: unknown } | null)?.fullName ===
          'string',
      )
    : undefined;

/** The repositories grouped by account, the account with the most first, each account's names A to Z. */
function byOwner(
  repositories: readonly GithubRepositoryView[],
): [string, GithubRepositoryView[]][] {
  const groups = new Map<string, GithubRepositoryView[]>();
  for (const repository of repositories) {
    const owner = repository.fullName.split('/')[0] ?? '';
    groups.set(owner, [...(groups.get(owner) ?? []), repository]);
  }
  return [...groups.entries()]
    .map(([owner, names]): [string, GithubRepositoryView[]] => [
      owner,
      names.sort((a, b) => a.fullName.localeCompare(b.fullName)),
    ])
    .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
}

/** A GitHub connection's settings on the Connections page: the token, the webhook's secret, and how to set them up. */
export function GithubConnectionForm({
  mode,
  connection,
  secrets,
  onSecretsChange,
  secretsSet,
  capabilities,
  disabled,
}: ConnectionFormProps): ReactElement {
  const { t } = useTranslation(GITHUB_NS);
  const repositories = repositoriesOf(connection?.identity?.repositories);
  // The setup follows what is switched on: the token's permissions, and a webhook only for issues or pull requests.
  const permissions = [
    ...PERMISSIONS.filter((id) => capabilities.includes(id)).map((id) =>
      t(`setup.permissions.${id}`),
    ),
    t('setup.permissions.metadata'),
  ].join(t('setup.permissionsSeparator'));
  const subscribed = Object.keys(EVENTS)
    .filter((id) => capabilities.includes(id))
    .map((id) => EVENTS[id]);
  const takesWebhook = subscribed.length > 0;
  // Comments come in one event for issues and pull requests alike, kept with the issue they are on.
  const events = takesWebhook ? [...subscribed, 'Issue comments'] : [];
  // Entering the token and saving are part of the steps they follow: the form's own fields and Save button.
  const steps = takesWebhook
    ? (['token', 'webhook'] as const)
    : (['token'] as const);
  return (
    <FieldGroup>
      <ConnectionSetupSteps defaultOpen={mode === 'create'}>
        <ol className='flex list-decimal flex-col gap-1 ps-5 text-sm text-muted-foreground'>
          {steps.map((step) => {
            const text = t(`setup.${step}`, {
              endpoint: connection
                ? `/api/connections/${connection.id}/webhook`
                : t('setup.endpointLater'),
              permissions,
              // Listed as the permissions are, with the language's own separator: a list format's "和" runs
              // straight into the English event names.
              events: events.join(t('setup.permissionsSeparator')),
              page: PAGE_MARK,
            });
            // The token step names GitHub's token settings where its sentence reads them, as a link.
            const [before, after] = text.split(PAGE_MARK);
            return (
              <li key={step}>
                {before}
                {after === undefined ? null : (
                  <>
                    <a
                      className='text-primary underline-offset-4 hover:underline'
                      href={GITHUB_TOKENS_PAGE}
                      target='_blank'
                      rel='noreferrer'
                    >
                      {t('setup.tokensPage')}
                    </a>
                    {after}
                  </>
                )}
              </li>
            );
          })}
        </ol>
      </ConnectionSetupSteps>
      <ConnectionSecretInput
        field='token'
        required
        label={t('form.token')}
        secrets={secrets}
        secretsSet={secretsSet}
        onSecretsChange={onSecretsChange}
        disabled={disabled}
      />
      {repositories ? (
        // What the token reaches, as one block across the form's row, folded: a token may reach a hundred repositories.
        <Field className='col-span-full'>
          {repositories.length > 0 ? (
            <details className='group/repositories'>
              <summary className='flex w-fit cursor-pointer list-none items-center gap-1 rounded-sm text-sm font-medium outline-none select-none focus-visible:ring-[3px] focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden'>
                <ChevronRightIcon
                  aria-hidden
                  className='size-4 text-muted-foreground transition-transform group-open/repositories:rotate-90'
                />
                {t('form.repositories')}
                <span className='font-normal text-muted-foreground tabular-nums'>
                  {repositories.length}
                </span>
              </summary>
              {/* By account, the largest first, names A to Z; a long list scrolls inside its box. */}
              <div className='mt-2 flex max-h-80 flex-col gap-3 overflow-y-auto rounded-md border p-3'>
                {byOwner(repositories).map(([owner, names]) => (
                  <section key={owner} className='flex flex-col gap-1.5'>
                    <h4 className='text-xs font-medium text-muted-foreground'>
                      {owner}{' '}
                      <span className='font-normal tabular-nums'>
                        {names.length}
                      </span>
                    </h4>
                    <ul className='grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'>
                      {names.map((repository) => {
                        // GitHub marks a private repository with a lock.
                        const Mark = repository.private ? LockIcon : BookIcon;
                        const name = repository.fullName.slice(
                          owner.length + 1,
                        );
                        return (
                          <li
                            key={repository.fullName}
                            title={repository.fullName}
                            className='flex min-w-0 items-center gap-1.5 text-sm'
                          >
                            <Mark
                              aria-hidden
                              className='size-3.5 shrink-0 text-muted-foreground'
                            />
                            <span className='truncate'>{name}</span>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                ))}
              </div>
            </details>
          ) : (
            <FieldLabel>{t('form.repositories')}</FieldLabel>
          )}
          {/* With no list, one line says both what to do and when it updates. */}
          <FieldDescription>
            {t(
              repositories.length > 0
                ? 'form.repositoriesHint'
                : 'form.repositoriesNone',
            )}
          </FieldDescription>
        </Field>
      ) : null}
      {/* The webhook's address and the secrets it is signed with, as one section; only issues and pull requests need it. */}
      {takesWebhook ? (
        <ConnectionWebhookSection
          connection={connection}
          description={t('form.webhook')}
          className='col-span-full'
        >
          <ConnectionSecretInput
            field='webhookSecret'
            generate
            label={t('form.webhookSecret')}
            secrets={secrets}
            secretsSet={secretsSet}
            onSecretsChange={onSecretsChange}
            disabled={disabled}
          />
        </ConnectionWebhookSection>
      ) : null}
    </FieldGroup>
  );
}
