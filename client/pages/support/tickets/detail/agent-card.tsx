import { useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { RefreshCwIcon, SparklesIcon } from 'lucide-react';
import {
  type ReactElement,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

import { Link, useLocation } from 'react-router';

import { Button } from '#components/ui/button';
import { Skeleton } from '#components/ui/skeleton';
import { useListData } from '#hooks/use-list-data';

import { RelativeTime } from '../../relative-time.js';
import { useTicketFormat } from '../format.js';

import type { Named } from '../../types.js';
import type { ProblemType } from '../../values.js';
import type { TagRef, TicketDetail } from '../types.js';
import { AgentSource, AgentStateMeta } from './agent-source.js';
import { useSuggestionsChanged } from './agent-triage-data.js';
import { NextSteps, type NextStepView } from './next-steps.js';

/** `GET tickets/:id/agentInsights`. */
interface Insights {
  readonly enabled: boolean;
  /** The ticket's one problem type, as a person set or accepted it, with the triage it came from. */
  readonly problemType?: {
    readonly value: ProblemType | null;
    readonly runId: string | null;
  };
  readonly summary: {
    readonly state: 'off' | 'none' | 'needed' | 'pending' | 'ready' | 'failed';
    readonly text: string | null;
    /** When the summary shown was written. */
    readonly at: string | null;
    /** The run it came from, what started it, and whether entries came after what it read: absent from an older server. */
    readonly runId?: string | null;
    readonly trigger?: string | null;
    readonly authorizedBy?: Named | null;
    readonly stale?: boolean;
  };
  /** Absent from a server that does not offer next steps. */
  readonly nextStep?: NextStepView;
  readonly triagePending: boolean;
  readonly customerReply: {
    readonly runId: string;
    readonly trigger?: string | null;
    readonly authorizedBy?: Named | null;
    readonly handoff: { readonly reason: string; readonly note: string } | null;
    /** It sent the reply to the customer itself. */
    readonly sent: boolean;
    /** What it sent was marked wrong, or the customer asked for a person after it. */
    readonly flagged: boolean;
  } | null;
  readonly suggestions: readonly Suggestion[];
  /** The same problem reported by other customers, for this ticket's owner to link to one task. */
  readonly groups: readonly Group[];
  /** A request the customer made that only an approval grants, prepared for the owner to start one. */
  readonly request: {
    readonly runId?: string;
    readonly trigger?: string | null;
    readonly authorizedBy?: Named | null;
    readonly suggestionId: string;
    readonly item: string;
    readonly amount: number | null;
    readonly summary: string;
  } | null;
}
interface Group {
  readonly runId?: string;
  readonly trigger?: string | null;
  readonly authorizedBy?: Named | null;
  readonly suggestionId: string;
  readonly theme: string;
  readonly reason: string;
  readonly others: number;
  readonly task: {
    readonly id: string;
    readonly number: number;
    readonly title: string;
  } | null;
}
interface Suggestion {
  readonly id: string;
  readonly action: 'addTag' | 'setPriority';
  readonly value: string;
  readonly tag: {
    readonly id: string;
    readonly name: string;
    readonly color: TagRef['color'];
  } | null;
  readonly reason: string;
}

/** Long enough not to press on the server, short enough that what someone is waiting for appears as it is written. */
const POLL_MS = 3000;

/**
 * What the agents say about a ticket, at the top of its side column: a summary for whoever just opened it, and what
 * waits on a person beyond the timeline. What triage proposes is decided on the timeline (`TriageActivity`).
 */
export function TicketAgentCard({
  ticket,
  revision,
  onAssisted,
  onAgentsOn,
  onSettled,
}: {
  readonly ticket: TicketDetail;
  /** Its first read answered, or failed: the page shows its side column whole from then on, nothing pushed down. */
  readonly onSettled?: () => void;
  /** Whether the agents are on, as the card reads it: the page offers the assistant beside the composer then. */
  readonly onAgentsOn?: (on: boolean) => void;
  /** The ticket's reads (Refresh, polling, a write) move it, and the card reads again. */
  readonly revision: number;
  /** The assistant may have written to the ticket: read it again. */
  readonly onAssisted: () => void;
}): ReactElement | null {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const api = useApiClient();
  const toaster = useToaster();
  const location = useLocation();
  const path = `tickets/${encodeURIComponent(ticket.id)}`;
  const { data, error, reload } = useListData<{ data: Insights }>(
    `${path}/agentInsights`,
    { keepPreviousData: true },
  );
  const insights = data?.data;
  const [flagging, setFlagging] = useState(false);
  const [grouping, setGrouping] = useState<string>();
  const [dismissing, setDismissing] = useState(false);

  const settled = data !== undefined || error !== undefined;
  useEffect(() => {
    if (settled) onSettled?.();
  }, [settled, onSettled]);

  const enabled = insights?.enabled;
  useEffect(() => {
    if (enabled !== undefined) onAgentsOn?.(enabled);
  }, [enabled, onAgentsOn]);

  // Decided on the timeline: read again, as accepting there changes the ticket.
  useSuggestionsChanged(ticket.id, reload);

  // The ticket moved: read again. The first read is the hook's own.
  const seenRevisionRef = useRef(revision);
  useEffect(() => {
    if (seenRevisionRef.current === revision) return;
    seenRevisionRef.current = revision;
    reload();
  }, [revision, reload]);

  const summaryState = insights?.summary.state;
  const stepState = insights?.nextStep?.state;
  const waiting =
    summaryState === 'pending' ||
    stepState === 'pending' ||
    insights?.triagePending;
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setTimeout(reload, POLL_MS);
    return () => window.clearTimeout(timer);
  }, [waiting, reload, data]);

  const request = useCallback(
    async (again = false): Promise<void> => {
      try {
        await api.request({
          path: `${path}/agentSummary`,
          method: 'POST',
          ...(again ? { query: { again: 'true' } } : {}),
        });
      } finally {
        reload();
      }
    },
    [api, path, reload],
  );
  // Asked once for each ticket as it stands, by whoever opens it: nobody pays for a summary nobody reads.
  const askedRef = useRef<string>(undefined);
  const askKey = `${ticket.id}:${ticket.version}`;
  useEffect(() => {
    if (summaryState !== 'needed' || askedRef.current === askKey) return;
    askedRef.current = askKey;
    void request();
  }, [summaryState, askKey, request]);
  // So is what to do next, again whenever the page reads the ticket and finds it needed.
  const stepAskedRef = useRef<string>(undefined);
  const stepKey = `${ticket.id}:${revision}`;
  useEffect(() => {
    if (stepState !== 'needed' || stepAskedRef.current === stepKey) return;
    stepAskedRef.current = stepKey;
    void api
      .request({ path: `${path}/agentNextStep`, method: 'POST' })
      .catch(() => undefined)
      .finally(reload);
  }, [stepState, stepKey, api, path, reload]);

  if (!insights) return null;
  const handedOver = Boolean(insights.customerReply?.handoff);
  const groups = insights.groups ?? [];
  const asked = insights.request ?? null;
  const sentReply = insights.customerReply?.sent
    ? insights.customerReply
    : null;
  const problemType = insights.problemType;
  const hasSummary =
    Boolean(insights.summary.text) ||
    summaryState === 'pending' ||
    summaryState === 'failed';
  const showsNextStep =
    stepState !== undefined && stepState !== 'off' && stepState !== 'none';
  // The assistant is offered beside the composer, so a card with nothing else to say is not drawn.
  if (
    !showsNextStep &&
    !handedOver &&
    !sentReply &&
    !groups.length &&
    !asked &&
    !hasSummary &&
    !insights.triagePending
  )
    return null;

  // The reply stays with the customer; marking it counts against the agent sending again.
  const flag = async (runId: string): Promise<void> => {
    setFlagging(true);
    try {
      await api.request({
        path: `${path}/agentReplies/${encodeURIComponent(runId)}/flag`,
        method: 'POST',
      });
    } catch {
      toaster.show({ type: 'error', title: t('ticketAgent.flagFailed') });
    } finally {
      setFlagging(false);
      reload();
    }
  };
  // Linking writes what linking by hand does, and a task the grouping has not got yet is created by whoever accepts first.
  const decideGroup = async (group: Group, accept: boolean): Promise<void> => {
    setGrouping(group.suggestionId);
    const id = encodeURIComponent(group.suggestionId);
    try {
      if (accept) {
        const { data } = await api.request<{
          data: { task: { number: number }; created: boolean };
        }>({ path: `${path}/agentGroups/${id}/accept`, method: 'POST' });
        toaster.show({
          type: 'success',
          title: t(
            data.created
              ? 'ticketAgent.groupCreated'
              : 'ticketAgent.groupLinked',
            { number: data.task.number },
          ),
        });
        onAssisted();
      } else
        await api.request({
          path: `${path}/agentSuggestions/${id}/reject`,
          method: 'POST',
        });
    } catch {
      toaster.show({ type: 'error', title: t('ticketAgent.groupFailed') });
    } finally {
      setGrouping(undefined);
      reload();
    }
  };
  // Set aside when it is not something to approve after all; the approval itself is started from the button.
  const dismissRequest = async (suggestionId: string): Promise<void> => {
    setDismissing(true);
    try {
      await api.request({
        path: `${path}/agentSuggestions/${encodeURIComponent(suggestionId)}/reject`,
        method: 'POST',
      });
    } catch {
      toaster.show({ type: 'error', title: t('ticketAgent.rejectFailed') });
    } finally {
      setDismissing(false);
      reload();
    }
  };

  return (
    <section
      aria-label={t('ticketAgent.title')}
      // An unframed card of the side column, as the property cards are: the rule under it runs the column's full width
      // (styles.css), not stopping at the column's padding.
      data-framed='false'
      className='flex flex-col gap-3'
    >
      {/* Headed in its place whenever summaries are on, saying so when the ticket is too short for one. */}
      {hasSummary || summaryState === 'none' ? (
        <div className='flex items-center justify-between gap-2'>
          {/* Titled as the side column's other cards are. */}
          <h2 className='flex items-center gap-1.5 text-sm font-semibold text-muted-foreground'>
            <SparklesIcon className='size-3.5' aria-hidden />
            {/* What the card mostly holds now that triage is decided on the timeline; the region keeps the agents' name. */}
            {t('ticketAgent.summary')}
          </h2>
          {/* When it was written, so whoever reads it knows what it can have read; a newer one may be on its way. */}
          {insights.summary.text && insights.summary.at ? (
            <div className='flex items-center gap-0.5'>
              <p className='text-xs text-muted-foreground'>
                {t('ticketAgent.summaryAt')}{' '}
                <RelativeTime
                  at={insights.summary.at}
                  full={format.fullDateTime(insights.summary.at)}
                />
                {summaryState === 'pending'
                  ? ` · ${t('ticketAgent.summaryUpdating')}`
                  : ''}
              </p>
              {/* Written again on the asker's word, when it reads wrong or the way summaries are written changed. */}
              {summaryState === 'ready' ||
              summaryState === 'failed' ||
              (insights.summary.stale && summaryState !== 'pending') ? (
                <Button
                  variant='ghost'
                  size='icon-xs'
                  aria-label={t('ticketAgent.summaryAgain')}
                  title={t('ticketAgent.summaryAgain')}
                  onClick={() => void request(true)}
                >
                  <RefreshCwIcon />
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
      {insights.customerReply?.handoff ? (
        <div
          role='note'
          className='flex flex-col gap-1 rounded-md bg-(--status-warning-background) p-2 text-xs'
        >
          <p className='font-medium text-(--status-warning)'>
            {t('ticketAgent.handoffTitle', {
              reason: t(
                `ticketAgent.handoffReasons.${insights.customerReply.handoff.reason}`,
                {
                  defaultValue: t('ticketAgent.handoffReasons.noKnowledge'),
                },
              ),
            })}
          </p>
          {insights.customerReply.handoff.note ? (
            <p>{insights.customerReply.handoff.note}</p>
          ) : null}
          <AgentSource
            source={insights.customerReply}
            target={{ runId: insights.customerReply.runId }}
          />
        </div>
      ) : null}
      {sentReply ? (
        <div
          role='note'
          className='flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted p-2 text-xs'
        >
          <div className='flex flex-col gap-0.5'>
            <p>
              {sentReply.flagged
                ? t('ticketAgent.sentFlagged')
                : t('ticketAgent.sentReply')}
            </p>
            <AgentSource
              source={sentReply}
              target={{ runId: sentReply.runId }}
            />
          </div>
          {sentReply.flagged || !ticket.can.handle ? null : (
            <Button
              variant='outline'
              size='xs'
              disabled={flagging}
              onClick={() => void flag(sentReply.runId)}
            >
              {t('ticketAgent.flag')}
            </Button>
          )}
        </div>
      ) : null}
      {asked ? (
        <div
          role='note'
          className='flex flex-col gap-1.5 rounded-md bg-muted p-2 text-xs'
        >
          <p className='font-medium'>
            {t('ticketAgent.requestTitle', {
              item: t(`approvals.items.${asked.item}`, {
                defaultValue: asked.item,
              }),
            })}
          </p>
          <p className='text-muted-foreground'>{asked.summary}</p>
          <AgentSource
            source={asked}
            target={asked.runId ? { runId: asked.runId } : null}
          />
          {ticket.can.handle ? (
            <div className='flex flex-wrap items-center gap-2'>
              <Button
                size='xs'
                nativeButton={false}
                render={
                  <Link
                    to={{ pathname: 'new-approval', search: location.search }}
                    state={{
                      agentRequest: {
                        suggestionId: asked.suggestionId,
                        itemKey: asked.item,
                        amount: asked.amount,
                        description: asked.summary,
                      },
                    }}
                  />
                }
              >
                {t('ticketAgent.requestStart')}
              </Button>
              <Button
                variant='ghost'
                size='xs'
                disabled={dismissing}
                onClick={() => void dismissRequest(asked.suggestionId)}
              >
                {t('ticketAgent.requestDismiss')}
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
      {groups.map((group) => (
        <div
          key={group.suggestionId}
          role='note'
          className='flex flex-col gap-1.5 rounded-md bg-muted p-2 text-xs'
        >
          <p className='font-medium'>
            {t('ticketAgent.groupTitle', { theme: group.theme })}
          </p>
          <p className='text-muted-foreground'>
            {t('ticketAgent.groupOthers', { count: group.others })}
            {group.reason ? ` ${group.reason}` : ''}
          </p>
          <AgentSource
            source={group}
            target={group.runId ? { runId: group.runId } : null}
          />
          {ticket.can.handle ? (
            <div className='flex flex-wrap items-center gap-2'>
              <Button
                size='xs'
                disabled={grouping !== undefined}
                onClick={() => void decideGroup(group, true)}
              >
                {group.task
                  ? t('ticketAgent.groupLink', {
                      number: group.task.number,
                      title: group.task.title,
                    })
                  : t('ticketAgent.groupCreate')}
              </Button>
              <Button
                variant='ghost'
                size='xs'
                disabled={grouping !== undefined}
                onClick={() => void decideGroup(group, false)}
              >
                {t('ticketAgent.groupReject')}
              </Button>
            </div>
          ) : null}
        </div>
      ))}
      {insights.summary.text ? (
        <div className='flex flex-col gap-1'>
          <p className='text-sm' title={t('ticketAgent.source')}>
            {insights.summary.text}
          </p>
          <AgentStateMeta
            stale={insights.summary.stale && summaryState !== 'pending'}
            source={insights.summary}
            runId={insights.summary.runId}
          />
        </div>
      ) : summaryState === 'none' ? (
        <p className='text-xs text-muted-foreground'>
          {t('ticketAgent.summaryNone')}
        </p>
      ) : summaryState === 'pending' ? (
        <div
          role='status'
          aria-label={t('ticketAgent.summarizing')}
          className='flex flex-col gap-1.5'
        >
          <Skeleton className='h-3.5 w-full' />
          <Skeleton className='h-3.5 w-4/5' />
        </div>
      ) : null}
      {problemType?.value ? (
        <div className='flex flex-wrap items-center gap-x-2 gap-y-1 text-xs'>
          <span className='text-muted-foreground'>
            {t('ticketAgent.problemType')}
          </span>
          <span className='font-medium'>
            {t(`problemTypes.${problemType.value}`)}
          </span>
          {problemType.runId ? (
            <AgentSource source={{}} target={{ runId: problemType.runId }} />
          ) : null}
        </div>
      ) : null}
      {insights.nextStep ? (
        <NextSteps
          ticket={ticket}
          step={insights.nextStep}
          onDecided={reload}
        />
      ) : null}
      {summaryState === 'failed' ? (
        <div className='flex items-center gap-2 text-xs text-muted-foreground'>
          {t('ticketAgent.summaryFailed')}
          <Button variant='link' size='xs' onClick={() => void request()}>
            {t('ticketAgent.retry')}
          </Button>
        </div>
      ) : null}
      {/* What triage proposes is decided on the timeline, where it stands among what it read. */}
      {insights.triagePending ? (
        <p role='status' className='text-xs text-muted-foreground'>
          {t('ticketAgent.thinking')}
        </p>
      ) : null}
    </section>
  );
}
