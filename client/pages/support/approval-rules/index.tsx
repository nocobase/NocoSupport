import { useApiClient, useToaster } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ColumnDef } from '@tanstack/react-table';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  MoreHorizontalIcon,
  PencilIcon,
  PlusIcon,
  RouteIcon,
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
import { Alert, AlertDescription } from '#components/ui/alert';
import { Button } from '#components/ui/button';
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

import { useApprovalFormat } from '../approvals/format.js';
import type { ApprovalRule } from '../approvals/types.js';
import { DeleteDialog, type DeleteTarget } from '../delete-dialog.js';
import { changedRecord, isUncertain, statusOf } from '../errors.js';
import { ConfirmSwitch } from '../confirm-switch.js';
import { LoadError } from '../load-error.js';
import { TableSkeleton } from '../skeletons.js';
import type { ListOutletContext } from '../types.js';

const PAGE_SIZES = [50, 100] as const;

/**
 * Route `/settings/approval-rules` (design §3.10): who approves what, in matching order — on submission the first
 * enabled rule from the top whose item and minimum amount match picks the approver. The order is the list's own and
 * no column sorts (§12). A move sends the whole order to the atomic reorder endpoint, so a half-done move never
 * shows; a stale version is refused with nothing moved.
 */
export default function ApprovalRulesPage(): ReactElement {
  const { t } = useTranslation();
  const location = useLocation();
  const api = useApiClient();
  const toaster = useToaster();
  const format = useApprovalFormat();
  const headingRef = useRef<HTMLSpanElement>(null);
  const update = useCan({
    resource: { type: 'settings', id: 'support.approvalRules' },
    action: 'update',
  });
  const canUpdate = update.can;

  const { active } = useListLocation();
  const request = useListData<{ data: ApprovalRule[] }>('approvalRules', {
    active,
    keepPreviousData: true,
  });
  const rows = request.data?.data;
  const tableState = useTableUrlState({
    active,
    revision: request.revision,
    defaultPageSize: 50,
    pageSizeOptions: PAGE_SIZES,
    sortColumns: [],
    defaultSorting: [],
    rowCount: !request.loading && !request.error ? rows?.length : undefined,
  });
  const { reload, replaceData } = request;
  const loading = request.loading && active;
  const error = tableState.error ?? request.error;
  const outletContext = useMemo<ListOutletContext>(
    () => ({ reload, afterDelete: reload }),
    [reload],
  );

  const [deletion, setDeletion] = useState<{
    readonly open: boolean;
    readonly target: DeleteTarget | null;
  }>({ open: false, target: null });

  const orderOf = useCallback(
    (rule: ApprovalRule) => (rows ? rows.indexOf(rule) + 1 : 0),
    [rows],
  );

  const failureToast = useCallback(
    (failure: unknown, fallback: string) =>
      toaster.show({
        type: 'error',
        title: changedRecord(failure)
          ? t('approvalRules.moveChanged')
          : statusOf(failure) === 403
            ? t('support.saveError.forbidden')
            : isUncertain(failure)
              ? t('support.saveError.unclear')
              : fallback,
      }),
    [t, toaster],
  );

  const toggle = useCallback(
    async (rule: ApprovalRule, enabled: boolean): Promise<void> => {
      const order = orderOf(rule);
      try {
        await api.request({
          path: `approvalRules/${encodeURIComponent(rule.id)}`,
          method: 'PATCH',
          json: { version: rule.version, enabled },
        });
        toaster.show({
          type: 'success',
          title: enabled
            ? t('approvalRules.enabledToast', { order })
            : t('approvalRules.disabledToast', { order }),
        });
      } catch (failure: unknown) {
        failureToast(failure, t('support.saveError.failed'));
      } finally {
        reload();
      }
    },
    [api, failureToast, orderOf, reload, t, toaster],
  );

  // After a move, the moved row's menu button takes the focus at its new place (A6), once the list shows it.
  const focusRuleRef = useRef<string | null>(null);
  useEffect(() => {
    const id = focusRuleRef.current;
    if (!id || loading) return;
    const button = document.querySelector<HTMLElement>(
      `[data-rule-menu="${CSS.escape(id)}"]`,
    );
    if (!button) return;
    focusRuleRef.current = null;
    button.focus();
  }, [rows, loading]);

  const move = useCallback(
    async (rule: ApprovalRule, offset: -1 | 1): Promise<void> => {
      if (!rows) return;
      const index = rows.indexOf(rule);
      const target = index + offset;
      if (index < 0 || target < 0 || target >= rows.length) return;
      const order = [...rows];
      const moved = order[index];
      const other = order[target];
      if (!moved || !other) return;
      order[index] = other;
      order[target] = moved;
      focusRuleRef.current = rule.id;
      try {
        const { data } = await api.request<{ data: ApprovalRule[] }>({
          path: 'approvalRules/reorder',
          method: 'POST',
          json: {
            order: order.map((item) => ({
              id: item.id,
              version: item.version,
            })),
          },
        });
        replaceData({ data });
      } catch (failure: unknown) {
        failureToast(failure, t('approvalRules.moveFailed'));
        reload();
      }
    },
    [api, failureToast, reload, replaceData, rows, t],
  );

  const columns = useMemo<ColumnDef<ApprovalRule>[]>(() => {
    const list: ColumnDef<ApprovalRule>[] = [
      {
        id: 'order',
        enableHiding: false,
        enableSorting: false,
        header: t('approvalRules.fields.order'),
        cell: ({ row }) => (
          <span className='tabular-nums'>{row.index + 1}</span>
        ),
      },
      {
        id: 'item',
        enableSorting: false,
        header: t('approvalRules.fields.item'),
        cell: ({ row }) => {
          const { item } = row.original;
          return (
            <span className='flex flex-wrap items-center gap-2'>
              <span>
                {item ? format.itemName(item) : t('approvals.anyItem')}
              </span>
              {item && !item.enabled ? (
                <StatusBadge size='sm' tone='warning'>
                  {t('approvalRules.itemDisabled')}
                </StatusBadge>
              ) : null}
            </span>
          );
        },
      },
      {
        id: 'minAmount',
        enableSorting: false,
        header: t('approvalRules.fields.minAmount'),
        cell: ({ row }) => (
          <span className='whitespace-nowrap tabular-nums'>
            {row.original.minAmount === null
              ? t('approvals.anyAmount')
              : t('approvalRules.minAmountValue', {
                  amount: format.amount(row.original.minAmount),
                })}
          </span>
        ),
      },
      {
        id: 'approver',
        enableSorting: false,
        header: t('approvalRules.fields.approver'),
        cell: ({ row }) => {
          const { approver } = row.original;
          return (
            <span className='flex flex-col gap-1'>
              <span className='flex flex-wrap items-center gap-2'>
                <span>{approver.name ?? t('approvalRules.unknownPerson')}</span>
                {approver.enabled ? null : (
                  <StatusBadge size='sm' tone='warning'>
                    {t('approvalRules.approverDisabled')}
                  </StatusBadge>
                )}
              </span>
              {approver.enabled ? null : (
                <span className='text-xs text-muted-foreground'>
                  {t('approvalRules.approverDisabledHint')}
                </span>
              )}
            </span>
          );
        },
      },
      {
        id: 'enabled',
        enableSorting: false,
        header: t('approvalRules.fields.enabled'),
        // Turning a rule off asks first (I2; recorded with the preset workflows design §15), as Assignment rules does.
        cell: ({ row }) =>
          canUpdate ? (
            <ConfirmSwitch
              id={`approval-rule-enabled-${row.original.id}`}
              checked={row.original.enabled}
              // Named by the rule (A1), as the Assignment rules switches are.
              label={t('approvalRules.enableRule', { order: row.index + 1 })}
              confirmOff={{
                title: t('approvalRules.disable.title', {
                  order: row.index + 1,
                }),
                description: t('approvalRules.disable.description'),
                action: t('approvalRules.disable.confirm'),
              }}
              onChange={(checked) => toggle(row.original, checked)}
            />
          ) : (
            <span className='block py-1'>
              {row.original.enabled ? t('support.yes') : t('support.no')}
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
        cell: ({ row, table }) => {
          const rule = row.original;
          const order = row.index + 1;
          const last = table.getCoreRowModel().rows.length;
          return (
            <div className='flex justify-end'>
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant='ghost'
                      size='icon-sm'
                      data-rule-menu={rule.id}
                      aria-label={t('approvalRules.rowActions', { order })}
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
                    {/* At the ends the position is the reason (I7): disabled, no tooltip. */}
                    <DropdownMenuItem
                      disabled={order === 1}
                      onClick={() => void move(rule, -1)}
                    >
                      <ArrowUpIcon />
                      {t('approvalRules.moveUp')}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      disabled={order === last}
                      onClick={() => void move(rule, 1)}
                    >
                      <ArrowDownIcon />
                      {t('approvalRules.moveDown')}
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
                            name: String(order),
                            path: `approvalRules/${encodeURIComponent(rule.id)}`,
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
  }, [canUpdate, format, location.search, move, t, toggle]);

  const createButton = (
    <Button
      render={<Link to={{ pathname: 'new', search: location.search }} />}
      nativeButton={false}
    >
      <PlusIcon data-icon='inline-start' />
      {t('approvalRules.new')}
    </Button>
  );

  let content: ReactElement;
  if (error) {
    content = <LoadError error={error} onRetry={reload} />;
  } else if (rows === undefined) {
    content = <TableSkeleton />;
  } else if (rows.length === 0) {
    content = (
      <Empty className='min-h-48 border border-dashed'>
        <EmptyHeader>
          <EmptyMedia variant='icon'>
            <RouteIcon />
          </EmptyMedia>
          <EmptyTitle>{t('approvalRules.empty.title')}</EmptyTitle>
          <EmptyDescription>
            {canUpdate
              ? t('approvalRules.empty.description')
              : t('approvalRules.empty.readOnly')}
          </EmptyDescription>
        </EmptyHeader>
        {canUpdate ? <EmptyContent>{createButton}</EmptyContent> : null}
      </Empty>
    );
  } else {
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
  }

  return (
    <PageContainer>
      <PageHeader
        title={
          // After a delete, focus lands here (A6): the deleted row and its menu are gone.
          <span ref={headingRef} tabIndex={-1} className='outline-none'>
            {t('approvalRules.title')}
          </span>
        }
        description={
          <>
            {t('approvalRules.description')}
            {canUpdate || update.isPending ? (
              <span className='block'>{t('approvalRules.note')}</span>
            ) : null}
          </>
        }
        actions={
          canUpdate && rows !== undefined && !error && rows.length > 0
            ? createButton
            : null
        }
      />
      {!update.isPending && !canUpdate ? (
        <Alert>
          <AlertDescription>
            {t('approvalRules.note')} {t('approvalRules.readOnly')}
          </AlertDescription>
        </Alert>
      ) : null}
      {content}
      <DeleteDialog
        open={deletion.open}
        onOpenChange={(open) =>
          setDeletion((current) => ({ ...current, open }))
        }
        target={deletion.target}
        title={(order) => t('approvalRules.delete.title', { order })}
        description={t('approvalRules.delete.description')}
        success={(order) => t('approvalRules.delete.done', { order })}
        onDeleted={() => {
          setDeletion((current) => ({ ...current, open: false }));
          reload();
        }}
        onUncertain={reload}
        deletedFocusRef={headingRef}
      />
      {/* The new and edit dialogs open over the list. */}
      <Outlet context={outletContext} />
    </PageContainer>
  );
}
