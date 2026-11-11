import { usePageBreadcrumb } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { Github } from 'lucide-react';
import type { ComponentType, ReactElement, ReactNode } from 'react';
import { Link } from 'react-router';
import { useSettingsHomeCrumb } from '../../settings/settings-crumb.js';

import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { StatusBadge } from '#components/status-badge';
import { Button } from '#components/ui/button';
import { Card } from '#components/ui/card';
import { useListData } from '#hooks/use-list-data';

import { JiraMark, LinearMark, NocoStudioMark } from './marks.js';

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
          <span className='flex size-10 shrink-0 items-center justify-center rounded-lg border bg-background'>
            <Icon className='size-5' />
          </span>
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
            {' '}
            <span className='text-destructive'>
              {t('integrations.failed')}
            </span>{' '}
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
      icon={JiraMark}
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
 * Route `/settings/integrations`: the systems whose items a task can follow, where Channels are where tickets come from. It holds no
 * setting of its own: each card says how its integration stands and opens its page, under that page's own permission,
 * so the route itself asks for none and says so here when none is held.
 */
export default function IntegrationsPage(): ReactElement {
  const { t } = useTranslation();
  // The group and its overview are one level, which the route trail would name twice.
  const settingsCrumb = useSettingsHomeCrumb();
  usePageBreadcrumb([settingsCrumb, { label: t('navigation.integrations') }]);
  const github = useCan({
    resource: { type: 'settings', id: 'support.github' },
    action: 'read',
  });
  const linear = useCan({
    resource: { type: 'settings', id: 'support.linear' },
    action: 'read',
  });
  const jira = useCan({
    resource: { type: 'settings', id: 'support.jira' },
    action: 'read',
  });
  const studio = useCan({
    resource: { type: 'settings', id: 'support.studio' },
    action: 'read',
  });
  if (
    github.isPending ||
    linear.isPending ||
    jira.isPending ||
    studio.isPending
  )
    return <PageContainer />;
  if (!github.can && !linear.can && !jira.can && !studio.can)
    return (
      <section className='grid min-h-[calc(100svh-4rem)] place-items-center px-6'>
        <section className='w-full max-w-lg space-y-3 text-center'>
          <h1 className='text-xl font-semibold'>{t('status.denied')}</h1>
          <p className='text-sm text-muted-foreground'>
            {t('status.deniedPage')}
          </p>
        </section>
      </section>
    );
  return (
    <PageContainer>
      <PageHeader
        title={t('navigation.integrations')}
        description={t('integrations.description')}
      />
      <ul className='grid gap-4 md:grid-cols-2 xl:grid-cols-3'>
        {github.can ? <GithubIntegration /> : null}
        {linear.can ? <LinearIntegration /> : null}
        {jira.can ? <JiraIntegration /> : null}
        {studio.can ? <StudioIntegration /> : null}
      </ul>
    </PageContainer>
  );
}
