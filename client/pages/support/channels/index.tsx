import {
  copyText,
  useApiClient,
  usePageBreadcrumb,
  useToaster,
} from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { CopyIcon } from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';
import { Link, useHref } from 'react-router';
import { useSettingsHomeCrumb } from '../../settings/settings-crumb.js';

import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { StatusBadge } from '#components/status-badge';
import { Button } from '#components/ui/button';
import { Card } from '#components/ui/card';
import { useListData } from '#hooks/use-list-data';

import { ImpactPriorityCard } from './impact-priority-card.js';

import type { ApiClient } from '../api-clients/types.js';
import { ConfirmSwitch } from '../confirm-switch.js';
import { statusOf } from '../errors.js';
import type { ImGroup } from '../im-channel/types.js';
import type { Mailbox } from '../mail/types.js';
import { TicketChannelIcon } from '../tickets/channel.js';
import type { TicketSource } from '../tickets/types.js';

/** Whether a channel is in use, beside its name; nothing until that is known. */
type ChannelStatus =
  | 'enabled'
  | 'configured'
  | 'disabled'
  | 'notConfigured'
  // A group channel's connection, as its page says it.
  | 'connected'
  | 'connecting'
  | 'connectionFailed';

const STATUS_TONE = {
  enabled: 'success',
  configured: 'success',
  disabled: 'neutral',
  notConfigured: 'neutral',
  connected: 'success',
  connecting: 'neutral',
  connectionFailed: 'warning',
} as const satisfies Record<ChannelStatus, string>;

/**
 * Every channel's card: its mark, name and status, one sentence on what it is, under it how it stands in a few
 * figures, and at the foot the one thing to do with it.
 */
function ChannelCard({
  source,
  status,
  actions,
  description,
  facts,
  children,
}: {
  readonly source: TicketSource;
  readonly status: ChannelStatus | undefined;
  /** Beside the status: what changes it from here. */
  readonly actions?: ReactNode;
  readonly description: ReactNode;
  /** How it stands: its count, and what is wrong with it, on a line of their own rather than as more sentences. */
  readonly facts?: ReactNode;
  readonly children: ReactNode;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <li>
      <Card className='h-full gap-3 px-4'>
        <div className='flex items-center gap-3'>
          <span className='flex size-10 shrink-0 items-center justify-center rounded-lg border bg-background'>
            <TicketChannelIcon source={source} className='size-5' colored />
          </span>
          <span className='min-w-0 truncate font-medium'>
            {t(`tickets.source.${source}`)}
          </span>
          <span className='ml-auto flex shrink-0 items-center gap-2'>
            {status ? (
              <StatusBadge tone={STATUS_TONE[status]} size='sm'>
                {t(`channels.status.${status}`)}
              </StatusBadge>
            ) : null}
            {actions}
          </span>
        </div>
        <p className='text-sm text-muted-foreground'>{description}</p>
        {facts}
        {children}
      </Card>
    </li>
  );
}

/** A channel with a page of its own: a button opens it, saying what there is to do there for this viewer. */

