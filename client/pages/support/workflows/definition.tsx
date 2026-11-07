import { usePageBreadcrumb } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import type { LifecycleDescription } from '@nocobase/lifecycle';
import { type ReactElement, useMemo } from 'react';
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useResolvedPath,
} from 'react-router';

import { LifecycleDiagram } from '#components/lifecycle-diagram';
import { BackButton } from '#components/back-button';
import { PageHeader } from '#components/page-header';
import { Button } from '#components/ui/button';
import { Empty, EmptyDescription } from '#components/ui/empty';
import { Skeleton } from '#components/ui/skeleton';
import { WorkflowDefinitionDetail } from '#extensions/nocobase-workflow-management/layout';
import { useListData } from '#hooks/use-list-data';

import { statusOf } from '../errors.js';
import { LoadError } from '../load-error.js';
import { useLifecycleLabels, useWorkflowTitle } from './labels.js';
import {
  GROUP_ORDER,
  GROUP_SPECS,
  type ParameterGroup,
} from './parameter-specs.js';
import { ParameterGroupDialog } from './parameter-dialog.js';
import { TicketFlowDiagram } from './ticket-flow-diagram.js';

interface WorkflowDetail {
  readonly name: string;
  readonly title: string;
  readonly description: { readonly description: LifecycleDescription };
  readonly parameterGroups: readonly ParameterGroup[];
  readonly can: { readonly update: boolean };
}

/**
 * Route `definitions/:lifecycle`: a workflow's diagram, whose lines open their parameters in a dialog (Lifecycle UI).
 * The address's hash names the open group, so Edit parameters on Presets opens it directly and a refresh keeps it.
 */
