import { useApiClient, useToaster } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useLocale, useTranslation } from '@nocobase/i18n/client';
import type { ColumnDef } from '@tanstack/react-table';
import {
  ListTreeIcon,
  MoreHorizontalIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
} from 'lucide-react';
import {
  type ReactElement,
  useCallback,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Link, Outlet, useLocation } from 'react-router';

import { DataTable } from '#components/data-table';
import { DataTableColumnHeader } from '#components/data-table/column-header';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { RecordLink } from '#components/record-link';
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
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '#components/ui/tooltip';
import { useListData } from '#hooks/use-list-data';
import { useListLocation } from '#hooks/use-list-location';
import { useTableUrlState } from '#hooks/use-table-url-state';

import { useApprovalFormat } from '../approvals/format.js';
import type { ApprovalItem } from '../approvals/types.js';
import { DeleteDialog, type DeleteTarget } from '../delete-dialog.js';
import { changedRecord, isUncertain, statusOf } from '../errors.js';
import { InlineSwitch } from '../inline-fields.js';
import { LoadError } from '../load-error.js';
import { TableSkeleton } from '../skeletons.js';
import type { ListOutletContext } from '../types.js';

const PAGE_SIZES = [10, 20, 50] as const;
const SORTABLE = ['sort', 'approvalCount'] as const;

/**
 * Route `/settings/approval-items`: what an approval can be for (design §3.9). Opened with the settings item's `read`;
 * changes need `update`. Ordered by Sort order by default, the order the form's Select uses, as Tags (§12). No search: a
 * handful of rows.
 */
