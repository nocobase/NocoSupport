import { useLocale, useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useEffect, useMemo } from 'react';
import { Outlet, useLocation, useOutlet } from 'react-router';

import {
  AppliedFiltersBar,
  type FilterDimension,
  FilterMenu,
} from '#components/filter-menu';
import { RecordLink } from '#components/record-link';
import { WorkflowExecutionList } from '#extensions/nocobase-workflow-management/execution-list';
import { useListData } from '#hooks/use-list-data';
import { useUrlSearch } from '#hooks/use-url-search';

import {
  ApprovalStatusBadge,
  TaskStatusBadge,
  TicketStatusBadge,
} from '../badges.js';
import { LoadError } from '../load-error.js';
import { FilterSelect } from '../tickets/filter-select.js';
import { useTicketFormat } from '../tickets/format.js';
import { useTicketOptions } from '../tickets/options.js';
import { useApprovalFormat } from '../approvals/format.js';
import { APPROVAL_STATES } from '../approvals/types.js';
import { TaskMark } from '../tasks/task-mark.js';
import { TASK_STATES } from '../tasks/types.js';
import { SubstatusIcon } from '../tickets/substatus-icon.js';
import {
  isOneOfValues,
  TICKET_STATES,
  type TicketState,
} from '../tickets/types.js';
import type { ListBody } from '../types.js';
import { useWorkflowTitle, type WorkflowName, WORKFLOWS } from './labels.js';

const PAGE_SIZE = 20;

export interface Execution {
  readonly recordId: string;
  /** Null for a task, which has no number. */
  readonly number: number | null;
  readonly title: string;
  readonly state: string;
  readonly substatusId: string | null;
  readonly ownerId: string | null;
  /** Null when unassigned, or when the person is gone. */
  readonly owner: { readonly id: string; readonly name: string } | null;
  readonly statusChangedAt: string;
  readonly createdAt: string;
}

/**
 * Tab `executions` of Workflow management: the records one workflow runs on — tickets or tasks, picked by the
 * Workflow control, since the server lists one workflow at a time — with their current status, filtered and paged by
 * the server, by the latest transition or by the state's stored code; workflow, status, sort, order and page in the
 * URL (Lifecycle UI, tasks design §3.10). No text search: the Filters menu alone. The record's title and owner do
 * not sort (T1.8).
 */
