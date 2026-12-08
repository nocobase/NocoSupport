import {
  createUuid,
  useApiClient,
  useService,
  useToaster,
} from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { connectionFormsToken } from '@nocobase/app-plugin-connections/client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ColumnDef } from '@tanstack/react-table';
import {
  MegaphoneIcon,
  MoreHorizontalIcon,
  PencilIcon,
  PlusIcon,
  SendIcon,
  Trash2Icon,
} from 'lucide-react';
import {
  type ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Link, Outlet, useLocation } from 'react-router';

import { DataTable } from '#components/data-table';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { Button } from '#components/ui/button';
import { Skeleton } from '#components/ui/skeleton';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '#components/ui/dropdown-menu';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '#components/ui/empty';
import { useListData } from '#hooks/use-list-data';
import { useListLocation } from '#hooks/use-list-location';
import { useTableUrlState } from '#hooks/use-table-url-state';

import { ConfirmSwitch } from '../confirm-switch.js';
import { DeleteDialog, type DeleteTarget } from '../delete-dialog.js';
import { isUncertain, statusOf } from '../errors.js';
import { LoadError } from '../load-error.js';
import { TableSkeleton } from '../skeletons.js';
import {
  channelsPath,
  channelText,
  choosesChannel,
  connectionLabel,
  RULES_PATH,
  type ChannelNotificationRule,
  type ChannelNotificationTest,
  type PostableServer,
} from './types.js';

const PAGE_SIZES = [50, 100] as const;
const SETTINGS_ITEM = 'support.channelNotifications';

/** What the dialog over the list receives. */
export interface ChannelNotificationsOutletContext {
  /** Refreshes the list in the background. */
  readonly reload: () => void;
}

/**
 * The names of the channels the rules' bot connections post in, read from each connection once per list, and which
 * connections have answered: a channel shows as `#name`, as a placeholder while its connection is being read, and as
 * `#id` when it could not be read.
 */
function useChannelNames(
  rules: readonly ChannelNotificationRule[] | undefined,
): {
  readonly names: ReadonlyMap<string, string>;
  readonly settled: ReadonlySet<string>;
} {
  const api = useApiClient();
  const [names, setNames] = useState<ReadonlyMap<string, string>>(
    () => new Map(),
  );
  const [settled, setSettled] = useState<ReadonlySet<string>>(() => new Set());
  const connectionIds = useMemo(
    () =>
      [
        ...new Set(
          (rules ?? [])
            .filter(
              (rule) =>
                rule.channelId && choosesChannel(rule.connection?.platform),
            )
            .map((rule) => rule.connectionId),
        ),
      ].sort(),
    [rules],
  );
  const key = connectionIds.join(',');
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    for (const connectionId of key.split(','))
      api
        .request<{ data: PostableServer[] }>({
          path: channelsPath(connectionId),
          signal: controller.signal,
        })
        .then(
          ({ data }) => {
            if (controller.signal.aborted) return;
            setNames((current) => {
              const next = new Map(current);
              for (const server of data)
                for (const channel of server.channels)
                  next.set(channel.id, channel.name);
              return next;
            });
            setSettled((current) => new Set(current).add(connectionId));
          },
          // A name it cannot read shows as the channel's id.
          () => {
            if (!controller.signal.aborted)
              setSettled((current) => new Set(current).add(connectionId));
          },
        );
    return () => controller.abort();
  }, [api, key]);
  return { names, settled };
}

/**
 * Route `/settings/channel-notifications`: which team chat channels new tickets, SLA breaches and tickets nobody has
 * taken are posted to. Each rule is an event and a target, a Discord or Slack bot's channel, a Feishu bot's group or a Discord webhook's own; it is switched on and off in place, sends a test
 * from its menu, and is added (`new`) or moved to another target (`:ruleId/edit`) in a dialog over the list.
 */