export default function WorkflowDefinitionPage(): ReactElement {
  const { t } = useTranslation();
  const { lifecycle = '' } = useParams();
  const title = useWorkflowTitle();
  const labels = useLifecycleLabels(lifecycle);
  const rulesRead = useCan({
    resource: { type: 'settings', id: 'support.approvalRules' },
    action: 'read',
  });
  const update = useCan({
    resource: { type: 'settings', id: 'support.workflows' },
    action: 'update',
  });
  const assignmentRulesRead = useCan({
    resource: { type: 'settings', id: 'support.assignmentRules' },
    action: 'read',
  });
  const location = useLocation();
  const navigate = useNavigate();
  const request = useListData<{ data: WorkflowDetail }>(
    `workflows/${encodeURIComponent(lifecycle)}`,
  );
  const workflow = request.data?.data;
  // Every group's values by field: the ticket flow diagram says what they are on its lines.
  const parameterValues = useMemo(
    () =>
      Object.assign(
        {},
        ...(workflow?.parameterGroups ?? []).map((group) => group.values),
      ) as Readonly<Record<string, unknown>>,
    [workflow?.parameterGroups],
  );
  // The trail names the workflow under the tab it was opened from (Presets or Definitions) instead of a generic title.
  const tabPath = useResolvedPath('..', { relative: 'path' }).pathname;
  const rootPath = useResolvedPath('../..', { relative: 'path' }).pathname;
  const fromPresets = /\/presets$/u.test(tabPath);
  usePageBreadcrumb(
    workflow
      ? [
          { label: t('navigation.workflows'), to: rootPath },
          {
            label: t(
              fromPresets
                ? 'workflows.tabs.presets'
                : 'workflows.tabs.definitions',
            ),
            to: tabPath,
          },
          { label: title(workflow) },
        ]
      : null,
  );
  if (request.error && !workflow)
    return (
      <LoadError
        error={request.error}
        notFound={statusOf(request.error) === 404}
        onRetry={request.reload}
        notFoundAction={
          <Button
            variant='outline'
            size='sm'
            nativeButton={false}
            render={<Link replace to='..' relative='path' />}
          >
            {t('navigation.back')}
          </Button>
        }
      />
    );
  if (!workflow)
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

  const canUpdate = Boolean(workflow.can.update && update.can);
  const groups = GROUP_ORDER.map((key) =>
    workflow.parameterGroups.find((item) => item.key === key),
  ).filter((item): item is ParameterGroup => item !== undefined);
  const openGroup = (key: string): void => {
    const anchor = GROUP_SPECS[key]?.anchor;
    if (anchor) void navigate({ search: location.search, hash: anchor });
  };
  const closeGroup = (): void => {
    void navigate({ search: location.search, hash: '' }, { replace: true });
  };
  const opened = groups.find(
    (item) => GROUP_SPECS[item.key]?.anchor === location.hash.slice(1),
  );
  return (
    <div className='flex flex-col gap-6'>
      <PageHeader
        // Beside the title, back to the page the person came from (`.agents/rules/shell.md`, "Back button").
        back={<BackButton />}
        title={title(workflow)}
        description={
          workflow.name === 'tickets'
            ? t('workflows.tickets.description')
            : workflow.name === 'tasks'
              ? t('workflows.tasks.description')
              : workflow.name === 'approvals'
                ? t('workflows.approvals.description')
                : undefined
        }
      />
      <WorkflowDefinitionDetail
        diagramTitle={t('workflows.diagram')}
        parametersTitle={t('workflows.parameters')}
        diagram={
          workflow.name === 'tickets' ? (
            <TicketFlowDiagram
              parameters={parameterValues}
              ariaLabel={t('workflows.diagramLabel')}
              onConfigure={canUpdate ? openGroup : undefined}
              links={
                <>
                  {/* Who gets a new ticket comes from the assignment rules, an app-owned editor (preset workflows design §4.2). */}
                  {assignmentRulesRead.can ? (
                    <Button
                      variant='link'
                      className='h-auto p-0 text-xs'
                      nativeButton={false}
                      render={<Link to='/settings/assignment-rules' />}
                    >
                      {t('workflows.params.rulesLink')}
                    </Button>
                  ) : null}
                  {/* Switched off it has no line to click, and this is the way back to it. */}
                  {canUpdate &&
                  parameterValues.waitingCustomerEnabled === false ? (
                    <Button
                      variant='link'
                      className='h-auto p-0 text-xs'
                      onClick={() => openGroup('waitingCustomer')}
                    >
                      {t('workflows.params.nodeLinks.waitingCustomer')}
                    </Button>
                  ) : null}
                </>
              }
            />
          ) : (
            <LifecycleDiagram
              description={workflow.description.description}
              ariaLabel={
                workflow.name === 'tasks'
                  ? t('workflows.tasks.diagramLabel')
                  : workflow.name === 'approvals'
                    ? t('workflows.approvals.diagramLabel')
                    : t('workflows.diagramLabel')
              }
              // The approver comes from the approval rules, an app-owned editor rather than a lifecycle parameter:
              // the Pending node links there for who may read them (approvals design §3.11, Lifecycle UI stateActions).
              stateActions={
                workflow.name === 'approvals' && rulesRead.can
                  ? (state) =>
                      state.name === 'pending' ? (
                        <Button
                          variant='outline'
                          size='sm'
                          nativeButton={false}
                          render={<Link to='/settings/approval-rules' />}
                        >
                          {t('workflows.approvals.rulesLink')}
                        </Button>
                      ) : null
                  : undefined
              }
              presentation='process'
              stateKind={() => 'work'}
              stateLabel={(state) => labels.state(state.name)}
              transitionLabel={(transition) =>
                labels.transition(transition.name)
              }
              configuration={
                groups.length > 0
                  ? {
                      label: (target) =>
                        t('workflows.params.configureLabel', {
                          label:
                            target.kind === 'state'
                              ? labels.state(target.name)
                              : labels.transition(target.name),
                        }),
                      canConfigure: () => canUpdate,
                      onConfigure: (selection) => {
                        const group = selection.groups[0];
                        if (group) openGroup(group.key);
                      },
                    }
                  : undefined
              }
            />
          )
        }
        // Left out when its parameters open from the diagram, which then takes the whole width.
        parameters={
          workflow.name === 'approvals' ? (
            <ApproverCard canRead={rulesRead.can} />
          ) : groups.length > 0 ? undefined : (
            <Empty className='min-h-40 border border-dashed p-6 md:p-6'>
              <EmptyDescription>{t('workflows.noParameters')}</EmptyDescription>
            </Empty>
          )
        }
      />
      {opened ? (
        <ParameterGroupDialog
          key={`${opened.key}:${opened.revision}`}
          workflow={workflow.name}
          group={opened}
          canUpdate={canUpdate}
          onSaved={request.reload}
          onClose={closeGroup}
        />
      ) : null}
    </div>
  );
}

/**
 * The approval process has no lifecycle parameters: its approver comes from the approval rules (design §3.11). This
 * card says so in the parameters slot and links there for who may read them.
 */
function ApproverCard({
  canRead,
}: {
  readonly canRead: boolean;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <div className='flex flex-col items-start gap-3 rounded-lg border border-dashed p-4 text-sm'>
      <h3 className='font-medium'>{t('workflows.approvals.approverCard')}</h3>
      <p className='text-muted-foreground'>
        {t('workflows.approvals.description')}
      </p>
      {canRead ? (
        <Button
          variant='outline'
          size='sm'
          nativeButton={false}
          render={<Link to='/settings/approval-rules' />}
        >
          {t('workflows.approvals.rulesLink')}
        </Button>
      ) : null}
    </div>
  );
}
