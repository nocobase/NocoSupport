// The Notifications card on a connection's page (System settings › Connections › All connections › a connection): the
// groups and channels the connection has posted notifications to, how many were sent, are on their way or failed, a
// retry for the failed ones, and a link to each target's rows in the notification log. It sits beside the messaging
// plugin's Chats card, which covers what the bot hears.
//
// Neither the Connections plugin nor the notification plugin offers this card, so the application registers it
// (`client/service-provider.ts`) for every platform whose form names the `notifications` purpose. It reads only the
// notification plugin's delivery log API: a delivery files its notification under the target's id (its
// `recipientKey`), which is what each row asks for. Which targets a connection has is read from the platform: a Feishu
// bot's groups and a Slack bot's channels from its last test, a Discord bot's channels from the Discord plugin.

import { useApiClient, useToaster } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import type {
  ConnectionTabProps,
  ConnectionView,
} from '@nocobase/app-plugin-connections/client';
import { useTranslation } from '@nocobase/i18n/client';
import { RotateCwIcon } from 'lucide-react';
import { type ReactElement, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';

import { Button } from '#components/ui/button';
import { Spinner } from '#components/ui/spinner';

/** Where a connection posts: the id its deliveries are filed under, and what to call it. */
interface Target {
  readonly key: string;
  readonly name: string;
}

/** A target with what its deliveries came to, and when it was last posted to. */
interface TargetState extends Target {
  readonly sent: number;
  readonly pending: number;
  readonly failed: number;
  readonly unknown: number;
  readonly lastAt: string | null;
}

interface DeliveryList {
  readonly data: readonly {
    readonly delivery: { readonly id: string; readonly createdAt: string };
  }[];
  readonly meta: {
    readonly statusCounts: Readonly<
      Record<'failed' | 'retrying' | 'unknown' | 'pending' | 'accepted', number>
    >;
  };
}

const NOTIFICATION_SETTINGS = { type: 'resource', id: 'notification' };
const DELIVERIES = 'notifications/deliveries';
/** The most failed deliveries one retry sends again; a target with more is retried again for the rest. */
const RETRY_PAGE = 100;

const text = (value: unknown): string | null =>
  typeof value === 'string' && value ? value : null;

/** The targets of a connection, as its platform knows them; null when the platform is not one this card knows. */
async function targetsOf(
  api: ReturnType<typeof useApiClient>,
  connection: ConnectionView,
): Promise<readonly Target[] | null> {
  const identity = connection.identity ?? {};
  if (connection.platform === 'feishu') {
    const groups = Array.isArray(identity.groups) ? identity.groups : [];
    return (groups as Record<string, unknown>[]).flatMap((group) => {
      const id = text(group.id);
      return id ? [{ key: id, name: text(group.name) ?? id }] : [];
    });
  }
  if (connection.platform === 'slack') {
    // The channels the bot was a member of at its last test.
    const channels = Array.isArray(identity.channels) ? identity.channels : [];
    return (channels as Record<string, unknown>[]).flatMap((channel) => {
      const id = text(channel.id);
      return id ? [{ key: id, name: `#${text(channel.name) ?? id}` }] : [];
    });
  }
  if (connection.platform === 'discord') {
    const response = await api.request<{
      data: readonly {
        serverName: string;
        channels: readonly { id: string; name: string }[];
      }[];
    }>({
      path: `discord/connections/${encodeURIComponent(connection.id)}/channels`,
    });
    return response.data.flatMap((server) =>
      server.channels.map((channel) => ({
        key: channel.id,
        name: `#${channel.name} · ${server.serverName}`,
      })),
    );
  }
  return null;
}

function formatTime(value: string | null, locale: string): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
}

/** How many targets are counted at once: a bot can be in hundreds of channels, each a request of its own. */
const COUNTED_AT_ONCE = 6;

/** `work` on every item, a few at a time, the results in the items' order. */
async function inTurns<T, R>(
  items: readonly T[],
  work: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = [];
  let next = 0;
  await Promise.all(
    Array.from(
      { length: Math.min(COUNTED_AT_ONCE, items.length) },
      async () => {
        while (next < items.length) {
          const at = next++;
          results[at] = await work(items[at]);
        }
      },
    ),
  );
  return results;
}

/** The address of a target's rows in the notification log. */
const logPath = (key: string): string =>
  `/settings/notifications?${new URLSearchParams({ tab: 'deliveries', q: key }).toString()}`;

