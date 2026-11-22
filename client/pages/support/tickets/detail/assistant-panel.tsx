import { useApiClient, useToaster } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import {
  BookOpenTextIcon,
  CopyIcon,
  CircleCheckIcon,
  CircleMinusIcon,
  CornerDownRightIcon,
  HistoryIcon,
  RefreshCwIcon,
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
import type { TicketDetail } from '../types.js';
import { AgentSource, AgentStateMeta } from './agent-source.js';
import { type Group, GroupCard, type GroupTicket } from './group-card.js';
import { usePublishInvestigationFreshness } from './investigation-freshness.js';
import { NextSteps, type NextStepView } from './next-steps.js';
import type { FollowUpTarget } from './ticket-assistant.js';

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
  /** The other tickets found to report the same problem as this one, with the tasks they are linked to. */
  readonly groups: readonly Group[];
  /** The look for those tickets: whether it is on, on its way, and what the last one found. Absent from an older server. */
  readonly similar?: {
    readonly on: boolean;
    readonly pending: boolean;
    readonly at: string | null;
    readonly found: number | null;
  };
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
 * any of it. The ticket's page and its drawer show the same panel. Triage sets a ticket's tags and priority itself,
 * so nothing of it waits here: the timeline holds its changes. Translating a reply stays beside the reply box.
 */
export function TicketAssistantPanel({
  ticket,
  revision,
  onSettled,
  drawers = false,
  onFollowUp,
  onEnabledChange,
}: {
  readonly ticket: TicketDetail;
  /** Its first read answered, or failed: the page shows its side column whole from then on, nothing pushed down. */
  readonly onSettled?: () => void;
  /** The ticket's reads (Refresh, polling, a write) move it, and the panel reads again. */
  readonly revision: number;
  /** The company's tickets open in a drawer over the ticket, as its name does in the customer card. */
  readonly drawers?: boolean;
  /** Follow up on an output: the page opens the assistant's box at the conversation's foot, about it. */
  readonly onFollowUp: (target: FollowUpTarget) => void;
  /** Whether the agents are on, so the composer offers the assistant beside Reply and Note. */
  readonly onEnabledChange?: (enabled: boolean) => void;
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
  // The conversation is the composer's (`TicketAssistantBox`): Follow up opens it there, about the output chosen.
  const setFollowUp = onFollowUp;
  const enabled = insights?.enabled ?? false;
  useEffect(() => {
    onEnabledChange?.(enabled);
  }, [enabled, onEnabledChange]);

  const settled = data !== undefined || error !== undefined;
  useEffect(() => {
    if (settled) onSettled?.();
  }, [settled, onSettled]);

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
    insights?.triagePending ||
    insights?.similar?.pending;
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setTimeout(reload, POLL_MS);
    return () => window.clearTimeout(timer);
  }, [waiting, reload, data]);

  // The summary and the next step are one answer of one run: one request asks for both, and the server queues one
  // run for whichever is wanting (a finished ticket has only a summary to want).
  const request = useCallback(
    async (again = false): Promise<void> => {
      try {
        await api.request({
          path: `${path}/agentNextStep`,
          method: 'POST',
          ...(again ? { query: { again: 'true' } } : {}),
        });
      } catch {
        // Read again below: what it says is what there is.
      } finally {
        reload();
      }
    },
    [api, path, reload],
  );
  // Asked once for each ticket as it stands, by whoever opens it: nobody pays for what nobody reads. Again whenever the
  // page reads the ticket and finds either wanting.
  const askedRef = useRef<string>(undefined);
  const askKey = `${ticket.id}:${ticket.version}:${revision}`;
  const wanting = summaryState === 'needed' || stepState === 'needed';
  useEffect(() => {
    if (!wanting || askedRef.current === askKey) return;
    askedRef.current = askKey;
    void request();
  }, [wanting, askKey, request]);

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
  // Under the summary it was written with, in one part of the panel. A summary another run wrote (an investigation's,
  // or one kept from when it had a run of its own) says nothing of when or why the next step was worked out, so there
  // the next step stands alone with its own time and source.
  const stepRunId = insights.nextStep?.runId ?? null;
  const stepUnderSummary =
    showsNextStep &&
    Boolean(insights.summary.text) &&
    (!stepRunId || stepRunId === insights.summary.runId);
  // A grouping asks nothing of anyone: it says who else reports the problem, and sits apart from what waits on people.
  const waitsOnPeople = handedOver || Boolean(sentReply) || Boolean(asked);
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
    !waitsOnPeople &&
    !groups.length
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
  // Said of one of the tickets listed: it leaves the grouping for everyone, and counts against what the agent found.
  const excludeFromGroup = async (
    group: Group,
    other: GroupTicket,
  ): Promise<void> => {
    setGrouping(group.suggestionId);
    try {
      await api.request({
        path: `${path}/agentGroups/${encodeURIComponent(group.suggestionId)}/exclude`,
        method: 'POST',
        json: { otherTicketId: other.id },
      });
    } catch {
      toaster.show({ type: 'error', title: t('ticketAgent.groupFailed') });
    } finally {
      setGrouping(undefined);
      reload();
    }
  };
  // Said of this ticket, the odd one of several: it leaves and the others stay together.
  const leaveGroup = async (group: Group): Promise<void> => {
    setGrouping(group.suggestionId);
    try {
      await api.request({
        path: `${path}/agentGroups/${encodeURIComponent(group.suggestionId)}/leave`,
        method: 'POST',
      });
    } catch {
      toaster.show({ type: 'error', title: t('ticketAgent.groupFailed') });
    } finally {
      setGrouping(undefined);
      reload();
    }
  };
  // Asked from the ticket, for one whose problem became clear only after it came in.
  const findSimilar = async (): Promise<void> => {
    try {
      await api.request({ path: `${path}/agentSimilar`, method: 'POST' });
    } catch {
      toaster.show({ type: 'error', title: t('ticketAgent.similarFailed') });
    } finally {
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
          {/* A triage on its way: what it sets shows on the timeline and in the properties. */}
          {insights.triagePending ? (
            <p role='status' className='text-xs text-muted-foreground'>
              {t('ticketAgent.thinking')}
            </p>
          ) : null}
          {/* The other half of the same answer: at most three things to do, under where the ticket stands. */}
          {insights.nextStep && stepUnderSummary ? (
            <NextSteps
              embedded
              ticket={ticket}
              step={insights.nextStep}
              onDecided={reload}
            />
          ) : null}
        </PanelSection>
      ) : null}

      {/* With no summary of the same run above to sit under, the next step stands alone, with its own time and source. */}
      {insights.nextStep && showsNextStep && !stepUnderSummary ? (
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
        </PanelSection>
      ) : null}

      {/* Who else reports the problem: told, apart from what waits on people. */}
      {groups.length ? (
        <PanelSection title={t('ticketAgent.sections.similar')}>
          {groups.map((group) => (
            <GroupCard
              key={group.suggestionId}
              group={group}
              canDecide={ticket.can.handle}
              busy={grouping !== undefined}
              onExclude={(other) => void excludeFromGroup(group, other)}
              onLeave={() => void leaveGroup(group)}
            />
          ))}
        </PanelSection>
      ) : null}

      {insights.enabled ? (
        <PanelSection title={t('ticketAgent.sections.actions')}>
          <div className='flex flex-wrap gap-1.5'>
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
            {insights.similar?.on ? (
              <Button
                variant='outline'
                size='xs'
                disabled={insights.similar.pending}
                onClick={() => void findSimilar()}
              >
                <CopyIcon data-icon='inline-start' />
                {t(
                  insights.similar.pending
                    ? 'ticketAgent.actions.findingSimilar'
                    : 'ticketAgent.actions.findSimilar',
                )}
              </Button>
            ) : null}
          </div>
          {/* Looked and found none: said, or asking would seem to have done nothing. */}
          {insights.similar?.on &&
          !insights.similar.pending &&
          insights.similar.at &&
          !groups.length ? (
            <p role='status' className='text-xs text-muted-foreground'>
              {t('ticketAgent.similarNone')}{' '}
              <RelativeTime
                at={insights.similar.at}
                full={format.fullDateTime(insights.similar.at)}
              />
            </p>
          ) : null}
        </PanelSection>
      ) : null}
    </section>
  );
}
