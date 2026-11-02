import { useLocale, useTranslation } from '@nocobase/i18n/client';
import type { LifecycleDescription } from '@nocobase/lifecycle';
import { type ReactElement, useMemo } from 'react';
import { Link, useLocation, useParams } from 'react-router';

import { LifecycleDiagram } from '#components/lifecycle-diagram';
import { BackButton } from '#components/back-button';
import { PageHeader } from '#components/page-header';
import { Button } from '#components/ui/button';
import { Skeleton } from '#components/ui/skeleton';
import {
  WorkflowExecutionDetail,
  type WorkflowHistoryEntry,
} from '#extensions/nocobase-workflow-management/execution-detail';
import { useListData } from '#hooks/use-list-data';

import { statusOf } from '../errors.js';
import { LoadError } from '../load-error.js';
import { useTicketFormat } from '../tickets/format.js';
import { RefreshButton } from '../tickets/refresh-button.js';
import type { Execution } from './executions.js';
import { useLifecycleLabels, useWorkflowTitle } from './labels.js';
import { useApprovalFormat } from '../approvals/format.js';

interface ExecutionDetail {
  readonly record: Execution & { readonly version: number };
  readonly history: {
    readonly transitions: readonly (WorkflowHistoryEntry & {
      readonly actorType?: 'person' | 'system' | 'customer';
      readonly actor?: { readonly id: string; readonly name: string } | null;
    })[];
    readonly effectRuns: readonly {
      readonly id: string;
      readonly effect: string;
      readonly status: string;
      readonly attempts: number;
      readonly maxAttempts: number;
      readonly error?: string | null;
    }[];
  };
  readonly parameterUsage: readonly {
    readonly values?: Readonly<Record<string, unknown>>;
    readonly at?: string;
  }[];
}

/**
 * Route `executions/:lifecycle/:recordId`: one record's run of its workflow (a ticket's or a task's) — the diagram
 * with the path it took, its transition history (selecting a step changes only the display) and the parameter
 * values recorded as it ran.
 */
