import { useTranslation } from '@nocobase/i18n/client';
import type { ColumnDef } from '@tanstack/react-table';
import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router';

import { DataTableColumnHeader } from '#components/data-table/column-header';
import { RecordLink } from '#components/record-link';

import { PriorityBadge } from '../badges.js';
import { TruncatedLink, TruncatedText } from '../truncated.js';
import { useTicketFormat } from './format.js';
import { SlaCell, TagsCell } from './cells.js';
import { SubstatusIcon } from './substatus-icon.js';
import { NobodyMark } from '../initial-avatar.js';
import { personMark } from '../option-marks.js';
import { RelativeTime } from '../relative-time.js';
import type { TicketSummary } from './types.js';

export type TicketColumn =
  | 'number'
  | 'title'
  | 'status'
  | 'priority'
  | 'sla'
  | 'company'
  | 'contact'
  | 'owner'
  | 'tags'
  | 'me'
  | 'updatedAt'
  | 'createdAt';

export interface TicketColumnsOptions {
  readonly columns: readonly TicketColumn[];
  /** The columns whose header sorts; the others are plain text (guideline T1.8). */
  readonly sortable?: readonly TicketColumn[];
  /** For the "My role" column. */
  readonly userId?: string;
}

/** The current time, moved on every minute, so "35 min left" keeps counting while the list stays open. */
export function useNow(intervalMs = 60_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs]);
  return now;
}

