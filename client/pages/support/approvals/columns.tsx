import { useTranslation } from '@nocobase/i18n/client';
import type { ColumnDef } from '@tanstack/react-table';
import { useMemo } from 'react';
import { useLocation } from 'react-router';

import { DataTableColumnHeader } from '#components/data-table/column-header';
import { RecordLink } from '#components/record-link';

import { ApprovalStatusBadge } from '../badges.js';
import { TruncatedText } from '../truncated.js';
import { useApprovalFormat } from './format.js';
import type { ApprovalSummary } from './types.js';

/** The sortable columns, by the server's sort names: the header id is what the URL keeps (`sort=submittedAt`). */
export const APPROVAL_SORTABLE = [
  'number',
  'amount',
  'status',
  'submittedAt',
  'updatedAt',
] as const;

/**
 * The approvals list's columns (design §3.2): the number opens the approval over the list; the ticket is text (one
 * link per row); the amount is right-aligned with separators (T1.6). Item, ticket and people do not sort: they live
 * in other tables (T1.8). The status sorts by its stored code.
 */
export function useApprovalColumns(): ColumnDef<ApprovalSummary>[] {
  const { t } = useTranslation();
  const location = useLocation();
  const format = useApprovalFormat();
  return useMemo<ColumnDef<ApprovalSummary>[]>(() => {
    const time = (iso: string | null) =>
      iso ? (
        <time
          dateTime={iso}
          title={format.fullDateTime(iso)}
          // Wraps to a second line rather than pushing the table wider than its card in English (A4).
          className='text-muted-foreground'
        >
          {format.dateTime(iso)}
        </time>
      ) : (
        <span className='text-muted-foreground'>—</span>
      );
    return [
      {
        id: 'number',
        accessorKey: 'number',
        enableHiding: false,
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            title={t('approvals.fields.number')}
          />
        ),
        cell: ({ row }) => (
          <RecordLink
            className='whitespace-nowrap'
            to={{
              pathname: encodeURIComponent(row.original.id),
              search: location.search,
            }}
          >
            {format.number(row.original.number)}
          </RecordLink>
        ),
      },
      {
        id: 'item',
        enableSorting: false,
        header: t('approvals.fields.item'),
        cell: ({ row }) => (
          <TruncatedText
            className='max-w-32'
            value={format.itemName(row.original.item)}
          />
        ),
      },
      {
        id: 'amount',
        accessorKey: 'amount',
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            title={t('approvals.fields.amount')}
            className='justify-end text-right'
          />
        ),
        cell: ({ row }) => (
          <div className='text-right whitespace-nowrap tabular-nums'>
            {row.original.amount === null ? (
              <span className='text-muted-foreground'>—</span>
            ) : (
              format.amount(row.original.amount)
            )}
          </div>
        ),
      },
      {
        id: 'ticket',
        enableSorting: false,
        header: t('approvals.fields.ticket'),
        cell: ({ row }) =>
          row.original.ticket ? (
            // F7: a long title must not push the table; the full text shows on hover (T1.11).
            <TruncatedText
              className='max-w-40'
              value={`${format.ticketNumber(row.original.ticket.number)} · ${row.original.ticket.title}`}
            />
          ) : (
            <span className='text-muted-foreground'>—</span>
          ),
      },
      {
        id: 'applicant',
        enableSorting: false,
        header: t('approvals.fields.applicant'),
        cell: ({ row }) => (
          <TruncatedText
            className='max-w-32'
            value={row.original.applicant?.name}
          />
        ),
      },
      {
        id: 'approver',
        enableSorting: false,
        header: t('approvals.fields.approver'),
        cell: ({ row }) => (
          <TruncatedText
            className='max-w-32'
            value={row.original.approver?.name}
          />
        ),
      },
      {
        id: 'status',
        accessorKey: 'status',
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            title={t('approvals.fields.status')}
          />
        ),
        cell: ({ row }) => <ApprovalStatusBadge status={row.original.status} />,
      },
      {
        id: 'submittedAt',
        accessorKey: 'submittedAt',
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            title={t('approvals.fields.submittedAt')}
          />
        ),
        cell: ({ row }) => time(row.original.submittedAt),
      },
      {
        id: 'updatedAt',
        accessorKey: 'updatedAt',
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            title={t('approvals.fields.updatedAt')}
          />
        ),
        cell: ({ row }) => time(row.original.updatedAt),
      },
    ];
  }, [t, format, location.search]);
}