export default function ChannelNotificationsPage(): ReactElement {
  const { t } = useTranslation();
  const location = useLocation();
  const api = useApiClient();
  const toaster = useToaster();
  const { refresh } = useAuthentication();
  // The platform plugins' connection forms, for each platform's logo as the Connections page shows it.
  const forms = useService(connectionFormsToken);
  const headingRef = useRef<HTMLSpanElement>(null);
  const update = useCan({
    resource: { type: 'settings', id: SETTINGS_ITEM },
    action: 'update',
  });
  const canUpdate = update.can;

  const { active } = useListLocation();
  const request = useListData<{ data: ChannelNotificationRule[] }>(RULES_PATH, {
    active,
    keepPreviousData: true,
  });
  const rows = request.data?.data;
  const { names: channelNames, settled: namesSettled } = useChannelNames(rows);
  const tableState = useTableUrlState({
    active,
    revision: request.revision,
    defaultPageSize: 50,
    pageSizeOptions: PAGE_SIZES,
    sortColumns: [],
    defaultSorting: [],
    rowCount: !request.loading && !request.error ? rows?.length : undefined,
  });
  const { reload } = request;
  const loading = request.loading && active;
  const error = tableState.error ?? request.error;

  const outletContext = useMemo<ChannelNotificationsOutletContext>(
    () => ({ reload }),
    [reload],
  );

  /** Where a rule posts, as the list and its messages name it. */
  const targetName = useCallback(
    (rule: ChannelNotificationRule): string =>
      rule.channelId
        ? channelText(
            rule.channelId,
            channelNames.get(rule.channelId) ?? rule.channelId,
          )
        : rule.connection?.channelName
          ? `#${rule.connection.channelName}`
          : t('channelNotifications.webhookChannel'),
    [channelNames, t],
  );
  /** A rule as its messages name it: the channel, and for a webhook its connection. */
  const ruleName = useCallback(
    (rule: ChannelNotificationRule): string =>
      rule.channelId || !rule.connection
        ? targetName(rule)
        : connectionLabel(rule.connection),
    [targetName],
  );

  const [deletion, setDeletion] = useState<{
    readonly open: boolean;
    readonly target: DeleteTarget | null;
  }>({ open: false, target: null });

  const sessionToast = useCallback(
    () =>
      toaster.show({
        type: 'error',
        title: t('status.sessionExpired'),
        action: {
          label: t('actions.signInAgain'),
          onClick: () => void refresh(),
        },
      }),
    [refresh, t, toaster],
  );

  const refused = useCallback(
    (failure: unknown, fallback: string) => {
      const status = statusOf(failure);
      if (status === 401) return sessionToast();
      toaster.show({
        type: 'error',
        title:
          status === 403
            ? t('channelNotifications.forbidden')
            : status === 404
              ? t('channelNotifications.gone')
              : fallback,
      });
    },
    [sessionToast, t, toaster],
  );

  const toggle = useCallback(
    async (rule: ChannelNotificationRule, enabled: boolean): Promise<void> => {
      const name = ruleName(rule);
      try {
        await api.request({
          path: `${RULES_PATH}/${encodeURIComponent(rule.id)}`,
          method: 'PATCH',
          json: { enabled },
        });
        toaster.show({
          type: 'success',
          title: t(
            enabled
              ? 'channelNotifications.enabledToast'
              : 'channelNotifications.disabledToast',
            { name },
          ),
        });
      } catch (failure: unknown) {
        refused(
          failure,
          isUncertain(failure)
            ? t('support.unknownOutcome.message')
            : t('support.saveError.failed'),
        );
      } finally {
        reload();
      }
    },
    [api, refused, reload, ruleName, t, toaster],
  );

  const [testing, setTesting] = useState<string | null>(null);
  const sendTest = useCallback(
    async (rule: ChannelNotificationRule): Promise<void> => {
      const name = ruleName(rule);
      setTesting(rule.id);
      const pending = toaster.show({
        type: 'loading',
        title: t('channelNotifications.test.sending', { name }),
      });
      try {
        const { data } = await api.request<{ data: ChannelNotificationTest }>({
          path: `${RULES_PATH}/${encodeURIComponent(rule.id)}/test`,
          method: 'POST',
          headers: { 'Idempotency-Key': createUuid() },
        });
        toaster.show({
          id: pending,
          type:
            data.status === 'accepted'
              ? 'success'
              : data.status === 'failed'
                ? 'error'
                : 'info',
          title: t(`channelNotifications.test.${data.status}`, { name }),
          description: data.error?.message,
        });
      } catch (failure: unknown) {
        toaster.close(pending);
        refused(failure, t('channelNotifications.test.failed', { name }));
      } finally {
        setTesting(null);
      }
    },
    [api, refused, ruleName, t, toaster],
  );

  const columns = useMemo<ColumnDef<ChannelNotificationRule>[]>(() => {
    const list: ColumnDef<ChannelNotificationRule>[] = [
      {
        id: 'event',
        enableHiding: false,
        enableSorting: false,
        header: t('channelNotifications.columns.event'),
        cell: ({ row }) => {
          const event = t(`channelNotifications.events.${row.original.event}`);
          return row.original.event === 'ticketUnassigned' &&
            row.original.delayMinutes !== null
            ? t('channelNotifications.eventWithDelay', {
                event,
                minutes: row.original.delayMinutes,
              })
            : event;
        },
      },
      {
        id: 'connection',
        enableSorting: false,
        header: t('channelNotifications.columns.connection'),
        cell: ({ row }) => {
          const connection = row.original.connection;
          if (!connection)
            return (
              <span className='text-muted-foreground'>
                {t('channelNotifications.connectionGone')}
              </span>
            );
          const Icon = forms.get(connection.platform)?.icon;
          return (
            <span className='flex items-center gap-2.5'>
              <span
                aria-hidden
                className='flex size-8 shrink-0 items-center justify-center rounded-md border bg-background text-foreground'
              >
                {Icon ? (
                  <Icon className='size-4' />
                ) : (
                  connectionLabel(connection).slice(0, 1).toUpperCase()
                )}
              </span>
              <span className='flex min-w-0 flex-col'>
                <span className='max-w-64 truncate'>
                  {connectionLabel(connection)}
                </span>
                <span className='text-xs text-muted-foreground'>
                  {t(`channelNotifications.platforms.${connection.platform}`)}
                </span>
              </span>
            </span>
          );
        },
      },
      {
        id: 'channel',
        enableSorting: false,
        header: t('channelNotifications.columns.channel'),
        cell: ({ row }) =>
          row.original.channelId &&
          !channelNames.has(row.original.channelId) &&
          choosesChannel(row.original.connection?.platform) &&
          !namesSettled.has(row.original.connectionId) ? (
            <Skeleton className='h-4 w-24' />
          ) : row.original.channelId || row.original.connection?.channelName ? (
            <span className='max-w-64 truncate'>
              {targetName(row.original)}
            </span>
          ) : (
            <span className='text-muted-foreground'>
              {t('channelNotifications.webhookChannel')}
            </span>
          ),
      },
      {
        id: 'enabled',
        enableSorting: false,
        header: t('channelNotifications.columns.enabled'),
        cell: ({ row }) =>
          canUpdate ? (
            <ConfirmSwitch
              checked={row.original.enabled}
              label={t('channelNotifications.enableRule', {
                name: ruleName(row.original),
              })}
              confirmOff={{
                title: t('channelNotifications.disable.title', {
                  name: ruleName(row.original),
                }),
                description: t('channelNotifications.disable.description'),
                action: t('channelNotifications.disable.confirm'),
              }}
              onChange={(next) => toggle(row.original, next)}
            />
          ) : (
            <span className='text-sm text-muted-foreground'>
              {row.original.enabled
                ? t('channelNotifications.state.on')
                : t('channelNotifications.state.off')}
            </span>
          ),
      },
    ];
    if (canUpdate)
      list.push({
        id: 'actions',
        enableHiding: false,
        enableSorting: false,
        header: () => (
          <span className='sr-only'>{t('support.actions.label')}</span>
        ),
        cell: ({ row }) => {
          const rule = row.original;
          const name = ruleName(rule);
          return (
            <div className='flex justify-end'>
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant='ghost'
                      size='icon-sm'
                      aria-label={t('channelNotifications.rowActions', {
                        name,
                      })}
                    />
                  }
                >
                  <MoreHorizontalIcon />
                </DropdownMenuTrigger>
                <DropdownMenuContent align='end' className='w-auto min-w-40'>
                  <DropdownMenuGroup>
                    <DropdownMenuItem
                      render={
                        <Link
                          to={{
                            pathname: `${encodeURIComponent(rule.id)}/edit`,
                            search: location.search,
                          }}
                        />
                      }
                    >
                      <PencilIcon />
                      {t('support.actions.edit')}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      disabled={testing !== null || !rule.connection}
                      onClick={() => void sendTest(rule)}
                    >
                      <SendIcon />
                      {t('channelNotifications.test.action')}
                    </DropdownMenuItem>
                  </DropdownMenuGroup>
                  <DropdownMenuSeparator />
                  <DropdownMenuGroup>
                    <DropdownMenuItem
                      variant='destructive'
                      onClick={() =>
                        setDeletion({
                          open: true,
                          target: {
                            name,
                            path: `${RULES_PATH}/${encodeURIComponent(rule.id)}`,
                          },
                        })
                      }
                    >
                      <Trash2Icon />
                      {t('support.actions.delete')}
                    </DropdownMenuItem>
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        },
      });
    return list;
  }, [
    canUpdate,
    channelNames,
    forms,
    location.search,
    namesSettled,
    ruleName,
    sendTest,
    t,
    targetName,
    testing,
    toggle,
  ]);

  const createButton = (
    <Button
      render={<Link to={{ pathname: 'new', search: location.search }} />}
      nativeButton={false}
    >
      <PlusIcon data-icon='inline-start' />
      {t('channelNotifications.add')}
    </Button>
  );

  let content: ReactElement;
  if (error) content = <LoadError error={error} onRetry={reload} />;
  else if (rows === undefined) content = <TableSkeleton />;
  else if (rows.length === 0)
    content = (
      <Empty className='min-h-48 border border-dashed'>
        <EmptyHeader>
          <EmptyMedia variant='icon'>
            <MegaphoneIcon />
          </EmptyMedia>
          <EmptyTitle>{t('channelNotifications.empty.title')}</EmptyTitle>
          <EmptyDescription>
            {canUpdate
              ? t('channelNotifications.empty.description')
              : t('channelNotifications.empty.readOnly')}
          </EmptyDescription>
        </EmptyHeader>
        {canUpdate ? <EmptyContent>{createButton}</EmptyContent> : null}
      </Empty>
    );
  else
    content = (
      <DataTable
        {...tableState}
        columns={columns}
        data={rows}
        getRowId={(row) => row.id}
        showSelectedCount={false}
        loading={loading}
      />
    );

  return (
    <PageContainer>
      <PageHeader
        title={
          <span ref={headingRef} tabIndex={-1} className='outline-none'>
            {t('channelNotifications.title')}
          </span>
        }
        description={t('channelNotifications.description')}
        actions={
          canUpdate && rows !== undefined && !error && rows.length > 0
            ? createButton
            : null
        }
      />
      {!update.isPending && !canUpdate ? (
        <p className='text-sm text-muted-foreground'>
          {t('channelNotifications.readOnly')}
        </p>
      ) : null}
      {content}
      <DeleteDialog
        open={deletion.open}
        onOpenChange={(open) =>
          setDeletion((current) => ({ ...current, open }))
        }
        target={deletion.target}
        title={(name) => t('channelNotifications.delete.title', { name })}
        description={t('channelNotifications.delete.description')}
        success={(name) => t('channelNotifications.delete.done', { name })}
        refusals={{
          CHANNEL_NOTIFICATION_RULE_NOT_FOUND: t('channelNotifications.gone'),
        }}
        onDeleted={() => {
          setDeletion((current) => ({ ...current, open: false }));
          reload();
        }}
        onUncertain={reload}
        deletedFocusRef={headingRef}
      />
      <Outlet context={outletContext} />
    </PageContainer>
  );
}