export function ConnectionNotificationsTab({
  connection,
  onAlerts,
}: ConnectionTabProps): ReactElement {
  const { t, i18n } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  // The log is the notification plugin's, under its own settings item: reading it, and retrying in it.
  const read = useCan({ resource: NOTIFICATION_SETTINGS, action: 'read' });
  const manage = useCan({ resource: NOTIFICATION_SETTINGS, action: 'manage' });
  const [state, setState] = useState<{
    readonly targets?: readonly TargetState[];
    readonly error?: unknown;
  }>({});
  const [version, setVersion] = useState(0);
  const [retrying, setRetrying] = useState<string | null>(null);
  const reload = useCallback(() => setVersion((value) => value + 1), []);

  useEffect(() => {
    if (!read.can) return;
    let active = true;
    (async () => {
      const targets = (await targetsOf(api, connection)) ?? [];
      const counted = await inTurns(
        targets,
        async (target): Promise<TargetState> => {
          const response = await api.request<DeliveryList>({
            path: DELIVERIES,
            query: { q: target.key, pageSize: '1' },
          });
          const counts = response.meta.statusCounts;
          return {
            ...target,
            sent: counts.accepted,
            pending: counts.pending + counts.retrying,
            failed: counts.failed,
            unknown: counts.unknown,
            lastAt: response.data[0]?.delivery.createdAt ?? null,
          };
        },
      );
      // Only where something was posted, the latest first.
      return counted
        .filter(
          (target) =>
            target.sent + target.pending + target.failed + target.unknown > 0,
        )
        .sort((a, b) => (b.lastAt ?? '').localeCompare(a.lastAt ?? ''));
    })().then(
      (targets) => {
        if (active) setState({ targets });
      },
      (error: unknown) => {
        if (active) setState({ error });
      },
    );
    return () => {
      active = false;
    };
  }, [api, connection, read.can, version]);

  // What failed or may not have arrived, for the tab's trigger to count.
  const failures = state.targets?.reduce(
    (sum, target) => sum + target.failed + target.unknown,
    0,
  );
  useEffect(() => {
    if (failures !== undefined) onAlerts?.(failures);
  }, [failures, onAlerts]);

  const retry = async (target: TargetState) => {
    setRetrying(target.key);
    let retried = 0;
    try {
      const failed = await api.request<DeliveryList>({
        path: DELIVERIES,
        query: {
          q: target.key,
          status: 'failed',
          pageSize: String(RETRY_PAGE),
        },
      });
      for (const row of failed.data) {
        await api.request({
          path: `${DELIVERIES}/${encodeURIComponent(row.delivery.id)}/retry`,
          method: 'POST',
          json: { reason: t('connectionNotifications.retryReason') },
        });
        retried += 1;
      }
      toaster.show({
        type: 'success',
        title: t('connectionNotifications.retried', { count: retried }),
      });
    } catch {
      toaster.show({
        type: 'error',
        title: t('connectionNotifications.retryFailed'),
      });
    } finally {
      setRetrying(null);
      reload();
    }
  };

  let body: ReactElement;
  if (read.isPending) body = <Spinner />;
  else if (!read.can)
    body = (
      <p className='text-sm text-muted-foreground'>
        {t('connectionNotifications.noAccess')}
      </p>
    );
  else if (state.error)
    body = (
      <div role='alert' className='flex items-center gap-3 text-sm'>
        {t('connectionNotifications.loadFailed')}
        <Button variant='outline' size='sm' onClick={reload}>
          {t('status.retry')}
        </Button>
      </div>
    );
  else if (!state.targets) body = <Spinner />;
  else if (state.targets.length === 0)
    body = (
      <p className='text-sm text-muted-foreground'>
        {t('connectionNotifications.empty')}
      </p>
    );
  else
    body = (
      <ul className='flex flex-col divide-y rounded-lg border'>
        {state.targets.map((target) => (
          <li
            key={target.key}
            className='flex flex-col gap-1 px-3 py-2 text-sm'
          >
            <div className='flex flex-wrap items-center gap-2'>
              <span className='min-w-0 truncate font-medium'>
                {target.name}
              </span>
              <span className='ml-auto text-xs whitespace-nowrap text-muted-foreground'>
                {formatTime(target.lastAt, i18n.language)}
              </span>
            </div>
            <div className='flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground'>
              <span>
                {t('connectionNotifications.sent')} {target.sent}
              </span>
              <span>
                {t('connectionNotifications.pending')} {target.pending}
              </span>
              {/* Every count shows, zero included; a failure is marked only when there is one. */}
              <span className={target.failed ? 'text-destructive' : undefined}>
                {t('connectionNotifications.failed')} {target.failed}
              </span>
              {/* May have arrived or not, so never retried here: shown only when there is one. */}
              {target.unknown ? (
                <span className='text-destructive'>
                  {t('connectionNotifications.unknown')} {target.unknown}
                </span>
              ) : null}
              {manage.can && target.failed ? (
                <Button
                  type='button'
                  variant='ghost'
                  size='xs'
                  disabled={retrying !== null}
                  onClick={() => void retry(target)}
                >
                  {retrying === target.key ? (
                    <Spinner data-icon='inline-start' />
                  ) : (
                    <RotateCwIcon data-icon='inline-start' />
                  )}
                  {t('connectionNotifications.retry')}
                </Button>
              ) : null}
              <Button
                variant='link'
                size='xs'
                className='h-auto px-0'
                nativeButton={false}
                render={<Link to={logPath(target.key)} />}
              >
                {t('connectionNotifications.log')}
              </Button>
            </div>
          </li>
        ))}
      </ul>
    );

  // The connection's page puts this in a card under its title.
  return (
    <>
      <p className='text-xs text-muted-foreground'>
        {t('connectionNotifications.description')}
      </p>
      {body}
    </>
  );
}