export default function WorkflowExecutionsPage(): ReactElement {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const location = useLocation();
  const child = useOutlet();
  const format = useTicketFormat();
  const workflowTitle = useWorkflowTitle();
  const approvalFormat = useApprovalFormat();
  const { searchParams, search, inputProps, updateParams, clear } =
    useUrlSearch({
      resetParams: ['page'],
    });
  const workflowParam = searchParams.get('workflow');
  const workflow: WorkflowName = isOneOfValues(WORKFLOWS, workflowParam)
    ? workflowParam
    : 'tickets';
  const states: readonly string[] =
    workflow === 'tasks'
      ? TASK_STATES
      : workflow === 'approvals'
        ? APPROVAL_STATES
        : TICKET_STATES;
  const statusParam = searchParams.get('status');
  const status =
    statusParam && states.includes(statusParam) ? statusParam : undefined;
  // The date orders the rows unless the URL says `sort=status`; the state then sorts ascending by default.
  const sortByStatus = searchParams.get('sort') === 'status';
  const orderParam = searchParams.get('order');
  const order = sortByStatus
    ? orderParam === 'desc'
      ? 'desc'
      : 'asc'
    : orderParam === 'asc'
      ? 'asc'
      : 'desc';
  const page = Math.max(1, Number(searchParams.get('page')) || 1);
  const ticketOptions = useTicketOptions(
    child === null && workflow === 'tickets',
  );
  const substatusById = useMemo(() => {
    const map = new Map<string, { key: string; name: string | null }>();
    const options = ticketOptions.options?.substatuses;
    if (options)
      for (const state of TICKET_STATES)
        for (const item of options[state]) map.set(item.id, item);
    return map;
  }, [ticketOptions.options]);
  const remote = new URLSearchParams({
    ...(search ? { q: search } : {}),
    ...(status ? { status } : {}),
    ...(sortByStatus ? { sort: 'status' } : {}),
    order,
    page: String(page),
    pageSize: String(PAGE_SIZE),
  });
  const request = useListData<ListBody<Execution>>(
    `workflows/${workflow}/executions?${remote}`,
    { active: child === null, keepPreviousData: true },
  );
  // The previous answer stays while the next loads, within this workflow: another workflow's rows would link and read
  // as this one's.
  const data = request.path.startsWith(`workflows/${workflow}/`)
    ? request.data
    : undefined;
  const rows = data?.data ?? [];
  const total = data?.meta.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  // A page past the end (the last rows left the result) moves back to the last one.
  const pastEnd =
    child === null &&
    !request.loading &&
    !request.error &&
    data !== undefined &&
    rows.length === 0 &&
    total > 0 &&
    page > 1;
  useEffect(() => {
    if (!pastEnd) return;
    updateParams((params) => {
      if (pages > 1) params.set('page', String(pages));
      else params.delete('page');
    });
  }, [pastEnd, pages, updateParams]);
  const dateFormat = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        dateStyle: 'medium',
        timeStyle: 'short',
      }),
    [locale],
  );
  if (child) return <Outlet />;

  // Words of what each execution is, typed in the Filters menu's box, in the address as `q`.
  const filterKeyword = {
    applied: search,
    inputProps,
    onClear: () => clear(),
    placeholder: t('listToolbar.searchIn.executions'),
  };
  const filterDimensions: FilterDimension[] = [
    {
      key: 'status',
      label: t('workflows.executions.filters.state'),
      options: states.map((value) => ({
        value,
        label:
          workflow === 'tasks'
            ? t(`tasks.status.${value}`)
            : workflow === 'approvals'
              ? t(`approvals.status.${value}`)
              : t(`tickets.status.${value}`),
        // The marks the tasks and tickets show by their status; an approval's status is words alone.
        icon:
          workflow === 'tasks' ? (
            <TaskMark done={value === 'done'} className='size-3.5' />
          ) : workflow === 'approvals' ? undefined : (
            <SubstatusIcon status={value as TicketState} className='size-3.5' />
          ),
      })),
      value: status ?? null,
      onChange: (value) =>
        updateParams((params) => {
          if (value) params.set('status', value);
          else params.delete('status');
          params.delete('page');
        }),
    },
  ];

  // Read from the query these rows answered, so clearing the filter does not call the old empty result "none yet".
  const answered = new URLSearchParams(request.path.split('?')[1]);
  const filtered = Boolean(answered.get('status') || answered.get('q'));
  const setPage = (next: number) =>
    updateParams((params) => {
      if (next > 1) params.set('page', String(next));
      else params.delete('page');
    });

  return (
    <WorkflowExecutionList
      rows={rows.map((row) => ({
        id: row.recordId,
        record: (
          <RecordLink
            to={{
              pathname: `${workflow}/${encodeURIComponent(row.recordId)}`,
              search: location.search,
            }}
          >
            {workflow === 'tasks' && row.number !== null
              ? `${t('tasks.numberLabel', { number: row.number })} ${row.title}`
              : workflow === 'approvals' && row.number !== null
                ? approvalFormat.number(row.number)
                : row.number === null
                  ? row.title
                  : `${format.number(row.number)} ${row.title}`}
          </RecordLink>
        ),
        workflow: workflowTitle({ name: workflow, title: '' }),
        state:
          workflow === 'tasks' && isOneOfValues(TASK_STATES, row.state) ? (
            <TaskStatusBadge status={row.state} />
          ) : workflow === 'approvals' &&
            isOneOfValues(APPROVAL_STATES, row.state) ? (
            <ApprovalStatusBadge status={row.state} />
          ) : workflow === 'tickets' &&
            isOneOfValues(TICKET_STATES, row.state) ? (
            <TicketStatusBadge
              status={row.state}
              substatus={
                (row.substatusId ? substatusById.get(row.substatusId) : null) ??
                null
              }
            />
          ) : (
            row.state
          ),
        owner: row.owner ? (
          row.owner.name
        ) : (
          <span className='text-muted-foreground'>
            {row.ownerId
              ? t('workflows.executions.history.unknownUser')
              : t('tickets.unassigned')}
          </span>
        ),
        createdAt: dateFormat.format(new Date(row.statusChangedAt)),
      }))}
      loaded={data !== undefined && !request.error}
      loading={request.loading}
      // The list's own row: the Workflow control (a view control rather than a filter: it picks the list, resets the
      // filters, and Clear filters leaves it), then the Filters menu; the list puts Refresh on the right.
      filters={
        <>
          <FilterSelect
            value={workflow === 'tickets' ? undefined : workflow}
            allLabel={workflowTitle({ name: 'tickets', title: '' })}
            groups={[
              {
                options: [
                  {
                    value: 'tasks',
                    label: workflowTitle({ name: 'tasks', title: '' }),
                  },
                  {
                    value: 'approvals',
                    label: workflowTitle({ name: 'approvals', title: '' }),
                  },
                ],
              },
            ]}
            onChange={(value) =>
              updateParams((params) => {
                for (const name of ['status', 'page', 'sort', 'order'])
                  params.delete(name);
                if (value) params.set('workflow', value);
                else params.delete('workflow');
              })
            }
            aria-label={t('workflows.executions.workflowFilter')}
          />
          <FilterMenu
            dimensions={filterDimensions}
            keyword={filterKeyword}
            onClear={() =>
              clear((params) => {
                params.delete('status');
              })
            }
          />
          {/* The filters applied, after the menu in the list's own row. */}
          <AppliedFiltersBar
            dimensions={filterDimensions}
            keyword={filterKeyword}
            // In the row beside the menu rather than over the list: in line with it.
            className='mt-0 sm:mt-0'
          />
        </>
      }
      status={
        // While it loads, the table says so itself.
        request.error ? (
          <LoadError error={request.error} onRetry={request.reload} />
        ) : null
      }
      // A filtered list that came back empty: the standard "no results" line, with Clear beside the list.
      listState={
        pastEnd
          ? 'loading'
          : filtered && data !== undefined && rows.length === 0
            ? 'no-results'
            : undefined
      }
      onClearFilters={() =>
        updateParams((params) => {
          params.delete('status');
          params.delete('q');
          params.delete('page');
        })
      }
      empty={
        filtered
          ? undefined
          : `${t('workflows.executions.empty.title')} ${t('workflows.executions.empty.description')}`
      }
      labels={{
        refresh: t('actions.refresh'),
        record:
          workflow === 'tasks'
            ? t('workflows.executions.task')
            : workflow === 'approvals'
              ? t('workflows.executions.approval')
              : t('workflows.executions.record'),
        workflow: t('workflows.executions.workflow'),
        state: t('workflows.executions.state'),
        owner: t('workflows.executions.owner'),
        createdAt: t('workflows.executions.changedAt'),
        previous: t('workflows.executions.previous'),
        next: t('workflows.executions.next'),
      }}
      order={order === 'desc' ? 'newest' : 'oldest'}
      sortedBy={sortByStatus ? 'state' : 'createdAt'}
      onSort={() =>
        updateParams((params) => {
          // From the state, the date starts at its default, most recent first.
          params.set(
            'order',
            !sortByStatus && order === 'desc' ? 'asc' : 'desc',
          );
          params.delete('sort');
          params.delete('page');
        })
      }
      onSortState={() =>
        updateParams((params) => {
          params.set('sort', 'status');
          params.set('order', sortByStatus && order === 'asc' ? 'desc' : 'asc');
          params.delete('page');
        })
      }
      onRefresh={request.reload}
      pagination={t('workflows.executions.page', { page, pages })}
      previousDisabled={page <= 1 || request.loading}
      nextDisabled={page >= pages || request.loading}
      onPrevious={() => setPage(page - 1)}
      onNext={() => setPage(page + 1)}
    />
  );
}
