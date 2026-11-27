import { useMemo, type ReactElement } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import type { To } from 'react-router';
import { RecordLink } from '#components/record-link';
import {
  DataTable,
  DataTableColumnHeader,
  type DataTableProps,
} from '#components/data-table';
import { Badge } from '#components/ui/badge';
import { Hint } from '#components/hint';

export interface RoleListRole {
  readonly key: string;
  readonly title: string;
  readonly to: To;
  readonly protected: boolean;
}

export interface RoleListProps {
  readonly roles: readonly RoleListRole[];
  readonly labels: {
    readonly name: string;
    readonly key: string;
    readonly type: string;
    readonly protected: string;
    readonly custom: string;
  };
  readonly ariaLabel?: string;
  /**
   * The host is refreshing these current roles. Pass false while another
   * control, such as a retry after a refresh failure, already announces the wait.
   */
  readonly loading?: boolean;
  readonly tableState?: Pick<
    DataTableProps<RoleListRole>,
    | 'paginationState'
    | 'onPaginationChange'
    | 'sortingState'
    | 'onSortingChange'
    | 'pageSizeOptions'
  >;
}

/** Standard role table; the host owns authorization, loading and filtering. */
export function RoleList({
  roles,
  labels,
  ariaLabel,
  loading = false,
  tableState,
}: RoleListProps): ReactElement {
  const columns = useMemo<ColumnDef<RoleListRole>[]>(
    () => [
      {
        accessorKey: 'title',
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title={labels.name} />
        ),
        cell: ({ row }) => (
          <RecordLink
            to={row.original.to}
            className='inline-block max-w-72 truncate align-middle'
            title={row.original.title}
          >
            {row.original.title}
          </RecordLink>
        ),
      },
      {
        accessorKey: 'key',
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title={labels.key} />
        ),
        cell: ({ row }) => (
          <Hint
            text={row.original.key}
            render={
              <span className='inline-block max-w-64 truncate align-middle text-muted-foreground' />
            }
          >
            {row.original.key}
          </Hint>
        ),
      },
      {
        accessorKey: 'protected',
        enableSorting: false,
        header: labels.type,
        cell: ({ row }) => (
          <Badge variant='secondary'>
            {row.original.protected ? labels.protected : labels.custom}
          </Badge>
        ),
      },
    ],
    [labels],
  );
  return (
    <div role='region' aria-label={ariaLabel}>
      <DataTable
        {...tableState}
        columns={columns}
        data={roles}
        getRowId={(role) => role.key}
        showSelectedCount={false}
        loading={loading}
      />
    </div>
  );
}
