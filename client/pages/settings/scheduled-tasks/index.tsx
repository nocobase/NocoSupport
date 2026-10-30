import { useTranslation } from '@nocobase/i18n/client';
import type { ColumnDef } from '@tanstack/react-table';
import { TimerIcon } from 'lucide-react';
import { type ReactElement, useCallback, useMemo } from 'react';
import { Outlet, useLocation, useOutlet } from 'react-router';

import { DataTable } from '#components/data-table';
import { DataTableColumnHeader } from '#components/data-table/column-header';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { RecordLink } from '#components/record-link';
import { StatusBadge } from '#components/status-badge';
import {
  Empty,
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

import { LoadError } from '../../support/load-error.js';
import { TableSkeleton } from '../../support/skeletons.js';
import { RefreshButton } from '../../support/tickets/refresh-button.js';
import {
  SCHEDULE_TONE,
  SCHEDULES_CAP,
  SCHEDULES_PATH,
  type Schedule,
  scheduleState,
  useScheduleToggle,
  useScheduleWords,
} from './model.js';
import { ScheduleSwitch } from './schedule-switch.js';

const PAGE_SIZES = [10, 20, 50] as const;
const SORTABLE = [
  'title',
  'nextRunAt',
  'lastRunAt',
  'runCount',
  'completedCount',
] as const;

interface SchedulesBody {
  readonly data: Schedule[];
  readonly meta: {
    readonly page: number;
    readonly pageSize: number;
    readonly total: number;
  };
}

/** A missing time sorts after every time, whichever the direction. */
function timeOf(value: string | undefined, desc: boolean): number {
  if (!value) return desc ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY;
  return new Date(value).getTime();
}

/**
 * Route `/settings/scheduled-tasks` (inbox design §9): the application's scheduled tasks on the scheduler plugin's API,
 * such as the support reminders. One page of up to 100 is sorted in the browser, last run first by default. Behind the
 * page grant `scheduler.schedules` / `access`, which every scheduler route checks.
 */
export default function ScheduledTasksPage(): ReactElement {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const child = useOutlet();
  const words = useScheduleWords();
  const { active } = useListLocation();
  const request = useListData<SchedulesBody>(
    `${SCHEDULES_PATH}?page=1&pageSize=${SCHEDULES_CAP}`,
    { active: active && !child, keepPreviousData: true },
  );
  const { reload, replaceData } = request;
  const body = request.data;
  const rows = body?.data;
  const tableState = useTableUrlState({
    active: active && !child,
    revision: request.revision,
    defaultPageSize: 20,
    pageSizeOptions: PAGE_SIZES,
    sortColumns: SORTABLE,
    defaultSorting: [{ id: 'lastRunAt', desc: true }],
    rowCount: !request.loading && !request.error ? rows?.length : undefined,
  });
  const error = tableState.error ?? request.error;

  const replaceRow = useCallback(
    (schedule: Schedule) => {
      if (!body) return;
      replaceData({
        ...body,
        data: body.data.map((row) => (row.id === schedule.id ? schedule : row)),
      });
    },
    [body, replaceData],
  );
  const removeRow = useCallback(
    (schedule: Schedule) => {
      if (!body) return;
      replaceData({
        ...body,
        data: body.data.filter((row) => row.id !== schedule.id),
      });
    },
    [body, replaceData],
  );
  const toggle = useScheduleToggle(replaceRow, removeRow, reload);

  const collator = useMemo(
    () => new Intl.Collator(i18n.language),
    [i18n.language],
  );
  const columns = useMemo<ColumnDef<Schedule>[]>(
    () => [
      {
        id: 'title',
        accessorFn: (row) => words.title(row),
        enableHiding: false,
        sortingFn: (a, b) =>
          collator.compare(words.title(a.original), words.title(b.original)),
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            title={t('scheduledTasks.columns.task')}
          />
        ),
        cell: ({ row }) => {
          const title = words.title(row.original);
          const description = words.description(row.original);
          return (
            <span className='flex max-w-80 min-w-0 flex-col'>
              <RecordLink
                className='truncate'
                title={title}
                to={{
                  pathname: encodeURIComponent(row.original.id),
                  search: location.search,
                }}
              >
                {title}
              </RecordLink>
              {description ? (
                <span
                  className='truncate text-xs text-muted-foreground'
                  title={description}
                >
                  {description}
                </span>
              ) : null}
            </span>
          );
        },
      },
      {
        id: 'cron',
        enableSorting: false,
        header: t('scheduledTasks.columns.schedule'),
        cell: ({ row }) => {
          const plan = words.plan(row.original);
          const text = (
            <span className='font-mono text-xs whitespace-nowrap'>
              {row.original.cron} · {row.original.timezone}
            </span>
          );
          return plan ? (
            <Tooltip>
              <TooltipTrigger render={<span />}>{text}</TooltipTrigger>
              <TooltipContent>{plan}</TooltipContent>
            </Tooltip>
          ) : (
            text
          );
        },
      },
      {
        id: 'nextRunAt',
        accessorFn: (row) => row.nextRunAt ?? '',
        sortingFn: (a, b) =>
          timeOf(a.original.nextRunAt, false) -
          timeOf(b.original.nextRunAt, false),
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            title={t('scheduledTasks.columns.nextRunAt')}
          />
        ),
        cell: ({ row }) =>
          row.original.nextRunAt && scheduleState(row.original) === 'active' ? (
            <time
              dateTime={row.original.nextRunAt}
              title={words.fullDateTime(row.original.nextRunAt)}
              className='whitespace-nowrap'
            >
              {words.dateTime(row.original.nextRunAt)}
            </time>
          ) : (
            '—'
          ),
      },
      {
        id: 'lastRunAt',
        accessorFn: (row) => row.lastRunAt ?? '',
        sortingFn: (a, b) =>
          timeOf(a.original.lastRunAt, true) -
          timeOf(b.original.lastRunAt, true),
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            title={t('scheduledTasks.columns.lastRunAt')}
          />
        ),
        cell: ({ row }) =>
          row.original.lastRunAt ? (
            <time
              dateTime={row.original.lastRunAt}
              title={words.fullDateTime(row.original.lastRunAt)}
              className='whitespace-nowrap'
            >
              {words.dateTime(row.original.lastRunAt)}
            </time>
          ) : (
            <span className='text-muted-foreground'>
              {t('scheduledTasks.never')}
            </span>
          ),
      },
      {
        accessorKey: 'runCount',
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            title={t('scheduledTasks.columns.runs')}
            className='justify-end text-right'
          />
        ),
        cell: ({ row }) => (
          <div className='text-right tabular-nums'>
            {words.count(row.original.runCount)}
          </div>
        ),
      },
      {
        accessorKey: 'completedCount',
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            title={t('scheduledTasks.columns.succeeded')}
            className='justify-end text-right'
          />
        ),
        cell: ({ row }) => (
          <div className='text-right tabular-nums'>
            {words.count(row.original.completedCount)}
          </div>
        ),
      },
      {
        id: 'status',
        enableSorting: false,
        header: t('scheduledTasks.columns.status'),
        cell: ({ row }) => (
          <StatusBadge tone={SCHEDULE_TONE[scheduleState(row.original)]}>
            {words.state(row.original)}
          </StatusBadge>
        ),
      },
      {
        id: 'enabled',
        enableSorting: false,
        header: t('scheduledTasks.columns.enabled'),
        cell: ({ row }) =>
          row.original.lifecycleState === 'inactive' ? (
            '—'
          ) : (
            <ScheduleSwitch schedule={row.original} onToggle={toggle} />
          ),
      },
    ],
    [collator, location.search, t, toggle, words],
  );

  if (child) return <Outlet />;

  let content: ReactElement;
  if (error) content = <LoadError error={error} onRetry={reload} />;
  else if (rows === undefined) content = <TableSkeleton />;
  else if (rows.length === 0)
    content = (
      <Empty className='min-h-48 border border-dashed'>
        <EmptyHeader>
          <EmptyMedia variant='icon'>
            <TimerIcon />
          </EmptyMedia>
          <EmptyTitle>{t('scheduledTasks.empty')}</EmptyTitle>
          <EmptyDescription>
            {t('scheduledTasks.emptyDescription')}
          </EmptyDescription>
        </EmptyHeader>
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
        loading={request.loading && active}
      />
    );

  return (
    <PageContainer>
      <PageHeader
        title={t('scheduledTasks.title')}
        description={t('scheduledTasks.description')}
        actions={<RefreshButton loading={request.loading} onRefresh={reload} />}
      />
      {body && rows && body.meta.total > rows.length ? (
        // Information, not an alarm: a status line rather than an alert (A8).
        <p role='status' className='text-sm text-muted-foreground'>
          {t('scheduledTasks.cap', { count: SCHEDULES_CAP })}
        </p>
      ) : null}
      {content}
    </PageContainer>
  );
}
