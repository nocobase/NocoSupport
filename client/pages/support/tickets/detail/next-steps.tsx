import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import {
  CircleCheckIcon,
  HourglassIcon,
  ListPlusIcon,
  ListTodoIcon,
  type LucideIcon,
  MessageSquarePlusIcon,
  NotebookPenIcon,
  RefreshCwIcon,
  ReplyIcon,
  SparklesIcon,
  StampIcon,
  XIcon,
} from 'lucide-react';
import type { ReactElement } from 'react';
import { Link, useLocation } from 'react-router';

import { Button } from '#components/ui/button';
import { Skeleton } from '#components/ui/skeleton';

import { RelativeTime } from '../../relative-time.js';
import { useTicketFormat } from '../format.js';
import type { TicketDetail } from '../types.js';
import { AgentStateMeta } from './agent-source.js';
import { askComposer } from './composer-requests.js';

export type NextStepKind =
  | 'reply'
  | 'askInfo'
  | 'note'
  | 'followTask'
  | 'newTask'
  | 'approval'
  | 'resolve'
  | 'wait';

/** One action of the latest next step still waiting (`agentInsights.nextStep.actions`). */
export interface NextStepAction {
  readonly suggestionId: string;
  readonly kind: NextStepKind;
  readonly reason: string;
  readonly text?: string;
  readonly title?: string;
  readonly task?: { readonly id: string; readonly number: number };
  readonly item?: string;
  readonly amount?: number;
}

export interface NextStepView {
  readonly state: 'off' | 'none' | 'needed' | 'pending' | 'ready' | 'failed';
  readonly at: string | null;
  /** The run it came from, what started it, and whether entries came after what it read: absent from an older server. */
  readonly runId?: string | null;
  readonly trigger?: string | null;
  readonly authorizedBy?: { readonly id: string; readonly name: string } | null;
  readonly stale?: boolean;
  readonly actions: readonly NextStepAction[];
}

const ICONS: Readonly<Record<NextStepKind, LucideIcon>> = {
  reply: ReplyIcon,
  askInfo: MessageSquarePlusIcon,
  note: NotebookPenIcon,
  followTask: ListTodoIcon,
  newTask: ListPlusIcon,
  approval: StampIcon,
  resolve: CircleCheckIcon,
  wait: HourglassIcon,
};

/** What opens the composer, which only someone who may handle the ticket has. */
const COMPOSING: readonly NextStepKind[] = [
  'reply',
  'askInfo',
  'note',
  'wait',
  'resolve',
];

/**
 * What to do next on the ticket, under its summary: each action a button that does it where the page does, with why,
 * and set aside with ✕. Taking or setting one aside is recorded first, so it counts for the next steps.
 *
 * The summary and the next step are one answer of one run. `embedded`, it is the second half of that answer under the
 * summary, which already says when it was written, what started it and how to have it written again, so it brings
 * only a small heading of its own. Standing alone, as when the ticket has no summary to show, it carries all of that.
 */
