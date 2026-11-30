import { useLocale, useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useMemo } from 'react';
import { useNavigate } from 'react-router';

import { RecordLink } from '#components/record-link';
import { WorkflowDefinitionList } from '#extensions/nocobase-workflow-management/definition-list';
import { useListData } from '#hooks/use-list-data';

import { LoadError } from '../load-error.js';
import { useWorkflowTitle } from './labels.js';

interface WorkflowSummary {
  readonly name: string;
  readonly title: string;
  readonly executionCount: number;
  readonly lastActivityAt: string | null;
}

/**
 * Every workflow, even the only one (Lifecycle UI), on Workflow management's page; each opens its own page, which shows
 * its executions too.
 */
export default function WorkflowDefinitions(): ReactElement {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const title = useWorkflowTitle();
  const navigate = useNavigate();
  const request = useListData<{ data: WorkflowSummary[] }>('workflows', {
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
        <span>
          {t('workflows.definitions.count', { count: workflow.executionCount })}
        </span>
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
        // While it loads, the table says so itself.
        request.error ? (
          <LoadError error={request.error} onRetry={request.reload} />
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
      // The whole row opens the workflow, as its title does.
      onOpen={(name) => void navigate(encodeURIComponent(name))}
    />
  );
}
