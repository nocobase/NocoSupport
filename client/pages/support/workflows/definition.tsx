import { usePageBreadcrumb } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import type { LifecycleDescription } from '@nocobase/lifecycle';
import { ShuffleIcon } from 'lucide-react';
import { type ReactElement, useEffect, useRef } from 'react';
import { Link, useLocation, useParams, useResolvedPath } from 'react-router';

import { LifecycleDiagram } from '#components/lifecycle-diagram';
import { BackButton } from '#components/back-button';
import { PageHeader } from '#components/page-header';
import { Button } from '#components/ui/button';
import { Empty, EmptyDescription } from '#components/ui/empty';
import { Skeleton } from '#components/ui/skeleton';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '#components/ui/tooltip';
import { WorkflowDefinitionDetail } from '#extensions/nocobase-workflow-management/layout';
import { useListData } from '#hooks/use-list-data';

import { statusOf } from '../errors.js';
import { LoadError } from '../load-error.js';
import { useLifecycleLabels, useWorkflowTitle } from './labels.js';
import {
  GROUP_ORDER,
  GROUP_SPECS,
  parameterFieldId,
  parameterHeadingId,
  type ParameterGroup,
} from './parameter-specs.js';
import { ParameterGroupCard } from './parameter-cards.js';
import { useTicketFormat } from '../tickets/format.js';

interface WorkflowDetail {
  readonly name: string;
  readonly title: string;
  readonly description: { readonly description: LifecycleDescription };
  readonly parameterGroups: readonly ParameterGroup[];
  /** The tickets workflow: its enabled sub-statuses. */
  readonly substatuses?: readonly {
    readonly status: string;
    readonly key: string;
    readonly name: string | null;
  }[];
  readonly can: { readonly update: boolean };
}

/**
 * The automatic ticket transitions that only a certain sub-status can take, which the diagram's three states cannot
 * show. Keyed by the transition's stored name.
 */
const SUBSTATUS_OF_AUTOMATIC = {
  autoClose: 'waitingCustomer',
  wake: 'scheduled',
  taskReturned: 'waitingInternal',
} as const;

/**
 * Route `definitions/:lifecycle`: a workflow's diagram beside its parameters (Lifecycle UI). The ticket workflow has
 * one: how many days a done ticket can be reopened, read live by the `reopen` transition.
 */
export default function WorkflowDefinitionPage(): ReactElement {
  const { t } = useTranslation();
  const { lifecycle = '' } = useParams();
  const title = useWorkflowTitle();
  const labels = useLifecycleLabels(lifecycle);
  const format = useTicketFormat();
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
  const request = useListData<{ data: WorkflowDetail }>(
    `workflows/${encodeURIComponent(lifecycle)}`,
  );
  const workflow = request.data?.data;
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
  const canUpdateNow = Boolean(workflow?.can.update && update.can);
  // Arriving from Edit parameters (`#waiting-customer`): the group's first field for an editor, its heading for a reader.
  const arrivedRef = useRef(false);
  useEffect(() => {
    if (arrivedRef.current || !workflow || !location.hash) return;
    const anchor = location.hash.slice(1);
    const key = Object.keys(GROUP_SPECS).find(
      (name) => GROUP_SPECS[name]?.anchor === anchor,
    );
    if (!key) return;
    arrivedRef.current = true;
    requestAnimationFrame(() => {
      document.getElementById(anchor)?.scrollIntoView({ block: 'start' });
      const first = GROUP_SPECS[key]?.fields[0];
      const target =
        canUpdateNow && first
          ? document.getElementById(parameterFieldId(key, first.key))
          : document.getElementById(parameterHeadingId(key));
      target?.focus({ preventScroll: true });
    });
  }, [canUpdateNow, location.hash, workflow]);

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

  const canUpdate = canUpdateNow;
  const groups = GROUP_ORDER.map((key) =>
    workflow.parameterGroups.find((item) => item.key === key),
  ).filter((item): item is ParameterGroup => item !== undefined);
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
                : // Who gets a new ticket comes from the assignment rules, an app-owned editor: the Open node links
                  // there for who may read them (preset workflows design §4.2).
                  workflow.name === 'tickets' && assignmentRulesRead.can
                  ? (state) =>
                      // An icon button with its name in a tooltip: a text button took the node's width and clipped
                      // the state's own label in English ("Open" → "O…").
                      state.name === 'pending' ? (
                        <Tooltip>
                          <TooltipTrigger
                            render={
                              <Button
                                variant='outline'
                                size='icon-sm'
                                aria-label={t('workflows.params.rulesLink')}
                                nativeButton={false}
                                render={
                                  <Link to='/settings/assignment-rules' />
                                }
                              />
                            }
                          >
                            <ShuffleIcon />
                          </TooltipTrigger>
                          <TooltipContent side='top'>
                            {t('workflows.params.rulesLink')}
                          </TooltipContent>
                        </Tooltip>
                      ) : null
                  : undefined
            }
            presentation='process'
            stateKind={() => 'work'}
            stateLabel={(state) => labels.state(state.name)}
            transitionLabel={(transition) => {
              const key =
                workflow.name === 'tickets'
                  ? SUBSTATUS_OF_AUTOMATIC[
                      transition.name as keyof typeof SUBSTATUS_OF_AUTOMATIC
                    ]
                  : undefined;
              return key
                ? t(
                    `workflows.tickets.automatic.${transition.name as keyof typeof SUBSTATUS_OF_AUTOMATIC}`,
                    {
                      substatus: format.substatusName(
                        workflow.substatuses?.find(
                          (item) => item.key === key,
                        ) ?? { key, name: null },
                      ),
                    },
                  )
                : labels.transition(transition.name);
            }}
            nodeDescription={
              workflow.substatuses
                ? (node) =>
                    workflow
                      .substatuses!.filter((item) => item.status === node.id)
                      .map((item) => format.substatusName(item))
                      .join(' · ') || undefined
                : undefined
            }
            // A bound state or transition focuses its group's field in the parameter Cards beside the diagram.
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
                      const field = group
                        ? Object.keys(group.fields)[0]
                        : undefined;
                      if (!group || !field) return;
                      const target = document.getElementById(
                        parameterFieldId(group.key, field),
                      );
                      target?.scrollIntoView({ block: 'center' });
                      target?.focus();
                    },
                  }
                : undefined
            }
          />
        }
        parametersLayout={groups.length > 0 ? 'stack' : 'card'}
        parameters={
          workflow.name === 'approvals' ? (
            <ApproverCard canRead={rulesRead.can} />
          ) : groups.length > 0 ? (
            groups.map((group) => (
              <ParameterGroupCard
                key={`${group.key}:${group.revision}`}
                workflow={workflow.name}
                group={group}
                canUpdate={canUpdate}
                onSaved={request.reload}
              />
            ))
          ) : (
            <Empty className='min-h-40 border border-dashed p-6 md:p-6'>
              <EmptyDescription>{t('workflows.noParameters')}</EmptyDescription>
            </Empty>
          )
        }
      />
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