export function NextSteps({
  ticket,
  step,
  embedded = false,
  onDecided,
}: {
  readonly ticket: TicketDetail;
  readonly step: NextStepView;
  /** Under the summary it was written with, which carries the time, the source and the way to write both again. */
  readonly embedded?: boolean;
  readonly onDecided: () => void;
}): ReactElement | null {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const api = useApiClient();
  const location = useLocation();
  const path = `tickets/${encodeURIComponent(ticket.id)}/agentNextStep`;
  const decide = (action: NextStepAction, decision: 'take' | 'dismiss') =>
    api
      .request({
        path: `${path}/${encodeURIComponent(action.suggestionId)}/${decision}`,
        method: 'POST',
      })
      .catch(() => undefined)
      .finally(onDecided);

  const take = (action: NextStepAction): void => {
    void decide(action, 'take');
    if (action.kind === 'reply') askComposer(ticket.id, { mode: 'reply' });
    if (action.kind === 'askInfo')
      askComposer(ticket.id, { mode: 'reply', text: action.text });
    if (action.kind === 'note') askComposer(ticket.id, { mode: 'note' });
    if (action.kind === 'wait')
      askComposer(ticket.id, { mode: 'reply', action: 'wait' });
    if (action.kind === 'resolve')
      askComposer(ticket.id, { mode: 'reply', action: 'done' });
  };
  // Those that open a page over the ticket go there as a link, so the address says where they are.
  const linkOf = (action: NextStepAction) =>
    action.kind === 'followTask' && action.task
      ? { pathname: `tasks/${encodeURIComponent(action.task.id)}` }
      : action.kind === 'newTask'
        ? { pathname: 'new-task', state: { title: action.title } }
        : action.kind === 'approval'
          ? {
              pathname: 'new-approval',
              state: {
                agentRequest: {
                  itemKey: action.item,
                  amount: action.amount ?? null,
                  description: action.reason,
                },
              },
            }
          : null;

  if (step.state === 'off' || step.state === 'none') return null;
  // An action of a kind this page no longer offers, proposed by a run from before, is left out until the next run.
  const actions = step.actions.filter((action) => action.kind in ICONS);
  const waiting = step.state === 'pending' && !actions.length;
  return (
    <section
      aria-label={t('ticketAgent.nextStep.title')}
      className='flex flex-col gap-2'
    >
      {embedded ? (
        <h4 className='text-xs font-medium'>
          {t('ticketAgent.nextStep.title')}
        </h4>
      ) : (
        <>
          {/* Headed as the summary is: what it is, when it was worked out, and to have it worked out again. */}
          <div className='flex items-center justify-between gap-2'>
            <h3 className='flex items-center gap-1.5 text-sm font-semibold text-muted-foreground'>
              <SparklesIcon className='size-3.5' aria-hidden />
              {t('ticketAgent.nextStep.title')}
            </h3>
            {step.at ? (
              <div className='flex items-center gap-0.5'>
                <p className='text-xs text-muted-foreground'>
                  {t('ticketAgent.summaryAt')}{' '}
                  <RelativeTime
                    at={step.at}
                    full={format.fullDateTime(step.at)}
                  />
                  {step.state === 'pending'
                    ? ` · ${t('ticketAgent.summaryUpdating')}`
                    : ''}
                </p>
                {step.state === 'ready' ||
                step.state === 'failed' ||
                (step.stale && step.state !== 'pending') ? (
                  <Button
                    variant='ghost'
                    size='icon-xs'
                    aria-label={t('ticketAgent.nextStep.again')}
                    title={t('ticketAgent.summaryAgain')}
                    onClick={() =>
                      void api
                        .request({
                          path,
                          method: 'POST',
                          query: { again: 'true' },
                        })
                        .catch(() => undefined)
                        .finally(onDecided)
                    }
                  >
                    <RefreshCwIcon />
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>
          {step.at ? (
            <AgentStateMeta
              stale={step.stale}
              source={step}
              runId={step.runId}
            />
          ) : null}
        </>
      )}
      {waiting ? (
        <div
          role='status'
          aria-label={t('ticketAgent.nextStep.thinking')}
          className='flex flex-col gap-1.5'
        >
          <Skeleton className='h-6 w-2/5' />
          <Skeleton className='h-3.5 w-4/5' />
        </div>
      ) : actions.length ? (
        <ul className='flex flex-col gap-2'>
          {actions.map((action) => {
            const Icon = ICONS[action.kind];
            const label =
              action.kind === 'followTask' && action.task
                ? t('ticketAgent.nextStep.kinds.followTaskNumbered', {
                    number: action.task.number,
                  })
                : t(`ticketAgent.nextStep.kinds.${action.kind}`);
            const link = linkOf(action);
            const allowed =
              !COMPOSING.includes(action.kind) || ticket.can.handle;
            return (
              <li key={action.suggestionId} className='flex flex-col gap-0.5'>
                <div className='flex items-center justify-between gap-2'>
                  {link ? (
                    <Button
                      variant='outline'
                      size='xs'
                      nativeButton={false}
                      render={
                        <Link
                          to={{
                            pathname: link.pathname,
                            search: location.search,
                          }}
                          state={'state' in link ? link.state : undefined}
                          onClick={() => void decide(action, 'take')}
                        />
                      }
                    >
                      <Icon data-icon='inline-start' />
                      {label}
                    </Button>
                  ) : (
                    <Button
                      variant='outline'
                      size='xs'
                      disabled={!allowed}
                      onClick={() => take(action)}
                    >
                      <Icon data-icon='inline-start' />
                      {label}
                    </Button>
                  )}
                  <Button
                    variant='ghost'
                    size='icon-xs'
                    aria-label={`${t('ticketAgent.nextStep.dismiss')} ${label}`}
                    title={t('ticketAgent.nextStep.dismiss')}
                    onClick={() => void decide(action, 'dismiss')}
                  >
                    <XIcon />
                  </Button>
                </div>
                <p className='text-xs text-muted-foreground'>{action.reason}</p>
              </li>
            );
          })}
        </ul>
      ) : step.state === 'ready' ? (
        <p className='text-xs text-muted-foreground'>
          {t('ticketAgent.nextStep.nothing')}
        </p>
      ) : null}
    </section>
  );
}
