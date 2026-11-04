import { useApiClient, useToaster } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useLocale, useTranslation } from '@nocobase/i18n/client';
import type { ColumnDef } from '@tanstack/react-table';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  MoreHorizontalIcon,
  PencilIcon,
  PlusIcon,
  StarIcon,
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
import { StatusBadge } from '#components/status-badge';
import { Button } from '#components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '#components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '#components/ui/dropdown-menu';
import { Skeleton } from '#components/ui/skeleton';
import { Switch } from '#components/ui/switch';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '#components/ui/tooltip';
import { useListData } from '#hooks/use-list-data';
import { useListLocation } from '#hooks/use-list-location';

import { DeleteDialog, type DeleteTarget } from '../delete-dialog.js';
import { changedRecord, reasonOf, statusOf } from '../errors.js';
import { InlineSwitch } from '../inline-fields.js';
import { LoadError } from '../load-error.js';
import { useTicketFormat } from '../tickets/format.js';
import {
  TICKET_STATES,
  type Substatus,
  type TicketState,
} from '../tickets/types.js';
import type { ListOutletContext } from '../types.js';

/**
 * Route `/settings/ticket-statuses`: the sub-statuses of each status, one card per status (design §3.8, T4). Opened
 * with the settings item's `read`; every change needs `update`.
 */
export default function TicketStatusesPage(): ReactElement {
  const { t } = useTranslation();
  const location = useLocation();
  const update = useCan({
    resource: { type: 'settings', id: 'support.ticketStatuses' },
    action: 'update',
  });
  const canUpdate = update.can;
  // The flow diagram lives in Workflow management, for who may open it.
  const workflows = useCan({
    resource: { type: 'settings', id: 'support.workflows' },
    action: 'read',
  });
  const { active } = useListLocation();
  const request = useListData<{ data: Substatus[] }>('ticketSubstatuses', {
    active,
    keepPreviousData: true,
  });
  const { reload } = request;
  const rows = request.data?.data;
  const outletContext = useMemo<ListOutletContext>(
    () => ({ reload, afterDelete: reload }),
    [reload],
  );

  let content: ReactElement;
  if (request.error && !rows) {
    content = <LoadError error={request.error} onRetry={reload} />;
  } else if (!rows) {
    content = (
      <div
        role='status'
        aria-label={t('status.loading')}
        className='flex flex-col gap-6'
      >
        {TICKET_STATES.map((state) => (
          <Skeleton key={state} className='h-48 w-full rounded-xl' />
        ))}
      </div>
    );
  } else {
    content = (
      <div className='flex flex-col gap-6'>
        {TICKET_STATES.map((state) => (
          <StatusCard
            key={state}
            state={state}
            rows={rows
              .filter((row) => row.status === state)
              .sort((a, b) => a.sort - b.sort || (a.id < b.id ? -1 : 1))}
            canUpdate={canUpdate}
            reload={reload}
            search={location.search}
          />
        ))}
      </div>
    );
  }

  return (
    <PageContainer>
      <PageHeader
        title={t('ticketStatuses.title')}
        description={
          <>
            {t('ticketStatuses.description')}
            {workflows.can ? (
              <Link
                to='/settings/workflows/definitions/tickets'
                className='ml-1 text-foreground underline underline-offset-4'
              >
                {t('ticketStatuses.viewFlow')}
              </Link>
            ) : null}
            {!update.isPending && !canUpdate ? (
              <span className='block'>{t('ticketStatuses.readOnly')}</span>
            ) : null}
          </>
        }
      />
      {/* A failed refresh keeps the rows it could not refresh, so it has to say so. */}
      {request.error && rows ? (
        <LoadError error={request.error} onRetry={reload} />
      ) : null}
      {content}
      <Outlet context={outletContext} />
    </PageContainer>
  );
}

