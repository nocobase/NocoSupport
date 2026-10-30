import { useTranslation } from '@nocobase/i18n/client';
import { useMemo } from 'react';

const TICKET_STATES = new Set(['pending', 'paused', 'done']);
const TICKET_TRANSITIONS = new Set([
  'pause',
  'resume',
  'complete',
  'reopen',
  'changePendingSubstatus',
  'changePausedSubstatus',
  'changeDoneSubstatus',
  // Fired from the customer portal when the customer confirms the problem is solved.
  'customerResolved',
]);
/** The transitions the system fires by itself; their labels say so in words, not with a symbol (F5). */
const AUTOMATIC = new Set([
  'wake',
  'customerReplied',
  'autoClose',
  'taskReturned',
]);
const TASK_STATES = new Set(['todo', 'done', 'cancelled']);
const TASK_TRANSITIONS = new Set(['complete', 'cancel', 'reopen', 'restore']);
const APPROVAL_STATES = new Set([
  'draft',
  'pending',
  'approved',
  'rejected',
  'withdrawn',
]);
const APPROVAL_TRANSITIONS = new Set([
  'submit',
  'approve',
  'reject',
  'withdraw',
]);

/** The workflows this application defines, in the order the catalog lists them. */
export const WORKFLOWS = ['tickets', 'tasks', 'approvals'] as const;
export type WorkflowName = (typeof WORKFLOWS)[number];

/**
 * A workflow's states and transitions in the current language, by their stable names. The two workflows share
 * names (`done`, `complete`, `reopen`), so the labels follow the workflow they belong to.
 */
export function useLifecycleLabels(lifecycle: string): {
  readonly state: (name: string) => string;
  readonly transition: (name: string) => string;
} {
  const { t } = useTranslation();
  return useMemo(() => {
    const created =
      lifecycle === 'tasks'
        ? t('tasks.lifecycle.created')
        : lifecycle === 'approvals'
          ? t('approvals.lifecycle.created')
          : t('tickets.lifecycle.created');
    if (lifecycle === 'approvals')
      return {
        state: (name) =>
          APPROVAL_STATES.has(name)
            ? t(`approvals.lifecycle.states.${name}`)
            : name,
        transition: (name) =>
          name === '$create'
            ? created
            : APPROVAL_TRANSITIONS.has(name)
              ? t(`approvals.lifecycle.transitions.${name}`)
              : name,
      };
    if (lifecycle === 'tasks')
      return {
        state: (name) =>
          TASK_STATES.has(name) ? t(`tasks.status.${name}`) : name,
        transition: (name) =>
          // `$create` is the entry the runtime writes when a record comes into being.
          name === '$create'
            ? created
            : TASK_TRANSITIONS.has(name)
              ? t(`tasks.transitions.${name}`)
              : name,
      };
    return {
      state: (name) =>
        TICKET_STATES.has(name) ? t(`tickets.status.${name}`) : name,
      transition: (name) =>
        name === '$create'
          ? created
          : AUTOMATIC.has(name)
            ? t('tickets.lifecycle.auto', {
                label: t(`tickets.transitions.${name}`),
              })
            : TICKET_TRANSITIONS.has(name)
              ? t(`tickets.transitions.${name}`)
              : name,
    };
  }, [t, lifecycle]);
}

/** The workflow's business title: translated for the ones this application defines, else the server's. */
export function useWorkflowTitle(): (workflow: {
  readonly name: string;
  readonly title: string;
}) => string {
  const { t } = useTranslation();
  return (workflow) =>
    workflow.name === 'tickets'
      ? t('workflows.tickets.title')
      : workflow.name === 'tasks'
        ? t('workflows.tasks.title')
        : workflow.name === 'approvals'
          ? t('workflows.approvals.title')
          : workflow.title;
}
