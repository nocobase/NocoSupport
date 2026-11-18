import { useApiClient, useToaster } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import {
  BookOpenTextIcon,
  CircleCheckIcon,
  CircleMinusIcon,
  CornerDownRightIcon,
  HistoryIcon,
  NotebookPenIcon,
  RefreshCwIcon,
  ReplyIcon,
  SparklesIcon,
} from 'lucide-react';
import {
  type ReactElement,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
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
import type { TagRef, TicketDetail } from '../types.js';
import { AgentSource, AgentStateMeta } from './agent-source.js';
import { useSuggestionsChanged } from './agent-triage-data.js';
import { TriageProposals } from './agent-triage.js';
import { askComposer, useReplyAvailability } from './composer-requests.js';
import { usePublishInvestigationFreshness } from './investigation-freshness.js';
import { NextSteps, type NextStepView } from './next-steps.js';
import {
  AssistantConversation,
  type FollowUpTarget,
} from './ticket-assistant.js';

/** A source an investigation accounts for, checked or not, and why not. */
interface SourceCheck {
  readonly source: string;
  readonly status: 'checked' | 'skipped';
  readonly reason?: string;
  readonly count?: number;
  readonly syncedAt?: string | null;
}

/** `agentInsights.investigation`: the look into the ticket as it arrived. */
interface InvestigationView {
  readonly state: 'off' | 'none' | 'pending' | 'ready' | 'failed';
  readonly runId: string | null;
  readonly trigger?: string | null;
  readonly authorizedBy?: Named | null;
  readonly at: string | null;
  readonly summary: string | null;
  readonly avoid: readonly string[];
  readonly sources: readonly SourceCheck[];
  readonly stale: boolean;
  readonly failure: { readonly runId: string; readonly code: string } | null;
}

/** `GET tickets/:id/agentInsights`. */
interface Insights {
  readonly enabled: boolean;
  /** Absent, or null, from a server that does not investigate. */
  readonly investigation?: InvestigationView | null;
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
  /** The triage that proposed it: absent from an older server. */
  readonly runId?: string;
}

/** Long enough not to press on the server, short enough that what someone is waiting for appears as it is written. */
const POLL_MS = 3000;

/** One part of the panel, headed as the side column's cards head their rows. */
function PanelSection({
  title,
  children,
}: {
  readonly title: string;
  readonly children: ReactNode;
}): ReactElement {
  const id = useId();
  return (
    <div role='group' aria-labelledby={id} className='flex flex-col gap-2'>
      <h3
        id={id}
        className='text-xs font-medium tracking-wide text-muted-foreground uppercase'
      >
        {title}
      </h3>
      {children}
    </div>
  );
}

/** Asks the conversation below about an output above, for its next question. */
function FollowUpButton({
  onClick,
}: {
  readonly onClick: () => void;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <Button variant='ghost' size='xs' onClick={onClick}>
      <CornerDownRightIcon data-icon='inline-start' />
      {t('ticketAgent.followUp')}
    </Button>
  );
}

/**
 * Draft a reply: asks the composer for a reply drafted as it opens. When the ticket takes no reply now, it stays grey
 * and says why, in the words the composer's Reply tab uses, rather than opening a note in its place.
 */
function DraftReplyAction({
  ticketId,
}: {
  readonly ticketId: string;
}): ReactElement {
  const { t } = useTranslation();
  const reply = useReplyAvailability(ticketId);
  const reasonId = useId();
  const unavailable = reply !== undefined && !reply.canReply;
  return (
    <>
      <Button
        variant='outline'
        size='xs'
        disabled={unavailable}
        aria-describedby={unavailable ? reasonId : undefined}
        onClick={() => askComposer(ticketId, { mode: 'reply', draft: true })}
      >
        <ReplyIcon data-icon='inline-start' />
        {t('ticketAgent.actions.draftReply')}
      </Button>
      {unavailable ? (
        <p
          id={reasonId}
          className='order-last basis-full text-xs text-muted-foreground'
        >
          {t('ticketAgent.actions.draftUnavailable', {
            reason: reply.reason ?? t('tickets.composer.replyUnavailable'),
          })}
        </p>
      ) : null}
    </>
  );
}

/** Which sources an investigation checked, and why it did not check the others. */
function InvestigationSources({
  sources,
}: {
  readonly sources: readonly SourceCheck[];
}): ReactElement | null {
  const { t } = useTranslation();
  const format = useTicketFormat();
  if (!sources.length) return null;
  const checked = sources.filter((one) => one.status === 'checked').length;
  return (
    <details className='text-xs'>
      <summary className='w-fit cursor-pointer text-muted-foreground select-none hover:text-primary'>
        {t('ticketAgent.investigation.sourcesSummary', {
          checked,
          skipped: sources.length - checked,
        })}
      </summary>
      <ul className='mt-1.5 flex flex-col gap-1'>
        {sources.map((one) => (
          <li key={one.source} className='flex items-start gap-1.5'>
            {one.status === 'checked' ? (
              <CircleCheckIcon
                className='mt-0.5 size-3.5 shrink-0 text-(--status-success)'
                aria-hidden
              />
            ) : (
              <CircleMinusIcon
                className='mt-0.5 size-3.5 shrink-0 text-muted-foreground'
                aria-hidden
              />
            )}
            <span>
              <span className='font-medium'>
                {t(`ticketAgent.investigation.sources.${one.source}`, {
                  defaultValue: one.source,
                })}
              </span>
              <span className='text-muted-foreground'>
                {' · '}
                {one.status === 'checked'
                  ? one.count === undefined
                    ? t('ticketAgent.investigation.checked')
                    : t('ticketAgent.investigation.found', {
                        count: one.count,
                      })
                  : t(`ticketAgent.investigation.reasons.${one.reason}`, {
                      defaultValue: t('ticketAgent.investigation.notChecked'),
                    })}
                {one.syncedAt ? (
                  <>
                    {' · '}
                    {t('ticketAgent.investigation.syncedAt')}{' '}
                    <RelativeTime
                      at={one.syncedAt}
                      full={format.fullDateTime(one.syncedAt)}
                    />
                  </>
                ) : null}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}

/**
 * The support assistant, at the top of the ticket's side column: everything the agents say about the ticket in one
 * place, from where it stands to what waits on a person, the common actions, and a conversation that can follow up on
 * any of it. The ticket's page and its drawer show the same panel. What triage proposes waits here to be decided, and
 * the timeline keeps the record of it (`TriageActivity`); translating a reply stays beside the reply box.
 */
export function TicketAssistantPanel({
  ticket,
  revision,
  onAssisted,
  onSettled,
  drawers = false,
}: {
  readonly ticket: TicketDetail;
  /** Its first read answered, or failed: the page shows its side column whole from then on, nothing pushed down. */
  readonly onSettled?: () => void;
  /** The ticket's reads (Refresh, polling, a write) move it, and the panel reads again. */
  readonly revision: number;
  /** The assistant may have written to the ticket: read it again. */
  readonly onAssisted: () => void;
  /** The company's tickets open in a drawer over the ticket, as its name does in the customer card. */
  readonly drawers?: boolean;
}): ReactElement | null {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const api = useApiClient();
  const toaster = useToaster();
  const location = useLocation();
  const companiesView = useCan({
    resource: { type: 'composite', id: 'support.companies' },
    action: 'view',
  });
  const path = `tickets/${encodeURIComponent(ticket.id)}`;
  const { data, error, reload } = useListData<{ data: Insights }>(
    `${path}/agentInsights`,
    { keepPreviousData: true },
  );
  const insights = data?.data;
  const [flagging, setFlagging] = useState(false);
  const [grouping, setGrouping] = useState<string>();
  const [dismissing, setDismissing] = useState(false);
  const [followUp, setFollowUp] = useState<FollowUpTarget | null>(null);
  const clearFollowUp = useCallback(() => setFollowUp(null), []);

  const settled = data !== undefined || error !== undefined;
  useEffect(() => {
    if (settled) onSettled?.();
  }, [settled, onSettled]);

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
  const investigation = insights?.investigation ?? null;
  usePublishInvestigationFreshness(
    ticket.id,
    investigation?.runId ?? null,
    investigation?.stale ?? false,
  );
  const waiting =
    summaryState === 'pending' ||
    stepState === 'pending' ||
    investigation?.state === 'pending' ||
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
  // Asked once for each ticket as it stands, by whoever opens it: nobody pays for a summary nobody reads. A ticket the
  // agents looked into as it came in has its investigation instead, and the server never says one is needed then.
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
  const investigated =
    investigation?.state === 'ready' ||
    investigation?.state === 'pending' ||
    investigation?.state === 'failed';
  const fromInvestigation = Boolean(
    insights.summary.runId &&
    investigation?.runId &&
    insights.summary.runId === investigation.runId,
  );
  const hasSummary =
    Boolean(insights.summary.text) ||
    summaryState === 'pending' ||
    summaryState === 'failed';
  const showsNextStep =
    stepState !== undefined && stepState !== 'off' && stepState !== 'none';
  // Triage's proposals for the ticket's fields, for whoever may handle it; the next step's own are offered above.
  const proposals =
    ticket.can.handle && ticket.status !== 'done'
      ? insights.suggestions.filter(
          (item) => item.action === 'addTag' || item.action === 'setPriority',
        )
      : [];
  const waitsOnPeople =
    handedOver ||
    Boolean(sentReply) ||
    groups.length > 0 ||
    Boolean(asked) ||
    proposals.length > 0;
  const saysWhereItStands =
    hasSummary || investigated || insights.triagePending;
  // Too short for a summary is said only above something else to read.
  const hasStatus =
    saysWhereItStands || (summaryState === 'none' && showsNextStep);
  // With the agents off, only what they said before is left to show.
  if (
    !insights.enabled &&
    !saysWhereItStands &&
    !showsNextStep &&
    !waitsOnPeople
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

  const company = ticket.company;
  const companyTickets = company
    ? drawers
      ? `companies/${encodeURIComponent(company.id)}/tickets`
      : `/companies/${encodeURIComponent(company.id)}/tickets`
    : null;

  return (
    <section
      aria-label={t('ticketAgent.panelTitle')}
      // An unframed card of the side column, as the property cards are: the rule under it runs the column's full width
      // (styles.css), not stopping at the column's padding.
      data-framed='false'
      className='flex flex-col gap-4'
    >
      {/* Titled as the side column's other cards are. */}
      <h2 className='flex items-center gap-1.5 text-sm font-semibold text-muted-foreground'>
        <SparklesIcon className='size-3.5 text-(--ai)' aria-hidden />
        {t('ticketAgent.panelTitle')}
      </h2>

      {hasStatus ? (
        <PanelSection title={t('ticketAgent.sections.status')}>
          {/* When the summary shown was written, so whoever reads it knows what it can have read. */}
          {insights.summary.text && insights.summary.at ? (
            <div className='flex items-center justify-between gap-2'>
              <span className='shrink-0 text-xs font-medium'>
                {fromInvestigation
                  ? t('ticketAgent.investigation.from')
                  : t('ticketAgent.summary')}
              </span>
              <p className='ml-auto text-xs text-muted-foreground'>
                {t('ticketAgent.summaryAt')}{' '}
                <RelativeTime
                  at={insights.summary.at}
                  full={format.fullDateTime(insights.summary.at)}
                />
                {summaryState === 'pending'
                  ? ` · ${t('ticketAgent.summaryUpdating')}`
                  : ''}
              </p>
              {/* Written again on the asker's word, when it reads wrong or is out of date. */}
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
          {insights.summary.text ? (
            <div className='flex flex-col gap-1'>
              <p className='text-sm' title={t('ticketAgent.source')}>
                {insights.summary.text}
              </p>
              <div className='flex flex-wrap items-center justify-between gap-1'>
                <AgentStateMeta
                  stale={insights.summary.stale}
                  source={insights.summary}
                  runId={insights.summary.runId}
                />
                {insights.enabled && insights.summary.runId ? (
                  <FollowUpButton
                    onClick={() =>
                      setFollowUp({
                        runId: insights.summary.runId!,
                        label: fromInvestigation
                          ? t('ticketAgent.investigation.name')
                          : t('ticketAgent.summary'),
                      })
                    }
                  />
                ) : null}
              </div>
            </div>
          ) : investigation?.state === 'pending' ? (
            <div
              role='status'
              aria-label={t('ticketAgent.investigation.pending')}
              className='flex flex-col gap-1.5'
            >
              <p className='text-xs text-muted-foreground'>
                {t('ticketAgent.investigation.pending')}
              </p>
              <Skeleton className='h-3.5 w-full' />
              <Skeleton className='h-3.5 w-4/5' />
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
          {fromInvestigation && investigation?.avoid.length ? (
            <div
              role='note'
              className='flex flex-col gap-0.5 rounded-md bg-(--status-warning-background) p-2 text-xs'
            >
              <p className='font-medium text-(--status-warning)'>
                {t('ticketAgent.investigation.avoid')}
              </p>
              <ul className='list-disc pl-4'>
                {investigation.avoid.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {investigation?.state === 'ready' ? (
            <InvestigationSources sources={investigation.sources} />
          ) : null}
          {investigation?.failure ? (
            <div className='flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground'>
              {t('ticketAgent.investigation.failed')}{' '}
              {t(`agentRuns.failure.${investigation.failure.code}`, {
                defaultValue: t('agentRuns.failure.unknown'),
              })}
              <AgentSource
                source={{}}
                target={{ runId: investigation.failure.runId }}
              />
            </div>
          ) : null}
          {summaryState === 'failed' ? (
            <div className='flex items-center gap-2 text-xs text-muted-foreground'>
              {t('ticketAgent.summaryFailed')}
              <Button variant='link' size='xs' onClick={() => void request()}>
                {t('ticketAgent.retry')}
              </Button>
            </div>
          ) : null}
          {/* A triage on its way; what it proposes then waits below, with what else waits on a person. */}
          {insights.triagePending ? (
            <p role='status' className='text-xs text-muted-foreground'>
              {t('ticketAgent.thinking')}
            </p>
          ) : null}
        </PanelSection>
      ) : null}

      {/* At most three, as the next step offers them. */}
      {insights.nextStep && showsNextStep ? (
        <div className='flex flex-col gap-1'>
          <NextSteps
            ticket={ticket}
            step={insights.nextStep}
            onDecided={reload}
          />
          {insights.enabled && insights.nextStep.runId ? (
            <div className='flex justify-end'>
              <FollowUpButton
                onClick={() =>
                  setFollowUp({
                    runId: insights.nextStep!.runId!,
                    label: t('ticketAgent.nextStep.title'),
                  })
                }
              />
            </div>
          ) : null}
        </div>
      ) : null}

      {waitsOnPeople ? (
        <PanelSection title={t('ticketAgent.sections.waiting')}>
          {proposals.length ? (
            <div
              role='group'
              aria-label={t('ticketAgent.triage.title')}
              // Where a next step to decide triage's proposals takes the reader.
              data-triage-waiting=''
              className='flex flex-col gap-1.5 rounded-md bg-muted p-2 text-xs'
            >
              <p className='font-medium'>{t('ticketAgent.triage.title')}</p>
              <TriageProposals
                ticket={ticket}
                waiting={proposals}
                onSaved={onAssisted}
                onNotFound={onAssisted}
              />
              {proposals[0]?.reason ? (
                <p className='break-words whitespace-pre-wrap text-muted-foreground'>
                  {proposals[0].reason}
                </p>
              ) : null}
              <AgentSource
                source={{}}
                target={
                  proposals[0]?.runId ? { runId: proposals[0].runId } : null
                }
              />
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
                        to={{
                          pathname: 'new-approval',
                          search: location.search,
                        }}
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
        </PanelSection>
      ) : null}

      {insights.enabled ? (
        <PanelSection title={t('ticketAgent.sections.actions')}>
          <div className='flex flex-wrap gap-1.5'>
            {ticket.can.handle ? (
              <DraftReplyAction ticketId={ticket.id} />
            ) : null}
            {ticket.can.handle ? (
              <Button
                variant='outline'
                size='xs'
                onClick={() => askComposer(ticket.id, { mode: 'note' })}
              >
                <NotebookPenIcon data-icon='inline-start' />
                {t('ticketAgent.actions.writeNote')}
              </Button>
            ) : null}
            <Button
              variant='outline'
              size='xs'
              nativeButton={false}
              render={<Link to='/knowledge' />}
            >
              <BookOpenTextIcon data-icon='inline-start' />
              {t('ticketAgent.actions.searchKnowledge')}
            </Button>
            {companyTickets && companiesView.can ? (
              <Button
                variant='outline'
                size='xs'
                nativeButton={false}
                render={
                  <Link
                    to={
                      drawers
                        ? { pathname: companyTickets, search: location.search }
                        : companyTickets
                    }
                  />
                }
              >
                <HistoryIcon data-icon='inline-start' />
                {t('ticketAgent.actions.companyTickets')}
              </Button>
            ) : null}
          </div>
        </PanelSection>
      ) : null}

      {insights.enabled ? (
        <PanelSection title={t('ticketAgent.sections.conversation')}>
          <AssistantConversation
            ticketId={ticket.id}
            onChanged={onAssisted}
            followUp={followUp}
            onFollowUpDone={clearFollowUp}
          />
        </PanelSection>
      ) : null}
    </section>
  );
}