function ManagedChannel({
  source,
  to,
  editable,
  status,
  description,
  summary,
  problem,
  failed,
  onRetry,
}: {
  readonly source: TicketSource;
  readonly to: string;
  /** Read-only viewers may look but set nothing up. */
  readonly editable: boolean;
  readonly status: ChannelStatus | undefined;
  readonly description: string;
  /** What it has, empty when it is not set up; undefined until it has been read. */
  readonly summary: string | null | undefined;
  readonly problem?: string | null;
  readonly failed: boolean;
  readonly onRetry: () => void;
}): ReactElement {
  const { t } = useTranslation();
  // Until it is known to be missing, the channel is not offered as one to start on.
  let action = t('channels.manage');
  if (!editable) action = t('channels.view');
  else if (status === 'notConfigured') action = t('channels.setUp');
  return (
    <ChannelCard
      source={source}
      status={failed ? undefined : status}
      description={
        <>
          {description}
          {failed ? (
            <>
              {' '}
              <span className='text-destructive'>
                {t('channels.failed')}
              </span>{' '}
              <Button type='button' variant='ghost' size='xs' onClick={onRetry}>
                {t('status.retry')}
              </Button>
            </>
          ) : null}
        </>
      }
      facts={
        !failed && (summary || problem) ? (
          <p className='flex flex-wrap items-center gap-x-1.5 text-sm'>
            {summary ? <span>{summary}</span> : null}
            {summary && problem ? (
              <span aria-hidden='true' className='text-muted-foreground'>
                ·
              </span>
            ) : null}
            {problem ? (
              <span className='text-(--status-warning)'>{problem}</span>
            ) : null}
          </p>
        ) : null
      }
    >
      <Button
        variant='outline'
        className='mt-auto w-full'
        nativeButton={false}
        // Every card has one: the name tells them apart to a screen reader.
        aria-label={`${action} ${t(`tickets.source.${source}`)}`}
        render={<Link to={to} />}
      >
        {action}
      </Button>
    </ChannelCard>
  );
}

interface PortalSetting {
  readonly values: { readonly enabled: boolean };
  readonly version: number;
}

/**
 * The address customers sign in at, to pass on, and the switch for the whole portal. The switch belongs to the workflow
 * settings, as the portal's other global setting does: without them the card still gives the address, and says nothing
 * of the state.
 */