export default function ApprovalItemsPage(): ReactElement {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const location = useLocation();
  const api = useApiClient();
  const toaster = useToaster();
  const format = useApprovalFormat();
  const headingRef = useRef<HTMLSpanElement>(null);
  const update = useCan({
    resource: { type: 'settings', id: 'support.approvalItems' },
    action: 'update',
  });
  const canUpdate = update.can;

  const { active } = useListLocation();
  const request = useListData<{ data: ApprovalItem[] }>('approvalItems', {
    active,
    keepPreviousData: true,
  });
  const rows = request.data?.data;
  const tableState = useTableUrlState({
    active,
    revision: request.revision,
    defaultPageSize: 20,
    pageSizeOptions: PAGE_SIZES,
    sortColumns: SORTABLE,
    defaultSorting: [{ id: 'sort', desc: false }],
    rowCount: !request.loading && !request.error ? rows?.length : undefined,
  });
  const { reload } = request;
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

  const toggle = useCallback(
    async (item: ApprovalItem, enabled: boolean): Promise<void> => {
      const name = format.itemName(item);
      try {
        await api.request({
          path: `approvalItems/${encodeURIComponent(item.id)}`,
          method: 'PATCH',
          json: { version: item.version, enabled },
        });
        toaster.show({
          type: 'success',
          title: enabled
            ? t('approvalItems.enabledToast', { name })
            : t('approvalItems.disabledToast', { name }),
        });
      } catch (failure: unknown) {
        // The PATCH carries the version: a retry would be refused, so an unknown outcome shows the state as it is.
        toaster.show({
          type: 'error',
          title: changedRecord(failure)
            ? t('support.saveError.changed')
            : statusOf(failure) === 403
              ? t('support.saveError.forbidden')
              : isUncertain(failure)
                ? t('support.saveError.unclear')
                : t('support.saveError.failed'),
        });
      } finally {
        reload();
      }
    },
    [api, format, reload, t, toaster],
  );

  const countFormat = useMemo(() => new Intl.NumberFormat(locale), [locale]);
  const columns = useMemo<ColumnDef<ApprovalItem>[]>(() => {
    const list: ColumnDef<ApprovalItem>[] = [
      {
        id: 'name',
        enableHiding: false,
        enableSorting: false,
        header: t('approvalItems.fields.name'),
        cell: ({ row }) => (
          <span className='flex max-w-64 min-w-0 items-center gap-2'>
            {canUpdate ? (
              <RecordLink
                className='truncate'
                to={{
                  pathname: `${encodeURIComponent(row.original.id)}/edit`,
                  search: location.search,
                }}
              >
                {format.itemName(row.original)}
              </RecordLink>
            ) : (
              <span className='truncate'>{format.itemName(row.original)}</span>
            )}
            {row.original.builtIn ? (
              <StatusBadge size='sm'>{t('approvalItems.builtIn')}</StatusBadge>
            ) : null}
          </span>
        ),
      },
      {
        accessorKey: 'approvalCount',
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            title={t('approvalItems.fields.approvalCount')}
            className='justify-end text-right'
          />
        ),
        cell: ({ row }) => (
          <div className='text-right tabular-nums'>
            {countFormat.format(row.original.approvalCount)}
          </div>
        ),
      },
      {
        accessorKey: 'sort',
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            title={t('approvalItems.fields.sort')}
            className='justify-end text-right'
          />
        ),
        cell: ({ row }) => (
          <div className='text-right tabular-nums'>
            {countFormat.format(row.original.sort)}
          </div>
        ),
      },
      {
        id: 'enabled',
        enableSorting: false,
        header: t('approvalItems.fields.enabled'),
        cell: ({ row }) => (
          <InlineSwitch
            id={`approval-item-enabled-${row.original.id}`}
            label={t('approvalItems.fields.enabled')}
            checked={row.original.enabled}
            editable={canUpdate}
            onSave={(checked) => toggle(row.original, checked)}
          />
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
          const item = row.original;
          const name = format.itemName(item);
          // Refused before asking (I7): a built-in, or an item approvals use; the server still decides a race.
          const blockedReason = item.builtIn
            ? t('approvalItems.delete.builtIn')
            : item.approvalCount > 0
              ? t('approvalItems.delete.inUse')
              : undefined;
          return (
            <div className='flex justify-end'>
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant='ghost'
                      size='icon-sm'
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
                            search: location.search,
                          }}
                        />
                      }
                    >
                      <PencilIcon />
                      {t('support.actions.edit')}
                    </DropdownMenuItem>
                  </DropdownMenuGroup>
                  <DropdownMenuSeparator />
                  <DropdownMenuGroup>
                    {blockedReason ? (
                      <Tooltip>
                        <TooltipTrigger render={<div />}>
                          <DropdownMenuItem variant='destructive' disabled>
                            <Trash2Icon />
                            {t('support.actions.delete')}
                          </DropdownMenuItem>
                        </TooltipTrigger>
                        <TooltipContent side='left'>
                          {blockedReason}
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
                              path: `approvalItems/${encodeURIComponent(item.id)}`,
                            },
                          })
                        }
                      >
                        <Trash2Icon />
                        {t('support.actions.delete')}
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        },
      });
    return list;
  }, [canUpdate, countFormat, format, location.search, t, toggle]);

  const createButton = (
    <Button
      render={<Link to={{ pathname: 'new', search: location.search }} />}
      nativeButton={false}
    >
      <PlusIcon data-icon='inline-start' />
      {t('approvalItems.new')}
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
            <ListTreeIcon />
          </EmptyMedia>
          <EmptyTitle>{t('approvalItems.empty.title')}</EmptyTitle>
          <EmptyDescription>
            {canUpdate
              ? t('approvalItems.empty.description')
              : t('approvalItems.empty.readOnly')}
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
            {t('approvalItems.title')}
          </span>
        }
        description={t('approvalItems.description')}
        actions={
          canUpdate && rows !== undefined && !error && rows.length > 0
            ? createButton
            : null
        }
      />
      {!update.isPending && !canUpdate ? (
        <Alert>
          <AlertDescription>{t('approvalItems.readOnly')}</AlertDescription>
        </Alert>
      ) : null}
      {content}
      <DeleteDialog
        open={deletion.open}
        onOpenChange={(open) =>
          setDeletion((current) => ({ ...current, open }))
        }
        target={deletion.target}
        title={(name) => t('approvalItems.delete.title', { name })}
        description={t('approvalItems.delete.description')}
        success={(name) => t('approvalItems.delete.done', { name })}
        refusals={{
          ITEM_IN_USE: t('approvalItems.delete.inUse'),
          ITEM_BUILT_IN: t('approvalItems.delete.builtIn'),
        }}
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
