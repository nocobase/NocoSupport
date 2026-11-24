import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { Github, Globe } from 'lucide-react';
import type { ComponentType, ReactElement, ReactNode } from 'react';
import { Link } from 'react-router';

import { StatusBadge } from '#components/status-badge';
import { Button } from '#components/ui/button';
import { Card } from '#components/ui/card';
import { SentenceGap } from '#components/sentence-gap';
import { useListData } from '#hooks/use-list-data';

import type {
  AgentSourceAccess,
  TaskIntegrationAccess,
} from '../connections/access.js';
import { connectionCards } from '../connections/layout.js';
import { IntegrationTile } from './integration-tile.js';
import { JiraColorMark, LinearMark, NocoStudioMark } from './marks.js';

/** Whether an integration is in use, beside its name; nothing until that is known. */
type IntegrationStatus = 'connected' | 'off' | 'error' | 'notConfigured';

const STATUS_TONE = {
  connected: 'success',
  off: 'neutral',
  error: 'warning',
  notConfigured: 'neutral',
} as const satisfies Record<IntegrationStatus, string>;

/** Every integration's card, as a channel's is on Channels: mark, name and badge, then what it does and how it stands. */
function CardFrame({
  icon: Icon,
  name,
  badge,
  children,
}: {
  readonly icon: ComponentType<{ className?: string }>;
  readonly name: string;
  readonly badge: ReactNode;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <li>
      <Card className='h-full gap-3 px-4'>
        <div className='flex items-center gap-3'>
          <IntegrationTile icon={Icon} />
          <span className='min-w-0 truncate font-medium'>{name}</span>
          <span className='ml-auto shrink-0'>{badge}</span>
        </div>
        {children}
      </Card>
    </li>
  );
}

/** One that works: how it stands, and a button to its page. */
function IntegrationCard({
  icon,
  name,
  to,
  editable,
  status,
  description,
  summary,
  failed,
  onRetry,
}: {
  readonly icon: ComponentType<{ className?: string }>;
  readonly name: string;
  readonly to: string;
  /** Read-only viewers may look but set nothing up. */
  readonly editable: boolean;
  readonly status: IntegrationStatus | undefined;
  readonly description: string;
  /** How it stands, when there is something to say. */
  readonly summary: string | null;
  readonly failed: boolean;
  readonly onRetry: () => void;
}): ReactElement {
  const { t } = useTranslation();
  // Until it is known to be missing, the integration is not offered as one to start on.
  let action = t('integrations.manage');
  if (!editable) action = t('integrations.view');
  else if (status === 'notConfigured') action = t('integrations.setUp');
  return (
    <CardFrame
      icon={icon}
      name={name}
      badge={
        status && !failed ? (
          <StatusBadge tone={STATUS_TONE[status]} size='sm'>
            {t(`integrations.status.${status}`)}
          </StatusBadge>
        ) : null
      }
    >
      <p className='text-sm text-muted-foreground'>
        {description}
        {failed ? (
          <>
            <SentenceGap />
            <span className='text-destructive'>{t('integrations.failed')}</span>
            <SentenceGap />
            <Button type='button' variant='ghost' size='xs' onClick={onRetry}>
              {t('status.retry')}
            </Button>
          </>
        ) : summary ? (
          <span> {summary}</span>
        ) : null}
      </p>
      <Button
        variant='outline'
        className='mt-auto w-full'
        nativeButton={false}
        // Every card has one: the name tells them apart to a screen reader.
        aria-label={`${action} ${name}`}
        render={<Link to={to} />}
      >
        {action}
      </Button>
    </CardFrame>
  );
}

interface GithubApp {
  readonly configured: boolean;
  readonly enabled: boolean;
  readonly login: string | null;
  readonly lastError: string | null;
}

function GithubIntegration(): ReactElement {
  const { t } = useTranslation();
  const editable = useCan({
    resource: { type: 'settings', id: 'support.github' },
    action: 'update',
  }).can;
  const request = useListData<{ data: GithubApp }>('supportGithub');
  const app = request.data?.data;
  let status: IntegrationStatus | undefined;
  if (app)
    status = !app.configured
      ? 'notConfigured'
      : !app.enabled
        ? 'off'
        : app.lastError
          ? 'error'
          : 'connected';
  return (
    <IntegrationCard
      icon={Github}
      name={t('navigation.github')}
      to='/settings/integrations/github'
      editable={editable}
      status={status}
      description={t('integrations.github.description')}
      summary={
        app?.configured && app.login
          ? t('integrations.github.summary', { name: app.login })
          : null
      }
      failed={Boolean(request.error) && !app}
      onRetry={request.reload}
    />
  );
}

