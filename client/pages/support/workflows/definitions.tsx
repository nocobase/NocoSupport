import { useLocale, useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useMemo } from 'react';
import { Link, Outlet, useOutlet } from 'react-router';

import { RecordLink } from '#components/record-link';
import { WorkflowDefinitionList } from '#extensions/nocobase-workflow-management/definition-list';
import { useListData } from '#hooks/use-list-data';

import { LoadError } from '../load-error.js';
import { TableSkeleton } from '../skeletons.js';
import { useWorkflowTitle } from './labels.js';

interface WorkflowSummary {
  readonly name: string;
  readonly title: string;
  readonly executionCount: number;
  readonly lastActivityAt: string | null;
}

/** Tab `definitions` of Workflow management: every workflow, even the only one (Lifecycle UI). */
export default function WorkflowDefinitionsPage(): ReactElement {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const child = useOutlet();
  const title = useWorkflowTitle();
  const request = useListData<{ data: WorkflowSummary[] }>('workflows', {
    active: child === null,
    keepPreviousData: true,
  });
  const dateFormat = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        dateStyle: 'medium',
        timeStyle: 'short',
      }),
    [locale],
  );
  if (child) return <Outlet />;
  const rows = (request.data?.data ?? []).map((workflow) => ({
    id: workflow.name,
    title: (
      <RecordLink to={encodeURIComponent(workflow.name)}>
        {title(workflow)}
      </RecordLink>
    ),
    name: workflow.name,
    activity: (
      <span className='flex flex-col items-end'>
        <Link
          className='underline-offset-4 hover:underline'
          to={`../executions`}
          relative='path'
        >
          {t('workflows.definitions.count', { count: workflow.executionCount })}
        </Link>
        <span className='text-xs text-muted-foreground'>
          {workflow.lastActivityAt
            ? t('workflows.definitions.latest', {
                time: dateFormat.format(new Date(workflow.lastActivityAt)),
              })
            : t('workflows.definitions.never')}
        </span>
      </span>
    ),
  }));
  const loaded = request.data !== undefined && !request.error;
  return (
    <WorkflowDefinitionList
      rows={rows}
      search={null}
      loaded={loaded}
      loading={request.loading}
      status={
        request.error ? (
          <LoadError error={request.error} onRetry={request.reload} />
        ) : request.data === undefined ? (
          <TableSkeleton rows={1} />
        ) : null
      }
      empty={t('workflows.empty')}
      labels={{
        refresh: t('actions.refresh'),
        workflow: t('workflows.definitions.workflow'),
        executionCount: t('workflows.definitions.executionCount'),
        executionActivity: t('workflows.definitions.executionActivity'),
      }}
      onRefresh={request.reload}
    />
  );
}