function StatusCard({
  state,
  rows,
  canUpdate,
  reload,
  search,
}: {
  readonly state: TicketState;
  readonly rows: readonly Substatus[];
  readonly canUpdate: boolean;
  readonly reload: () => void;
  readonly search: string;
}): ReactElement {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const api = useApiClient();
  const toaster = useToaster();
  const format = useTicketFormat();
  const titleRef = useRef<HTMLDivElement>(null);
  const [deletion, setDeletion] = useState<{
    readonly open: boolean;
    readonly target: DeleteTarget | null;
  }>({ open: false, target: null });
  // After a reorder, focus returns to the moved row's menu button once the card shows the new order (A6).
  // Moving a row moves its DOM node, which drops focus, so this waits until the row shows at its new place.
  const focusRowRef = useRef<{ id: string; index: number } | null>(null);
  useEffect(() => {
    const target = focusRowRef.current;
    if (!target || rows[target.index]?.id !== target.id) return;
    const id = target.id;
    const button = document.querySelector<HTMLElement>(
      `[data-row-menu="${CSS.escape(id)}"]`,
    );
    if (button) {
      button.focus();
      focusRowRef.current = null;
    }
  }, [rows]);

  const patch = useCallback(
    async (row: Substatus, json: Record<string, unknown>) =>
      api.request<{ data: Substatus }>({
        path: `ticketSubstatuses/${encodeURIComponent(row.id)}`,
        method: 'PATCH',
        json: { version: row.version, ...json },
      }),
    [api],
  );
  const failureToast = useCallback(
    (error: unknown, fallback: string) => {
      toaster.show({
        type: 'error',
        title: changedRecord(error)
          ? t('support.saveError.changed')
          : reasonOf(error) === 'DEFAULT_NEEDS_TIME'
            ? t('ticketStatuses.defaultNeedsTime')
            : reasonOf(error) === 'DEFAULT_REQUIRED'
              ? t('ticketStatuses.form.defaultRequired')
              : statusOf(error) === 403
                ? t('support.saveError.forbidden')
                : fallback,
      });
    },
    [t, toaster],
  );

  const move = useCallback(
    async (index: number, offset: -1 | 1) => {
      const row = rows[index];
      const neighbour = rows[index + offset];
      if (!row || !neighbour) return;
      try {
        if (row.sort === neighbour.sort) {
          await patch(row, { sort: neighbour.sort + offset });
        } else {
          await patch(row, { sort: neighbour.sort });
          await patch(neighbour, { sort: row.sort });
        }
        focusRowRef.current = { id: row.id, index: index + offset };
      } catch (error: unknown) {
        failureToast(error, t('ticketStatuses.reorderFailed'));
      } finally {
        reload();
      }
    },
    [rows, patch, failureToast, reload, t],
  );

  const setDefault = useCallback(
    async (item: Substatus, name: string) => {
      try {
        await patch(item, { isDefault: true });
        toaster.show({
          type: 'success',
          title: t('ticketStatuses.defaultSet', { name }),
        });
      } catch (error: unknown) {
        failureToast(error, t('support.saveError.failed'));
      } finally {
        reload();
      }
    },
    [patch, toaster, t, failureToast, reload],
  );

  const columns = useMemo<ColumnDef<Substatus>[]>(() => {
    const countFormat = new Intl.NumberFormat(locale);
    const list: ColumnDef<Substatus>[] = [
      {
        id: 'name',
        enableSorting: false,
        header: t('ticketStatuses.fields.name'),
        cell: ({ row }) => (
          <div className='flex min-w-0 flex-col gap-1'>
            <span className='flex min-w-0 flex-wrap items-center gap-2'>
              <span className='font-medium break-words'>
                {format.substatusName(row.original)}
              </span>
              {row.original.builtIn ? (
                <StatusBadge size='sm'>
                  {t('ticketStatuses.builtIn')}
                </StatusBadge>
              ) : null}
            </span>
            {row.original.needsPausedUntil ? (
              <span className='text-xs text-muted-foreground'>
                {t('ticketStatuses.scheduledHint')}
              </span>
            ) : null}
          </div>
        ),
      },
      {
        id: 'default',
        enableSorting: false,
        header: () => t('ticketStatuses.default'),
        cell: ({ row }) =>
          row.original.isDefault ? (
            <StatusBadge tone='info' size='sm'>
              {t('ticketStatuses.default')}
            </StatusBadge>
          ) : null,
      },
      {
        id: 'enabled',
        enableSorting: false,
        header: () => t('ticketStatuses.fields.enabled'),
        cell: ({ row }) =>
          canUpdate && row.original.isDefault ? (
            <Tooltip>
              <TooltipTrigger
                render={<span tabIndex={0} className='inline-flex' />}
              >
                <Switch
                  checked={row.original.enabled}
                  disabled
                  aria-label={t('ticketStatuses.fields.enabled')}
                />
              </TooltipTrigger>
              <TooltipContent>
                {t('ticketStatuses.defaultLocked')}
              </TooltipContent>
            </Tooltip>
          ) : (
            <InlineSwitch
              id={`substatus-enabled-${row.original.id}`}
              label={t('ticketStatuses.fields.enabled')}
              checked={row.original.enabled}
              editable={canUpdate}
              onSave={async (checked) => {
                const name = format.substatusName(row.original);
                try {
                  await patch(row.original, { enabled: checked });
                  toaster.show({
                    type: 'success',
                    title: checked
                      ? t('ticketStatuses.enabledToast', { name })
                      : t('ticketStatuses.disabledToast', { name }),
                  });
                } catch (error: unknown) {
                  failureToast(error, t('support.saveError.failed'));
                } finally {
                  reload();
                }
              }}
            />
          ),
      },
      {
        accessorKey: 'ticketCount',
        enableSorting: false,
        header: () => (
          <div className='flex justify-end'>
            {t('ticketStatuses.fields.ticketCount')}
          </div>
        ),
        cell: ({ row }) => (
          <div className='text-right tabular-nums'>
            {countFormat.format(row.original.ticketCount)}
          </div>
        ),
      },
    ];
    if (canUpdate)
      list.push({
        id: 'actions',
        enableSorting: false,
        header: () => (
          <span className='sr-only'>{t('support.actions.label')}</span>
        ),
        cell: ({ row }) => {
          const item = row.original;
          const index = rows.findIndex((entry) => entry.id === item.id);
          const name = format.substatusName(item);
          return (
            <div className='flex justify-end'>
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant='ghost'
                      size='icon-sm'
                      data-row-menu={item.id}
                      aria-label={t('support.actions.more', { name })}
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
                            pathname: `${encodeURIComponent(item.id)}/edit`,
                            search,
                          }}
                        />
                      }
                    >
                      <PencilIcon />
                      {t('support.actions.edit')}
                    </DropdownMenuItem>
                    {!item.isDefault && !item.needsPausedUntil ? (
                      <DropdownMenuItem
                        onClick={() => void setDefault(item, name)}
                      >
                        <StarIcon />
                        {t('ticketStatuses.setDefault')}
                      </DropdownMenuItem>
                    ) : null}
                    {index > 0 ? (
                      <DropdownMenuItem onClick={() => void move(index, -1)}>
                        <ArrowUpIcon />
                        {t('ticketStatuses.moveUp')}
                      </DropdownMenuItem>
                    ) : null}
                    {index < rows.length - 1 ? (
                      <DropdownMenuItem onClick={() => void move(index, 1)}>
                        <ArrowDownIcon />
                        {t('ticketStatuses.moveDown')}
                      </DropdownMenuItem>
                    ) : null}
                  </DropdownMenuGroup>
                  {item.builtIn ? null : (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuGroup>
                        {item.isDefault ? (
                          <Tooltip>
                            <TooltipTrigger render={<div />}>
                              <DropdownMenuItem variant='destructive' disabled>
                                <Trash2Icon />
                                {t('support.actions.delete')}
                              </DropdownMenuItem>
                            </TooltipTrigger>
                            <TooltipContent>
                              {t('ticketStatuses.defaultNoDelete')}
                            </TooltipContent>
                          </Tooltip>
                        ) : (
                          <DropdownMenuItem
                            variant='destructive'
                            onClick={() =>
                              setDeletion({
                                open: true,
                                target: {
                                  name,
                                  path: `ticketSubstatuses/${encodeURIComponent(item.id)}`,
                                },
                              })
                            }
                          >
                            <Trash2Icon />
                            {t('support.actions.delete')}
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuGroup>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        },
      });
    return list;
  }, [
    canUpdate,
    failureToast,
    format,
    locale,
    move,
    patch,
    reload,
    rows,
    search,
    setDefault,
    t,
    toaster,
  ]);

  return (
    <Card>
      <CardHeader>
        <CardTitle ref={titleRef} tabIndex={-1} className='outline-none'>
          {t(`ticketStatuses.cards.${state}`)}
        </CardTitle>
        <CardDescription>
          {t(`ticketStatuses.cards.${state}Description`)}
        </CardDescription>
        {canUpdate ? (
          <CardAction>
            <Button
              variant='outline'
              size='sm'
              nativeButton={false}
              render={<Link to={{ pathname: `${state}/new`, search }} />}
            >
              <PlusIcon data-icon='inline-start' />
              {t('ticketStatuses.add')}
            </Button>
          </CardAction>
        ) : null}
      </CardHeader>
      <CardContent>
        {/* From sm up, a fixed layout with every column but the name 7rem wide, so the three cards' tables line up;
            on a phone the tables scroll like the others (F7, design §12). */}
        <DataTable
          className='sm:[&_table]:table-fixed sm:[&_th:not(:first-child)]:w-28'
          columns={columns}
          data={rows}
          getRowId={(row) => row.id}
          pagination={false}
          showSelectedCount={false}
        />
      </CardContent>
      <DeleteDialog
        open={deletion.open}
        onOpenChange={(open) =>
          setDeletion((current) => ({ ...current, open }))
        }
        target={deletion.target}
        title={(name) => t('ticketStatuses.delete.title', { name })}
        description={t('ticketStatuses.delete.description')}
        success={(name) => t('ticketStatuses.delete.success', { name })}
        refusals={{
          SUBSTATUS_IN_USE: t('ticketStatuses.delete.inUse'),
          SUBSTATUS_BUILT_IN: t('ticketStatuses.delete.builtIn'),
          DEFAULT_REQUIRED: t('ticketStatuses.defaultNoDelete'),
        }}
        onDeleted={() => {
          setDeletion((current) => ({ ...current, open: false }));
          reload();
          requestAnimationFrame(() => titleRef.current?.focus());
        }}
        onUncertain={reload}
      />
    </Card>
  );
}