export default function WorkflowExecutionPage(): ReactElement {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const location = useLocation();
  const { lifecycle = '', recordId = '' } = useParams();
  const format = useTicketFormat();
  const labels = useLifecycleLabels(lifecycle);
  const title = useWorkflowTitle();
  const approvalFormat = useApprovalFormat();
  const request = useListData<{ data: ExecutionDetail }>(
    `workflows/${encodeURIComponent(lifecycle)}/executions/${encodeURIComponent(recordId)}`,
  );
  const description = useListData<{
    data: { description: { description: LifecycleDescription } };
  }>(`workflows/${encodeURIComponent(lifecycle)}`);
  const dateFormat = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        dateStyle: 'medium',
        timeStyle: 'short',
      }),
    [locale],
  );
  const execution = request.data?.data;
  const definition = description.data?.data.description.description;

  if (request.error && !execution) {
    const missing = statusOf(request.error) === 404;
    return missing ? (
      <div role='alert' className='flex flex-col items-start gap-3'>
        <p className='text-sm'>{t('workflows.executions.notFound')}</p>
        <Button
          variant='outline'
          size='sm'
          nativeButton={false}
          render={
            <Link
              replace
              to={{ pathname: '../..', search: location.search }}
              relative='path'
            />
          }
        >
          {t('navigation.back')}
        </Button>
      </div>
    ) : (
      <LoadError error={request.error} onRetry={request.reload} />
    );
  }
  if (!execution)
    return (
      <div
        role='status'
        aria-label={t('status.loading')}
        className='flex flex-col gap-4'
      >
        <Skeleton className='h-8 w-64' />
        <Skeleton className='h-96 w-full' />
      </div>
    );

  const recorded = [...execution.parameterUsage]
    .reverse()
    .find((usage) => usage.values && 'reopenWithinDays' in usage.values);
  const recordedDays = recorded?.values?.reopenWithinDays;
  return (
    <div className='flex flex-col gap-6'>
      <PageHeader
        // Beside the title, back to the page the person came from (`.agents/rules/shell.md`, "Back button").
        back={<BackButton />}
        title={
          lifecycle === 'approvals' && execution.record.number !== null
            ? approvalFormat.number(execution.record.number)
            : execution.record.number === null
              ? execution.record.title
              : `${format.number(execution.record.number)} · ${execution.record.title}`
        }
        description={[
          title({ name: lifecycle, title: '' }),
          t('companies.detail.ownerLine', {
            name:
              execution.record.owner?.name ??
              (execution.record.ownerId
                ? t('workflows.executions.history.unknownUser')
                : t('tickets.unassigned')),
          }),
        ].join(' · ')}
        actions={
          <RefreshButton
            loading={request.loading}
            onRefresh={() => {
              request.reload();
              description.reload();
            }}
          />
        }
      />
      {/* Remounted on every refresh, so a selected step does not outlive the data it was chosen from. */}
      <WorkflowExecutionDetail
        key={request.revision}
        // The block prints `actorId` in its Actor column: it gets the person's name, "System", or "Unknown user"
        // for someone since deleted, never a raw id.
        transitions={execution.history.transitions.map((entry) => ({
          ...entry,
          actorId:
            entry.actorType === 'system'
              ? t('workflows.executions.history.system')
              : entry.actorType === 'customer' && entry.actor
                ? t('tickets.activity.customerActor', {
                    name: entry.actor.name,
                  })
                : (entry.actor?.name ??
                  t('workflows.executions.history.unknownUser')),
        }))}
        state={execution.record.state}
        effects={execution.history.effectRuns.map((run) => ({
          id: run.id,
          effect: run.effect,
          status: run.status,
          attempts: run.attempts,
          maxAttempts: run.maxAttempts,
          error: run.error ?? null,
        }))}
        parameters={
          lifecycle !== 'tickets' ? (
            <p className='text-sm text-muted-foreground'>
              {t('workflows.noParameters')}
            </p>
          ) : (
            <p className='text-sm'>
              {t('workflows.executions.recordedLine', {
                label: t('workflows.params.reopenWithinDays'),
                value:
                  typeof recordedDays === 'number'
                    ? t('workflows.executions.recordedParam', {
                        value: `${recordedDays} ${t('workflows.params.unit')}`,
                      })
                    : t('workflows.executions.notRecorded'),
              })}
            </p>
          )
        }
        labels={{
          processDiagram: t('workflows.executions.history.processDiagram'),
          history: t('workflows.executions.history.history'),
          historyHint: t('workflows.executions.history.historyHint'),
          step: t('workflows.executions.history.step'),
          transition: t('workflows.executions.history.transition'),
          from: t('workflows.executions.history.from'),
          to: t('workflows.executions.history.to'),
          actor: t('workflows.executions.history.actor'),
          time: t('workflows.executions.history.time'),
          noHistory: t('workflows.executions.history.noHistory'),
          effects: t('workflows.executions.history.effects'),
          effect: t('workflows.executions.history.effect'),
          state: t('workflows.executions.history.state'),
          attempts: t('workflows.executions.history.attempts'),
          error: t('workflows.executions.history.error'),
          noEffects: t('workflows.executions.noEffects'),
          executionParameters: t(
            'workflows.executions.history.executionParameters',
          ),
          snapshotHint: t('workflows.executions.history.snapshotHint'),
          showStep: (step) =>
            t('workflows.executions.history.showStep', { step }),
        }}
        stateLabel={labels.state}
        transitionLabel={labels.transition}
        dateLabel={(at) => dateFormat.format(new Date(at))}
        effectStatusLabel={(status) => status}
        renderDiagram={({ current, history }) =>
          definition ? (
            <LifecycleDiagram
              description={definition}
              ariaLabel={
                lifecycle === 'tasks'
                  ? t('workflows.tasks.diagramLabel')
                  : lifecycle === 'approvals'
                    ? t('workflows.approvals.diagramLabel')
                    : t('workflows.diagramLabel')
              }
              presentation='process'
              stateKind={() => 'work'}
              currentState={current}
              history={history}
              stateLabel={(state) => labels.state(state.name)}
              transitionLabel={(transition) =>
                labels.transition(transition.name)
              }
            />
          ) : (
            <Skeleton className='h-72 w-full' />
          )
        }
      />
    </div>
  );
}
