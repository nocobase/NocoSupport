import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useLocale, useTranslation } from '@nocobase/i18n/client';
import type { ColumnDef } from '@tanstack/react-table';
import {
  LayersIcon,
  MoreHorizontalIcon,
  PencilIcon,
  Trash2Icon,
} from 'lucide-react';
import { type ReactElement, useCallback, useMemo, useState } from 'react';
import { Link, Outlet, useLocation, useOutletContext } from 'react-router';

import { DataTable } from '#components/data-table';
import { cn } from 'cn';
import { QuickCreateService } from '../../company-services/quick-create.js';
import { DataTableColumnHeader } from '#components/data-table/column-header';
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
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '#components/ui/empty';
import { useListData } from '#hooks/use-list-data';

import { ServiceTermBadge } from '../../badges.js';
import { DeleteDialog, type DeleteTarget } from '../../delete-dialog.js';
import { LoadError } from '../../load-error.js';
import { TableSkeleton } from '../../skeletons.js';
import { TruncatedText } from '../../truncated.js';
import type {
  CompanyPageOutletContext,
  CompanyService,
  CompanyServicesOutletContext,
} from '../../types.js';
import { fromDateOnly } from '../../values.js';

/**
 * Tab `services` of a company's page: every service the company bought, latest end date first, not paginated
 * (design §3). Its status is the server's for today, and does not change within a day, so there is no Refresh (R4).
 */