function PortalChannel({
  canRead,
}: {
  readonly canRead: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const editable = useCan({
    resource: { type: 'settings', id: 'support.workflows' },
    action: 'update',
  }).can;
  const request = useListData<{ data: PortalSetting }>(
    'supportSettings/portal',
    { active: canRead },
  );
  const setting = request.data?.data;
  const href = useHref('/portal');
  const address = new URL(href, window.location.origin).href;

  async function save(enabled: boolean): Promise<void> {
    if (!setting) return;
    try {
      await api.request({
        path: 'supportSettings/portal',
        method: 'PUT',
        json: { version: setting.version, values: { enabled } },
      });
    } catch (error: unknown) {
      toaster.show({
        type: 'error',
        title:
          statusOf(error) === 409
            ? t('channels.portal.changed')
            : t('channels.portal.saveFailed'),
      });
    } finally {
      request.reload();
    }
  }

  let status: ChannelStatus | undefined;
  if (setting) status = setting.values.enabled ? 'enabled' : 'disabled';
  return (
    <ChannelCard
      source='portal'
      status={status}
      actions={
        setting && editable ? (
          <ConfirmSwitch
            checked={setting.values.enabled}
            label={t('channels.portal.switch')}
            confirmOff={{
              title: t('channels.portal.offTitle'),
              description: t('channels.portal.offDescription'),
              action: t('channels.portal.offAction'),
            }}
            onChange={save}
          />
        ) : null
      }
      description={
        <span className='break-words'>
          {t('channels.portal.description', {
            address,
            interpolation: { escapeValue: false },
          })}
        </span>
      }
    >
      <Button
        type='button'
        variant='outline'
        className='mt-auto w-full'
        onClick={() => {
          void copyText(address).then((copied) =>
            toaster.show(
              copied
                ? { type: 'success', title: t('channels.portal.copied') }
                : { type: 'error', title: t('support.copyFailed') },
            ),
          );
        }}
      >
        <CopyIcon data-icon='inline-start' />
        {t('channels.portal.copy')}
      </Button>
    </ChannelCard>
  );
}

function MailChannel(): ReactElement {
  const { t } = useTranslation();
  const editable = useCan({
    resource: { type: 'settings', id: 'support.mailboxes' },
    action: 'update',
  }).can;
  const request = useListData<{ data: Mailbox[] }>('supportMailboxes');
  const rows = request.data?.data;
  const receiving = rows?.filter((row) => row.enabled).length ?? 0;
  const failing = rows?.filter((row) => row.syncError).length ?? 0;
  return (
    <ManagedChannel
      source='email'
      to='/settings/support-mailboxes'
      editable={editable}
      status={
        rows &&
        (rows.length === 0
          ? 'notConfigured'
          : receiving > 0
            ? 'configured'
            : 'disabled')
      }
      description={t('channels.email.description')}
      summary={
        rows &&
        (receiving > 0
          ? t('channels.email.summary', { count: receiving })
          : null)
      }
      problem={failing ? t('channels.email.problem', { count: failing }) : null}
      failed={Boolean(request.error) && !rows}
      onRetry={request.reload}
    />
  );
}

interface WebForm {
  readonly enabled: boolean;
  readonly mailboxId: string | null;
}

/** A group channel: its connection's state, and how many of its groups are bound to a company. */
function ImChannel({
  source,
}: {
  readonly source:
    'feishu' | 'slack' | 'whatsapp' | 'discord' | 'teams' | 'wechat';
}): ReactElement {
  const { t } = useTranslation();
  const editable = useCan({
    resource: { type: 'settings', id: `support.${source}` },
    action: 'update',
  }).can;
  const base = {
    feishu: 'supportFeishu',
    slack: 'supportSlack',
    whatsapp: 'supportWhatsapp',
    discord: 'supportDiscord',
    teams: 'supportTeams',
    wechat: 'supportWechat',
  }[source];
  const request = useListData<{
    data: {
      readonly configured: boolean;
      readonly enabled: boolean;
      readonly connection: { readonly state: string };
    };
  }>(base);
  const groups = useListData<{ data: ImGroup[] }>(`${base}/groups`);
  const app = request.data?.data;
  const bound = groups.data?.data.filter((row) => row.company).length ?? 0;
  const inUse = app?.configured && app.enabled;
  // Whether it is connected, not only filled in: the label its page shows.
  let status: ChannelStatus | undefined;
  if (app)
    status = !app.configured
      ? 'notConfigured'
      : !app.enabled
        ? 'disabled'
        : app.connection.state === 'connected'
          ? 'connected'
          : app.connection.state === 'connecting'
            ? 'connecting'
            : app.connection.state === 'error'
              ? 'connectionFailed'
              : 'configured';
  return (
    <ManagedChannel
      source={source}
      to={`/settings/${source}`}
      editable={editable}
      status={status}
      description={t(`channels.${source}.description`)}
      summary={
        inUse && bound > 0
          ? t(`channels.${source}.summary`, { count: bound })
          : null
      }
      failed={Boolean(request.error) && !app}
      onRetry={request.reload}
    />
  );
}

/** The public web form: open or not. It answers by email, so what it needs is a mailbox. */
function FormChannel(): ReactElement {
  const { t } = useTranslation();
  const editable = useCan({
    resource: { type: 'settings', id: 'support.webForm' },
    action: 'update',
  }).can;
  const request = useListData<{ data: { readonly values: WebForm } }>(
    'supportSettings/webForm',
  );
  const values = request.data?.data.values;
  return (
    <ManagedChannel
      source='form'
      to='/settings/web-form'
      editable={editable}
      status={
        values &&
        (values.enabled
          ? 'configured'
          : values.mailboxId
            ? 'disabled'
            : 'notConfigured')
      }
      description={t('channels.form.description')}
      summary={null}
      failed={Boolean(request.error) && !values}
      onRetry={request.reload}
    />
  );
}

function ApiChannel(): ReactElement {
  const { t } = useTranslation();
  const editable = useCan({
    resource: { type: 'settings', id: 'support.apiClients' },
    action: 'update',
  }).can;
  const request = useListData<{ data: ApiClient[] }>('supportApiClients');
  const rows = request.data?.data.filter((row) => !row.revokedAt);
  const failing =
    rows?.filter((row) => row.webhook?.lastDelivery?.state === 'failed')
      .length ?? 0;
  return (
    <ManagedChannel
      source='api'
      to='/settings/api-access'
      editable={editable}
      status={rows && (rows.length ? 'configured' : 'notConfigured')}
      description={t('channels.api.description')}
      summary={
        rows &&
        (rows.length ? t('channels.api.summary', { count: rows.length }) : null)
      }
      problem={failing ? t('channels.api.problem', { count: failing }) : null}
      failed={Boolean(request.error) && !rows}
      onRetry={request.reload}
    />
  );
}

/**
 * Route `/settings/channels`: where a customer's ticket can come from. It holds no setting of its own: each channel's
 * card says how it stands and opens its page, under that page's own permission, so the route itself asks for none and
 * says so here when neither is held. Entering a ticket by hand needs no setting and has no card.
 */
export default function ChannelsPage(): ReactElement {
  const { t } = useTranslation();
  // The group and its overview are one level, which the route trail would name twice.
  const settingsCrumb = useSettingsHomeCrumb();
  usePageBreadcrumb([settingsCrumb, { label: t('navigation.channels') }]);
  const mail = useCan({
    resource: { type: 'settings', id: 'support.mailboxes' },
    action: 'read',
  });
  const api = useCan({
    resource: { type: 'settings', id: 'support.apiClients' },
    action: 'read',
  });
  const portal = useCan({
    resource: { type: 'settings', id: 'support.workflows' },
    action: 'read',
  });
  const feishu = useCan({
    resource: { type: 'settings', id: 'support.feishu' },
    action: 'read',
  });
  const slack = useCan({
    resource: { type: 'settings', id: 'support.slack' },
    action: 'read',
  });
  const whatsapp = useCan({
    resource: { type: 'settings', id: 'support.whatsapp' },
    action: 'read',
  });
  const discord = useCan({
    resource: { type: 'settings', id: 'support.discord' },
    action: 'read',
  });
  const teams = useCan({
    resource: { type: 'settings', id: 'support.teams' },
    action: 'read',
  });
  const wechat = useCan({
    resource: { type: 'settings', id: 'support.wechat' },
    action: 'read',
  });
  const form = useCan({
    resource: { type: 'settings', id: 'support.webForm' },
    action: 'read',
  });
  if (
    mail.isPending ||
    api.isPending ||
    portal.isPending ||
    feishu.isPending ||
    slack.isPending ||
    whatsapp.isPending ||
    discord.isPending ||
    teams.isPending ||
    wechat.isPending ||
    form.isPending
  )
    return <PageContainer />;
  if (
    !mail.can &&
    !api.can &&
    !portal.can &&
    !feishu.can &&
    !slack.can &&
    !whatsapp.can &&
    !discord.can &&
    !teams.can &&
    !wechat.can &&
    !form.can
  )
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
        title={t('navigation.channels')}
        description={t('channels.description')}
      />
      <ul className='grid gap-4 md:grid-cols-2 xl:grid-cols-3'>
        <PortalChannel canRead={portal.can} />
        {mail.can ? <MailChannel /> : null}
        {/* The web form after mail, which it answers through. */}
        {form.can ? <FormChannel /> : null}
        {slack.can ? <ImChannel source='slack' /> : null}
        {whatsapp.can ? <ImChannel source='whatsapp' /> : null}
        {discord.can ? <ImChannel source='discord' /> : null}
        {teams.can ? <ImChannel source='teams' /> : null}
        {/* Feishu and WeChat together. */}
        {feishu.can ? <ImChannel source='feishu' /> : null}
        {wechat.can ? <ImChannel source='wechat' /> : null}
        {api.can ? <ApiChannel /> : null}
      </ul>
      {/* Shared by the portal and the customer API, so below the channels rather than in either card. */}
      {portal.can ? <ImpactPriorityCard /> : null}
    </PageContainer>
  );
}
