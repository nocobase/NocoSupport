// The Agent reading tab on the GitHub connection's page (System settings › Connections › a connection): the repositories
// the ticket assistant and bug investigations may read through the connection's token. The Connections page's cards
// open the connection's page rather than Support's GitHub page (`/settings/integrations/github`), so without this tab
// the list could only be reached by typing that address.
//
// Support follows one GitHub connection, its own (`supportGithubConnections`, whose id is the connection's), so the tab
// shows only on that connection's page. Reading and saving follow the `support.github` settings item, as on Support's
// page; saving here sends only the list (`PUT /supportGithub/agentRepos`), leaving the token and default repository.

import { useApiClient, useToaster } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import type { ConnectionTabProps } from '@nocobase/app-plugin-connections/client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useState } from 'react';

import { Button } from '#components/ui/button';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '#components/ui/field';
import { Spinner } from '#components/ui/spinner';
import { useListData } from '#hooks/use-list-data';

import {
  reasonOf,
  refusalDetail,
  refusedRepo,
  statusOf,
  violatedFields,
} from '../pages/support/errors.js';
import { AgentReposField } from '../pages/support/github/agent-repos-field.js';
import {
  type AgentRepo,
  withTyped,
} from '../pages/support/github/agent-repos.js';
import { useRepoOptions } from '../pages/support/github/repo-options.js';
import { LoadError } from '../pages/support/load-error.js';
import { TableSkeleton } from '../pages/support/skeletons.js';

interface SupportGithub {
  readonly configured: boolean;
  readonly connectionId: string;
  readonly agentRepos: readonly AgentRepo[];
}

export function ConnectionAgentReposTab({
  connection,
}: ConnectionTabProps): ReactElement | null {
  const item = { type: 'settings', id: 'support.github' };
  const read = useCan({ resource: item, action: 'read' });
  const update = useCan({ resource: item, action: 'update' });
  if (connection.platform !== 'github' || !read.can) return null;
  return (
    <AgentReposSection connectionId={connection.id} editable={update.can} />
  );
}

function AgentReposSection({
  connectionId,
  editable,
}: {
  readonly connectionId: string;
  readonly editable: boolean;
}): ReactElement | null {
  const request = useListData<{ data: SupportGithub }>('supportGithub');
  if (request.error)
    return <LoadError error={request.error} onRetry={request.reload} />;
  if (!request.data) return <TableSkeleton />;
  // Another GitHub connection than the one Support follows: the agents do not read through it.
  if (request.data.data.connectionId !== connectionId) return null;
  return <AgentReposForm saved={request.data.data} editable={editable} />;
}

// The form keeps what the save answered, as GitHub spells it; nothing else on the page shows the list to reload.
function AgentReposForm({
  saved,
  editable,
}: {
  readonly saved: SupportGithub;
  readonly editable: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const [agentRepos, setAgentRepos] = useState(saved.agentRepos);
  const [adding, setAdding] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const options = useRepoOptions('', editable && saved.configured);
  // A refusal with what GitHub itself said, such as an organization's rule on personal tokens, which says what to do.
  const withGithubWords = (message: string, failure: unknown): string => {
    const detail = refusalDetail(failure);
    return detail
      ? `${message} ${t('github.githubSaid', { detail })}`
      : message;
  };

  async function save(): Promise<void> {
    setError(undefined);
    setBusy(true);
    try {
      const answer = await api.request<{ data: readonly AgentRepo[] }>({
        path: 'supportGithub/agentRepos',
        method: 'PUT',
        json: {
          agentRepos: withTyped(agentRepos, adding).map(
            (repo) => repo.fullName,
          ),
        },
      });
      // As GitHub spells them, which may differ from what was typed.
      setAgentRepos(answer.data);
      setAdding('');
      toaster.show({ type: 'success', title: t('github.saved') });
    } catch (failure: unknown) {
      const reason = reasonOf(failure);
      if (reason === 'GITHUB_AGENT_REPO_NOT_FOUND')
        setError(t('github.agentRepoNotFound', { name: refusedRepo(failure) }));
      else if (reason === 'GITHUB_AGENT_REPO_FORBIDDEN')
        setError(
          withGithubWords(
            t('github.agentRepoForbidden', { name: refusedRepo(failure) }),
            failure,
          ),
        );
      else if (reason === 'GITHUB_RATE_LIMITED')
        setError(t('github.rateLimited'));
      else if (reason === 'GITHUB_NOT_CONNECTED')
        setError(t('github.notConnected'));
      else if (violatedFields(failure).includes('agentRepos'))
        setError(t('github.repoInvalid'));
      else
        setError(
          statusOf(failure) === 403
            ? t('support.saveError.forbidden')
            : t('supportEdit.saveFailed'),
        );
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!busy) void save();
      }}
    >
      <FieldGroup>
        <Field data-invalid={Boolean(error)}>
          <FieldLabel htmlFor='connection-agent-repos'>
            {t('github.agentRepos')}
          </FieldLabel>
          <FieldDescription>{t('github.agentReposHint')}</FieldDescription>
          <AgentReposField
            id='connection-agent-repos'
            disabled={!editable}
            invalid={Boolean(error)}
            value={agentRepos}
            options={options}
            adding={adding}
            onAddingChange={(value) => {
              setAdding(value);
              setError(undefined);
            }}
            onChange={(value) => {
              setAgentRepos(value);
              setError(undefined);
            }}
          />
          {error ? <FieldError errors={[{ message: error }]} /> : null}
        </Field>
        {editable ? (
          <div>
            <Button type='submit' disabled={busy}>
              {busy ? <Spinner data-icon='inline-start' /> : null}
              {t('actions.save')}
            </Button>
          </div>
        ) : null}
      </FieldGroup>
    </form>
  );
}