function LinearIntegration(): ReactElement {
  const { t } = useTranslation();
  const editable = useCan({
    resource: { type: 'settings', id: 'support.linear' },
    action: 'update',
  }).can;
  const request = useListData<{ data: GithubApp }>('supportLinear');
  const app = request.data?.data;
  let status: IntegrationStatus | undefined;
  if (app)
    status = !app.configured
      ? 'notConfigured'
      : !app.enabled
        ? 'off'
        : app.lastError
          ? 'error'
          : 'connected';
  return (
    <IntegrationCard
      icon={LinearMark}
      name={t('integrations.linear.name')}
      to='/settings/integrations/linear'
      editable={editable}
      status={status}
      description={t('integrations.linear.description')}
      summary={
        app?.configured && app.login
          ? t('integrations.linear.summary', { name: app.login })
          : null
      }
      failed={Boolean(request.error) && !app}
      onRetry={request.reload}
    />
  );
}

function JiraIntegration(): ReactElement {
  const { t } = useTranslation();
  const editable = useCan({
    resource: { type: 'settings', id: 'support.jira' },
    action: 'update',
  }).can;
  const request = useListData<{ data: GithubApp }>('supportJira');
  const app = request.data?.data;
  let status: IntegrationStatus | undefined;
  if (app)
    status = !app.configured
      ? 'notConfigured'
      : !app.enabled
        ? 'off'
        : app.lastError
          ? 'error'
          : 'connected';
  return (
    <IntegrationCard
      icon={JiraColorMark}
      name={t('integrations.jira.name')}
      to='/settings/integrations/jira'
      editable={editable}
      status={status}
      description={t('integrations.jira.description')}
      summary={
        app?.configured && app.login
          ? t('integrations.jira.summary', { name: app.login })
          : null
      }
      failed={Boolean(request.error) && !app}
      onRetry={request.reload}
    />
  );
}

function StudioIntegration(): ReactElement {
  const { t } = useTranslation();
  const editable = useCan({
    resource: { type: 'settings', id: 'support.studio' },
    action: 'update',
  }).can;
  const request = useListData<{ data: GithubApp }>('supportStudio');
  const app = request.data?.data;
  let status: IntegrationStatus | undefined;
  if (app)
    status = !app.configured
      ? 'notConfigured'
      : !app.enabled
        ? 'off'
        : app.lastError
          ? 'error'
          : 'connected';
  return (
    <IntegrationCard
      icon={NocoStudioMark}
      name={t('integrations.studio.name')}
      to='/settings/integrations/studio'
      editable={editable}
      status={status}
      description={t('integrations.studio.description')}
      summary={
        app?.configured && app.login
          ? t('integrations.studio.summary', { name: app.login })
          : null
      }
      failed={Boolean(request.error) && !app}
      onRetry={request.reload}
    />
  );
}

/**
 * The tasks group of the Connections page (`/settings/connections`): the systems whose items a task can follow. It
 * holds no setting of its own: each card says how its integration stands and opens its page, under that page's own
 * permission.
 */
export function TaskIntegrationsSection({
  access,
}: {
  readonly access: TaskIntegrationAccess;
}): ReactElement {
  const { can } = access;
  return (
    <ul className={connectionCards}>
      {can.github ? <GithubIntegration /> : null}
      {can.linear ? <LinearIntegration /> : null}
      {can.jira ? <JiraIntegration /> : null}
      {can.studio ? <StudioIntegration /> : null}
    </ul>
  );
}

/**
 * A count that says the source is in use, or that nothing is chosen yet; nothing until it is known. The words for a
 * count are asked for only once there is one: a plural has no form for a number not yet read.
 */