/** The ticket columns the tickets list, My tickets and a company's Tickets tab share (design §3.2). */
export function useTicketColumns({
  columns,
  sortable = [],
  userId,
}: TicketColumnsOptions): ColumnDef<TicketSummary>[] {
  const { t } = useTranslation();
  const location = useLocation();
  const format = useTicketFormat();

  return useMemo(() => {
    const to = (ticket: TicketSummary) => ({
      pathname: encodeURIComponent(ticket.id),
      search: location.search,
    });
    const header = (
      id: TicketColumn,
      title: string,
    ): ColumnDef<TicketSummary>['header'] =>
      sortable.includes(id)
        ? ({ column }) => (
            <DataTableColumnHeader column={column} title={title} />
          )
        : title;
    const all: Record<TicketColumn, ColumnDef<TicketSummary>> = {
      // Sortable columns need an accessor, or TanStack reports them unsortable and the header stays plain.
      number: {
        id: 'number',
        accessorKey: 'number',
        enableHiding: false,
        enableSorting: sortable.includes('number'),
        header: header('number', t('tickets.fields.number')),
        cell: ({ row }) => (
          <RecordLink to={to(row.original)} className='whitespace-nowrap'>
            {format.number(row.original.number)}
          </RecordLink>
        ),
      },
      // The title does not sort: the database does not order Chinese by pinyin (design §12, T1.8).
      // The title takes the room the other columns leave and truncates in it, so the table fits its column and the
      // last ones are not cut off beside a side column (`w-full max-w-0` on a table cell).
      title: {
        id: 'title',
        enableSorting: false,
        header: t('tickets.fields.title'),
        meta: { className: 'w-full max-w-0 min-w-48' },
        cell: ({ row }) => (
          <TruncatedLink
            value={row.original.title}
            to={to(row.original)}
            className='max-w-full'
          />
        ),
      },
      // By state (open, paused, done), not by the sub-status name beside it.
      status: {
        id: 'status',
        accessorKey: 'status',
        enableSorting: sortable.includes('status'),
        header: header('status', t('tickets.fields.status')),
        // One status, as the tickets list and a ticket's bar show it: the sub-status's icon and name. A badge of the
        // state beside it said the same twice ("Open Open").
        cell: ({ row }) => (
          <div className='flex max-w-48 items-center gap-1.5'>
            <SubstatusIcon
              status={row.original.status}
              substatusKey={row.original.substatus?.key}
              className='size-4'
            />
            <TruncatedText
              className='max-w-40'
              value={format.statusLine(
                row.original.status,
                row.original.substatus,
              )}
            />
          </div>
        ),
      },
      priority: {
        id: 'priority',
        accessorKey: 'priority',
        enableSorting: sortable.includes('priority'),
        header: header('priority', t('tickets.fields.priority')),
        cell: ({ row }) => <PriorityBadge priority={row.original.priority} />,
      },
      sla: {
        id: 'slaDueAt',
        accessorFn: (row) => row.sla.dueAt,
        enableSorting: sortable.includes('sla'),
        header: header('sla', t('tickets.fields.sla')),
        cell: ({ row }) => (
          <SlaCell
            sla={row.original.sla}
            paused={row.original.status === 'paused'}
            done={row.original.status === 'done'}
          />
        ),
      },
      // Company, contact, owner and tags do not sort: their names are Chinese text in other tables.
      company: {
        id: 'company',
        enableSorting: false,
        header: t('tickets.fields.company'),
        cell: ({ row }) => (
          <div className='flex max-w-48 flex-col'>
            {/* The short name, when the company has one, with the full name on hover. */}
            <TruncatedText
              className='max-w-48'
              value={
                row.original.company?.shortName || row.original.company?.name
              }
              full={row.original.company?.name}
            />
            {columns.includes('contact') ? null : (
              <TruncatedText
                className='max-w-48 text-xs text-muted-foreground'
                value={row.original.contact?.name}
              />
            )}
          </div>
        ),
      },
      contact: {
        id: 'contact',
        enableSorting: false,
        header: t('tickets.fields.contact'),
        // With their avatar, as people are shown across the app.
        cell: ({ row }) =>
          row.original.contact ? (
            <span className='flex items-center gap-1.5'>
              {personMark(row.original.contact)}
              <TruncatedText
                className='max-w-40'
                value={row.original.contact.name}
              />
            </span>
          ) : (
            <span className='text-muted-foreground'>—</span>
          ),
      },
      owner: {
        id: 'owner',
        enableSorting: false,
        header: t('tickets.fields.owner'),
        cell: ({ row }) =>
          row.original.owner ? (
            <span className='flex items-center gap-1.5'>
              {personMark(row.original.owner)}
              <TruncatedText
                className='max-w-32'
                value={row.original.owner.name}
              />
            </span>
          ) : (
            // The dashed mark a ticket's owner picker shows for nobody.
            <span className='flex items-center gap-1.5 whitespace-nowrap text-muted-foreground'>
              <NobodyMark />
              {t('tickets.unassigned')}
            </span>
          ),
      },
      tags: {
        id: 'tags',
        enableSorting: false,
        header: t('tickets.fields.tags'),
        cell: ({ row }) => <TagsCell tags={row.original.tags} />,
      },
      me: {
        id: 'me',
        enableSorting: false,
        header: t('myTickets.column.me'),
        cell: ({ row }) => (
          <span className='whitespace-nowrap'>
            {row.original.ownerId === userId
              ? t('myTickets.me.owner')
              : t('myTickets.me.participant')}
          </span>
        ),
      },
      updatedAt: {
        id: 'updatedAt',
        accessorKey: 'updatedAt',
        enableHiding: false,
        enableSorting: sortable.includes('updatedAt'),
        header: header('updatedAt', t('tickets.fields.updatedAt')),
        // How long ago, as the tickets list and a ticket's timeline say it, the full time on hover: shorter, so the title
        // keeps its room.
        cell: ({ row }) => (
          <RelativeTime
            className='whitespace-nowrap text-muted-foreground'
            at={row.original.updatedAt}
            full={format.fullDateTime(row.original.updatedAt)}
          />
        ),
      },
      createdAt: {
        id: 'createdAt',
        accessorKey: 'createdAt',
        enableSorting: sortable.includes('createdAt'),
        header: header('createdAt', t('tickets.fields.createdAt')),
        cell: ({ row }) => (
          <span className='whitespace-nowrap text-muted-foreground'>
            {format.dateTime(row.original.createdAt)}
          </span>
        ),
      },
    };
    return columns.map((id) => all[id]);
  }, [columns, sortable, userId, t, format, location.search]);
}
