import { useTranslation } from '@nocobase/i18n/client';
import type { ColumnDef } from '@tanstack/react-table';
import { useMemo } from 'react';
import { useLocation } from 'react-router';

import { DataTableColumnHeader } from '#components/data-table/column-header';

import { OverdueBadge, TaskStatusBadge } from '../badges.js';
import { useNow } from '../tickets/columns.js';
import { useTicketFormat } from '../tickets/format.js';
import { TruncatedLink, TruncatedText } from '../truncated.js';
import { taskLinkProps } from './task-link.js';
import { isOverdue, type TaskSummary } from './types.js';
import { dueText, dueTitle } from './due.js';
import { Hint } from '#components/hint';

export type TaskColumn =
  | 'number'
  | 'title'
  | 'status'
  | 'dueAt'
  | 'owner'
  | 'tickets'
  | 'updatedAt'
  | 'createdAt';

/** The sortable columns and the server's sort names: the header id is what the URL keeps (`sort=dueAt`). */
export const TASK_SORTABLE = [
  'status',
  'dueAt',
  'updatedAt',
  'createdAt',
] as const;

/**
 * The task columns the tasks list, My tickets → Tasks and a company's Tasks tab share (design §3.2). The title does
 * not sort: the database does not order Chinese by pinyin, which T1.8 allows. Owner and tickets do not sort either:
 * they live in other tables. The status sorts by its stored code.
 */
export function useTaskColumns({
  columns,
  sortable = [],
}: {
  readonly columns: readonly TaskColumn[];
  readonly sortable?: readonly TaskColumn[];
}): ColumnDef<TaskSummary>[] {
  const { t } = useTranslation();
  const location = useLocation();
  const format = useTicketFormat();
  // The overdue marker follows the clock between loads (design §3.11).
  const now = useNow();

  return useMemo(() => {
    const to = (task: TaskSummary) => ({
      pathname: encodeURIComponent(task.id),
      search: location.search,
    });
    const header = (
      id: TaskColumn,
      title: string,
    ): ColumnDef<TaskSummary>['header'] =>
      sortable.includes(id)
        ? ({ column }) => (
            <DataTableColumnHeader column={column} title={title} />
          )
        : title;
    const all: Record<TaskColumn, ColumnDef<TaskSummary>> = {
      number: {
        id: 'number',
        enableSorting: false,
        header: t('tasks.fields.number'),
        cell: ({ row }) => (
          <span className='whitespace-nowrap text-muted-foreground tabular-nums'>
            {t('tasks.numberLabel', { number: row.original.number })}
          </span>
        ),
      },
      title: {
        id: 'title',
        enableHiding: false,
        enableSorting: false,
        header: t('tasks.fields.title'),
        cell: ({ row }) => (
          // F7: a long title must not push the table (design §12).
          <TruncatedLink
            value={row.original.title}
            {...taskLinkProps(row.original, to(row.original))}
            className='max-w-80'
          />
        ),
      },
      // Sortable columns need an accessor, or TanStack reports them unsortable and the header stays plain.
      status: {
        id: 'status',
        accessorKey: 'status',
        enableSorting: sortable.includes('status'),
        header: header('status', t('tasks.fields.status')),
        cell: ({ row }) => <TaskStatusBadge status={row.original.status} />,
      },
      dueAt: {
        id: 'dueAt',
        accessorKey: 'dueAt',
        enableSorting: sortable.includes('dueAt'),
        header: header('dueAt', t('tasks.fields.dueAt')),
        cell: ({ row }) =>
          row.original.dueAt ? (
            <span className='flex items-center gap-2 whitespace-nowrap'>
              {isOverdue(row.original, now) ? <OverdueBadge /> : null}
              <Hint
                text={dueTitle(format, row.original.dueAt)}
                render={<time dateTime={row.original.dueAt} />}
              >
                {dueText(format, row.original.dueAt)}
              </Hint>
            </span>
          ) : (
            <span className='text-muted-foreground'>—</span>
          ),
      },
      owner: {
        id: 'owner',
        enableSorting: false,
        header: t('tasks.fields.owner'),
        cell: ({ row }) => (
          <TruncatedText
            className='max-w-32'
            value={row.original.owner?.name}
          />
        ),
      },
      tickets: {
        id: 'tickets',
        enableSorting: false,
        header: t('tasks.fields.tickets'),
        cell: ({ row }) => {
          const { tickets, ticketCount } = row.original;
          const first = tickets[0];
          if (!first) return <span className='text-muted-foreground'>—</span>;
          // Plain text: the row opens the task, whose card links the tickets (design §3.2).
          return (
            <Hint
              text={tickets
                .map(
                  (ticket) => `${format.number(ticket.number)} ${ticket.title}`,
                )
                .join('\n')}
              render={<span className='whitespace-nowrap' />}
            >
              {format.number(first.number)}
              {ticketCount > 1 ? (
                <span className='ml-1 text-muted-foreground'>
                  {t('tasks.ticketsMore', { count: ticketCount - 1 })}
                </span>
              ) : null}
            </Hint>
          );
        },
      },
      updatedAt: {
        id: 'updatedAt',
        accessorKey: 'updatedAt',
        enableSorting: sortable.includes('updatedAt'),
        header: header('updatedAt', t('tasks.fields.updatedAt')),
        cell: ({ row }) => (
          <span className='whitespace-nowrap text-muted-foreground'>
            {format.dateTime(row.original.updatedAt)}
          </span>
        ),
      },
      createdAt: {
        id: 'createdAt',
        accessorKey: 'createdAt',
        enableSorting: sortable.includes('createdAt'),
        header: header('createdAt', t('tasks.fields.createdAt')),
        cell: ({ row }) => (
          <span className='whitespace-nowrap text-muted-foreground'>
            {format.dateTime(row.original.createdAt)}
          </span>
        ),
      },
    };
    return columns.map((id) => all[id]);
  }, [columns, sortable, t, format, location.search, now]);
}