export default function CompanyServicesTab(): ReactElement {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const location = useLocation();
  const pageContext = useOutletContext<CompanyPageOutletContext>();
  const { company, reloadCompany, focusTitle } = pageContext;
  const createPermission = useCan({
    resource: { type: 'composite', id: 'support.companyServices' },
    action: 'create',
  });
  const editPermission = useCan({
    resource: { type: 'composite', id: 'support.companyServices' },
    action: 'edit',
  });
  const deletePermission = useCan({
    resource: { type: 'composite', id: 'support.companyServices' },
    action: 'delete',
  });
  const canEdit = editPermission.can;
  const canDelete = deletePermission.can;

  const request = useListData<{ data: CompanyService[] }>(
    `companies/${encodeURIComponent(company.id)}/services`,
    { keepPreviousData: true },
  );
  const { reload, loading, error } = request;
  const rows = request.data?.data;

  const outletContext = useMemo<CompanyServicesOutletContext>(
    () => ({ ...pageContext, reloadServices: reload }),
    [pageContext, reload],
  );

  const [deletion, setDeletion] = useState<{
    readonly open: boolean;
    readonly target: DeleteTarget | null;
  }>({ open: false, target: null });
  const reloadAll = useCallback(() => {
    reload();
    reloadCompany();
  }, [reload, reloadCompany]);

  const dateFormat = useMemo(
    () => new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }),
    [locale],
  );
  const formatDay = useCallback(
    (value: string) => {
      const date = fromDateOnly(value);
      return date ? dateFormat.format(date) : value;
    },
    [dateFormat],
  );

  const columns = useMemo<ColumnDef<CompanyService>[]>(() => {
    const list: ColumnDef<CompanyService>[] = [
      {
        id: 'service',
        enableHiding: false,
        enableSorting: false,
        header: t('companyServices.field.service'),
        cell: ({ row }) => (
          <TruncatedText
            className='max-w-56 font-medium'
            value={row.original.service?.name}
          />
        ),
      },
      {
        accessorKey: 'startDate',
        enableHiding: false,
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            title={t('companyServices.field.startDate')}
          />
        ),
        cell: ({ row }) => (
          <span className='whitespace-nowrap'>
            {formatDay(row.original.startDate)}
          </span>
        ),
      },
      {
        accessorKey: 'endDate',
        enableHiding: false,
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            title={t('companyServices.field.endDate')}
          />
        ),
        cell: ({ row }) => (
          <span className='whitespace-nowrap'>
            {formatDay(row.original.endDate)}
          </span>
        ),
      },
      {
        accessorKey: 'status',
        enableSorting: false,
        header: t('companyServices.field.status'),
        cell: ({ row }) => <ServiceTermBadge status={row.original.status} />,
      },
    ];
    if (canEdit || canDelete)
      list.push({
        id: 'actions',
        enableHiding: false,
        enableSorting: false,
        header: () => (
          <span className='sr-only'>{t('support.actions.label')}</span>
        ),
        cell: ({ row }) => {
          const name = row.original.service?.name ?? '';
          return (
            <div className='flex justify-end'>
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant='ghost'
                      size='icon-sm'
                      className='-mr-1.5'
                      aria-label={t('support.actions.more', { name })}
                    />
                  }
                >
                  <MoreHorizontalIcon />
                </DropdownMenuTrigger>
                <DropdownMenuContent align='end' className='w-auto min-w-40'>
                  {canEdit ? (
                    <DropdownMenuGroup>
                      {/* The edit dialog is this tab's child route: it opens over the tab (I9). */}
                      <DropdownMenuItem
                        render={
                          <Link
                            to={{
                              pathname: `${encodeURIComponent(row.original.id)}/edit`,
                              search: location.search,
                            }}
                          />
                        }
                      >
                        <PencilIcon />
                        {t('support.actions.edit')}
                      </DropdownMenuItem>
                    </DropdownMenuGroup>
                  ) : null}
                  {canEdit && canDelete ? <DropdownMenuSeparator /> : null}
                  {canDelete ? (
                    <DropdownMenuGroup>
                      <DropdownMenuItem
                        variant='destructive'
                        onClick={() =>
                          setDeletion({
                            open: true,
                            target: {
                              name,
                              path: `companyServices/${encodeURIComponent(row.original.id)}`,
                            },
                          })
                        }
                      >
                        <Trash2Icon />
                        {t('support.actions.delete')}
                      </DropdownMenuItem>
                    </DropdownMenuGroup>
                  ) : null}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        },
      });
    return list;
  }, [canEdit, canDelete, formatDay, location.search, t]);

  let content: ReactElement;
  if (error) {
    content = <LoadError error={error} onRetry={reload} />;
  } else if (rows === undefined) {
    content = <TableSkeleton rows={3} />;
  } else if (rows.length === 0) {
    content = (
      <Empty className='min-h-48 border border-dashed'>
        <EmptyHeader>
          <EmptyMedia variant='icon'>
            <LayersIcon />
          </EmptyMedia>
          <EmptyTitle>{t('companyServices.empty.title')}</EmptyTitle>
          <EmptyDescription>
            {createPermission.can
              ? t('companyServices.empty.description')
              : t('support.noCreatePermission')}
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  } else {
    content = (
      <DataTable
        columns={columns}
        data={rows}
        getRowId={(row) => row.id}
        pagination={false}
        showSelectedCount={false}
        loading={loading}
        // Ruled, as the company's tickets are; under the tabs' own rule, no second one over the titles.
        variant='ruled'
        // On a phone each service is a ruled row of two lines rather than a table wider than the screen: its name with
        // its status, then its term, with its menu at the right.
        renderCard={(row, card) => (
          <div className='flex min-w-0 items-center gap-3 border-b px-4 py-3 text-sm sm:px-6'>
            <div className='flex min-w-0 flex-1 flex-col gap-1'>
              <div className='flex min-w-0 items-center gap-2'>
                <span className='truncate font-medium'>
                  {row.original.service?.name}
                </span>
                <ServiceTermBadge status={row.original.status} />
              </div>
              <span className='text-xs whitespace-nowrap text-muted-foreground'>
                {formatDay(row.original.startDate)} –{' '}
                {formatDay(row.original.endDate)}
              </span>
            </div>
            {card.actions}
          </div>
        )}
        // On a phone too: its cards start right under the tabs' rule, with none of their own above.
        className={cn(
          '[&_[data-slot=table-header]_[data-slot=table-row]]:border-t-0!',
          'max-md:-mt-4 [&_ul:has(>[data-slot=data-table-card])]:border-t-0',
        )}
      />
    );
  }

  return (
    <>
      {/* Add service in place at the head of the list, as New contact heads the Contacts tab, the empty one too; under
          the tabs' own rule it draws none above it. */}
      {rows !== undefined && !error && createPermission.can ? (
        <div className='[&>[data-slot=quick-create]]:border-t-0 max-md:[&>[data-slot=quick-create]]:-mt-4'>
          <QuickCreateService
            company={{ id: company.id, name: company.name }}
            onChanged={reloadAll}
          />
        </div>
      ) : null}
      {content}
      <DeleteDialog
        open={deletion.open}
        onOpenChange={(open) =>
          setDeletion((current) => ({ ...current, open }))
        }
        target={deletion.target}
        title={(name) => t('companyServices.delete.title', { name })}
        description={t('companyServices.delete.description')}
        success={(name) => t('companyServices.delete.success', { name })}
        onDeleted={() => {
          setDeletion((current) => ({ ...current, open: false }));
          reloadAll();
          focusTitle();
        }}
        onUncertain={reloadAll}
      />
      {/* The add and edit dialogs open over this tab. */}
      <Outlet context={outletContext} />
    </>
  );
}