function CountBadge({
  count,
  some,
  none,
}: {
  readonly count: number | undefined;
  readonly some: (count: number) => string;
  readonly none: string;
}): ReactElement | null {
  if (count === undefined) return null;
  return (
    <StatusBadge tone={count > 0 ? 'success' : 'neutral'} size='sm'>
      {count > 0 ? some(count) : none}
    </StatusBadge>
  );
}

/**
 * GitHub as the agents read it: the same connection tasks use, shown again here for its other purpose, with how many
 * repositories the agents may read. It opens the same page, at the part that chooses them.
 */
function GithubAgentSource(): ReactElement {
  const { t } = useTranslation();
  const editable = useCan({
    resource: { type: 'settings', id: 'support.github' },
    action: 'update',
  }).can;
  const request = useListData<{
    data: GithubApp & { readonly agentRepos?: readonly unknown[] };
  }>('supportGithub');
  const app = request.data?.data;
  const count = app ? (app.agentRepos?.length ?? 0) : undefined;
  const failed = Boolean(request.error) && !app;
  let action = t('integrations.manage');
  if (!editable) action = t('integrations.view');
  else if (count === 0) action = t('integrations.setUp');
  const name = t('navigation.github');
  return (
    <CardFrame
      icon={Github}
      name={name}
      badge={
        failed ? null : (
          <CountBadge
            count={count}
            some={(n) => t('connections.agentRead.github.repos', { count: n })}
            none={t('connections.agentRead.github.none')}
          />
        )
      }
    >
      <p className='text-sm text-muted-foreground'>
        {t('connections.agentRead.github.description')}
        {failed ? (
          <>
            <SentenceGap />
            <span className='text-destructive'>{t('integrations.failed')}</span>
            <SentenceGap />
            <Button
              type='button'
              variant='ghost'
              size='xs'
              onClick={request.reload}
            >
              {t('status.retry')}
            </Button>
          </>
        ) : null}
      </p>
      <Button
        variant='outline'
        className='mt-auto w-full'
        nativeButton={false}
        // GitHub has a card in the tasks group too: the purpose tells them apart to a screen reader.
        aria-label={`${action} ${name}: ${t('connections.groups.agentRead.title')}`}
        render={<Link to='/settings/integrations/github#agent-read' />}
      >
        {action}
      </Button>
    </CardFrame>
  );
}

/** The other websites whose pages the agents answer from, kept beside the knowledge base. */
function DocumentSources(): ReactElement {
  const { t } = useTranslation();
  const request = useListData<{
    data: readonly { readonly enabled: boolean }[];
  }>('knowledgeSources');
  const rows = request.data?.data;
  const count = rows?.filter((row) => row.enabled).length;
  const failed = Boolean(request.error) && !rows;
  const name = t('knowledgeSources.title');
  const action =
    count === 0 ? t('integrations.setUp') : t('integrations.manage');
  return (
    <CardFrame
      icon={Globe}
      name={name}
      badge={
        failed ? null : (
          <CountBadge
            count={count}
            some={(n) =>
              t('connections.agentRead.documents.sources', { count: n })
            }
            none={t('connections.agentRead.documents.none')}
          />
        )
      }
    >
      <p className='text-sm text-muted-foreground'>
        {t('connections.agentRead.documents.description')}
        {failed ? (
          <>
            <SentenceGap />
            <span className='text-destructive'>{t('integrations.failed')}</span>
            <SentenceGap />
            <Button
              type='button'
              variant='ghost'
              size='xs'
              onClick={request.reload}
            >
              {t('status.retry')}
            </Button>
          </>
        ) : null}
      </p>
      <Button
        variant='outline'
        className='mt-auto w-full'
        nativeButton={false}
        aria-label={`${action} ${name}`}
        render={<Link to='/knowledge-sources' />}
      >
        {action}
      </Button>
    </CardFrame>
  );
}

/**
 * The agent-read group of the Connections page: where the ticket assistant and investigations may read from outside,
 * reading only. A connection with another purpose, as GitHub has, is shown here for this one.
 */
export function AgentSourcesSection({
  access,
}: {
  readonly access: AgentSourceAccess;
}): ReactElement {
  const { can } = access;
  return (
    <ul className={connectionCards}>
      {can.github ? <GithubAgentSource /> : null}
      {can.documents ? <DocumentSources /> : null}
    </ul>
  );
}
