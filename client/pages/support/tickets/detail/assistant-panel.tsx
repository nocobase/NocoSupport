import { useTicketInsights } from './ticket-insights.js';
import { useApiClient, useToaster } from '@nocobase/app-client';
import { useDemoMode } from '@nocobase/app-plugin-demo-mode/client';
import { useTranslation } from '@nocobase/i18n/client';
import { RefreshCwIcon, SparklesIcon } from 'lucide-react';
import {
  type ReactElement,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

import { createPortal } from 'react-dom';

import { cn } from 'cn';

import { Button } from '#components/ui/button';
import { Skeleton } from '#components/ui/skeleton';
import { Separator } from '#components/ui/separator';
import { Spinner } from '#components/ui/spinner';
import { Tooltip, TooltipContent, TooltipTrigger } from '#components/tooltip';
import { SentenceGap } from '#components/sentence-gap';

import { RelativeTime } from '../../relative-time.js';
import { useTicketFormat } from '../format.js';

import type { Named } from '../../types.js';
import { reasonOf } from '../../errors.js';
import type { TicketDetail } from '../types.js';
import { AgentSource, ProcessName } from './agent-source.js';
import { SideCard } from '../../tasks/side-card.js';
import {
  type Group,
  GroupCard,
  GroupFound,
  type GroupTicket,
  type MaybeSame,
  MaybeSameList,
} from './group-card.js';
import { useAgentWordsTranslation } from './use-agent-words-translation.js';
import { usePublishInvestigationFreshness } from './investigation-freshness.js';
import type { NextStepView } from './next-steps.js';

/** A source an investigation accounts for, checked or not, and why not. */
/** One source an investigation read, or left and why (`agentInsights.investigation.sources`). */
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
  readonly sources: readonly SourceCheck[];
  readonly stale: boolean;
  readonly failure: { readonly runId: string; readonly code: string } | null;
  /** While it is queued and not yet taken up, what it waits for. Absent from an older server. */
  readonly waiting?: 'afterOthers' | 'queued' | null;
  /** Whether one can be asked for now. Absent from an older server. */
  readonly on?: boolean;
  /** The internal note it wrote on the timeline. Absent from an older server. */
  readonly noteEntryId?: string | null;
}

/** `GET tickets/:id/agentInsights`. */
export interface Insights {
  readonly enabled: boolean;
  /** Whether the ticket assistant may be asked: the agents are on and it is. Absent from an older server, where it is. */
  readonly assistant?: boolean;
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
  /** Tickets the last look was not sure of. Absent from an older server. */
  readonly maybeSame?: MaybeSame | null;
  /** The look for those tickets: whether it is on, on its way, and what the last one found. Absent from an older server. */
  readonly similar?: {
    readonly on: boolean;
    readonly pending: boolean;
    /** Pending and not yet taken up. Absent from an older server. */
    readonly waiting?: boolean;
    readonly at: string | null;
    /** That look. Absent from an older server. */
    readonly runId?: string | null;
    readonly found: number | null;
  };
}
/** Long enough not to press on the server, short enough that what someone is waiting for appears as it is written. */
const POLL_MS = 3000;

/**
 * When the tickets reporting the same problem were last looked for, and by which run: the look that found the group,
 * or a later one of this ticket, which may have added to it or found nothing; with no group, this ticket's own.
 */
function lastLook(
  group: Group | undefined,
  similar: Insights['similar'],
): { readonly at?: string | null; readonly runId?: string | null } {
  return similar?.at && (!group?.at || similar.at > group.at)
    ? { at: similar.at, runId: similar.runId ?? group?.runId }
    : { at: group?.at, runId: group?.runId };
}

/**
 * The support assistant, at the top of the ticket's side column: everything the agents say about the ticket in one
 * place, from where it stands to what waits on a person, the common actions, and a conversation that can follow up on
 * any of it. The ticket's page and its drawer show the same panel. Triage sets a ticket's tags and priority itself,
 * so nothing of it waits here: the timeline holds its changes. Translating a reply stays beside the reply box.
 */

/**
 * What a pending investigation says: a new ticket's waits for its triage and its look for the same problem before it
 * starts, which it says rather than seeming to be under way already.
 */
function investigationPendingKey(investigation: InvestigationView) {
  return investigation.waiting === 'afterOthers'
    ? 'ticketAgent.investigation.waitingAfterOthers'
    : investigation.waiting === 'queued'
      ? 'ticketAgent.investigation.waiting'
      : 'ticketAgent.investigation.pending';
}

/** The words the summary's last sentence, the next step, begins with, in English or Chinese. */
const NEXT_STEP = /(?:Next:|下一步[：:])/gu;

/**
 * The summary as one paragraph, the words that begin its next step in the theme colour, so the step is found at a
 * glance; a summary written without them shows as it is.
 */
function SummaryText({ text }: { readonly text: string }): ReactElement {
  // The last of them: the step is the summary's last sentence.
  const match = [...text.matchAll(NEXT_STEP)].at(-1);
  if (match?.index === undefined) return <p>{text}</p>;
  return (
    <p>
      {text.slice(0, match.index)}
      <span className='font-medium text-primary'>{match[0]}</span>
      {text.slice(match.index + match[0].length)}
    </p>
  );
}

export function TicketAssistantPanel({
  ticket,
  revision,
  onSettled,
  onAssistantChange,
  summaryTarget,
}: {
  readonly ticket: TicketDetail;
  /**
   * Where the summary goes: the foot of the timeline, after the newest entry and over the reply box, where the next
   * step it ends with is acted on (moved there from the head of the side column on 2026-11-30). Without one, it stays
   * here, as the first card of the column.
   */
  readonly summaryTarget?: HTMLElement | null;
  /** Its first read answered, or failed: the page shows its side column whole from then on, nothing pushed down. */
  readonly onSettled?: () => void;
  /** The ticket's reads (Refresh, polling, a write) move it, and the panel reads again. */
  readonly revision: number;
  /** Whether the assistant may be asked, so the composer offers it beside Reply and Note. */
  readonly onAssistantChange?: (on: boolean) => void;
}): ReactElement | null {
  const { t } = useTranslation();

  const api = useApiClient();
  const toaster = useToaster();
  const path = `tickets/${encodeURIComponent(ticket.id)}`;
  const { data, error, reload } = useTicketInsights(ticket.id);
  const insights = data?.data;

  // The summary, for a colleague to read in another language: asked for from its heading, as a message's is beside
  // its More button, the translation under it.
  const summaryWords = useAgentWordsTranslation(insights?.summary.text ?? '');
  const enabled = insights?.enabled ?? false;
  const assistantOn = enabled && insights?.assistant !== false;
  useEffect(() => {
    onAssistantChange?.(assistantOn);
  }, [assistantOn, onAssistantChange]);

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
  // Looked into again on the asker's word, as a new ticket is as it comes in: a run that writes its note on the
  // timeline. Asked from that note, or from the ticket's More menu where there is none yet.
  const investigate = useCallback(async (): Promise<void> => {
    try {
      await api.request({
        path: `${path}/agentInvestigation`,
        method: 'POST',
      });
    } catch {
      toaster.show({
        type: 'error',
        title: t('ticketAgent.investigateFailed'),
      });
    } finally {
      reload();
    }
  }, [api, path, toaster, t, reload]);
  usePublishInvestigationFreshness(
    ticket.id,
    investigation
      ? {
          runId: investigation.runId,
          stale: investigation.stale,
          noteEntryId: investigation.noteEntryId ?? null,
          on: Boolean(investigation.on) && !ticket.mergedIntoId,
          pending: investigation.state === 'pending',
        }
      : null,
    () => void investigate(),
  );
  const waiting =
    summaryState === 'pending' ||
    stepState === 'pending' ||
    investigation?.state === 'pending' ||
    insights?.triagePending ||
    insights?.similar?.pending ||
    // A group's description is on its way: read again until it is written.
    insights?.groups?.some((group) => group.describing);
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
  // Merged into another, it is worked on there: what the agents said of it stays to read, and nothing more is asked of
  // them here (the server starts no run on it either).
  const merged = Boolean(ticket.mergedIntoId);
  // Nor by itself on a public demo (Demo Mode), which refuses the run and tells the visitor a change was refused when
  // they only opened the page: a wide queue opens its first ticket at once. Asking by hand still says so.
  const demo = useDemoMode();
  const wanting =
    !merged && !demo && (summaryState === 'needed' || stepState === 'needed');
  useEffect(() => {
    if (!wanting || askedRef.current === askKey) return;
    askedRef.current = askKey;
    void request();
  }, [wanting, askKey, request]);

  if (!insights) return null;

  const investigating = investigation?.state === 'pending';
  const hasSummary =
    Boolean(insights.summary.text) ||
    summaryState === 'pending' ||
    summaryState === 'failed';
  // Nothing waits on people here: a handover shows above the reply box (`AgentDraft`), where it is acted on, and a reply
  // the automatic reply sent by itself is marked wrong from its More menu on the timeline (decided 2026-11-30).
  // The summary, with the next step it ends with, and what is on its way to the ticket (a triage). Switched off (the
  // ticket summary's switch, or the agents'), nothing of it shows, not even one written before (decided 2026-11-30).
  // Merged before one was written, none is coming: no empty card stands in its place.
  const showsSummary =
    summaryState !== 'off' &&
    (hasSummary ||
      Boolean(insights.triagePending) ||
      (insights.enabled && !merged));

  // A look into the ticket on its way, or the last that did not finish, said at the timeline's foot over the summary,
  // where its note will come: what it found is that note, which offers looking again. Not while it is switched off.
  const renderInvestigation = () =>
    investigation?.on !== false && (investigating || investigation?.failure) ? (
      <div
        data-investigation-status=''
        className='flex flex-wrap items-center gap-x-2 gap-y-1 px-1 text-xs text-muted-foreground'
      >
        {investigating && investigation ? (
          <span
            role='status'
            aria-label={t(investigationPendingKey(investigation))}
            className='flex items-center gap-1.5'
          >
            <Spinner className='size-3' />
            {t(investigationPendingKey(investigation))}
          </span>
        ) : investigation?.failure ? (
          <>
            {t('ticketAgent.investigation.failed')}
            <SentenceGap />
            {t(`agentRuns.failure.${investigation.failure.code}`, {
              defaultValue: t('agentRuns.failure.unknown'),
            })}
            <AgentSource
              source={{}}
              target={{ runId: investigation.failure.runId }}
            />
          </>
        ) : null}
      </div>
    ) : null;
  const investigationLine = renderInvestigation();
  const summaryCard = showsSummary ? (
    <SummaryCard
      hasSummary={hasSummary}
      merged={merged}
      insights={insights}
      summaryTarget={summaryTarget}
      summaryWords={summaryWords}
      request={request}
    />
  ) : null;

  return (
    <>
      {summaryTarget ? (
        (investigationLine || summaryCard) &&
        createPortal(
          <div className='flex flex-col gap-3'>
            {investigationLine}
            {summaryCard}
          </div>,
          summaryTarget,
        )
      ) : (
        <>
          {investigationLine}
          {summaryCard}
        </>
      )}
      {/* Who else reports the problem is a fact about the ticket, as its tasks are, not something the assistant asks:
        a card of the column in its own right, after the assistant's, read from what the assistant read. It stands
        while the look is on even with nothing found, as the ticket's tasks do with none linked: that is where to
        ask for a look, and where it says that one found nothing. */}
      {!merged ? (
        <SimilarTickets ticket={ticket} insights={insights} reload={reload} />
      ) : null}
    </>
  );
}
function SummaryCard({
  hasSummary,
  merged,
  insights,
  summaryTarget,
  summaryWords,
  request,
}: {
  hasSummary: boolean;
  insights: Insights;
  merged: boolean;
  summaryTarget?: HTMLElement | null;
  summaryWords: ReturnType<typeof useAgentWordsTranslation>;
  request: (again?: boolean) => Promise<void>;
}) {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const summaryState = insights.summary.state;
  // Wanted, it is asked for the moment the page reads it, but not on a public demo, where nothing is on its way.
  const demo = useDemoMode();
  const updating =
    summaryState === 'pending' || (summaryState === 'needed' && !demo);

  const renderRefresh = () => (
    <>
      {/* Written again on the asker's word, when it reads wrong or is out of date; while it is being written,
                    the same button turns, as the same-problem card's does, in place of words saying so. */}
      {insights.summary.text &&
      !merged &&
      (summaryState === 'ready' ||
        summaryState === 'failed' ||
        summaryState === 'needed' ||
        updating ||
        insights.summary.stale) ? (
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant='ghost'
                size='icon-xs'
                // On its way it answers no press and still the pointer, as the same-problem card's does.
                className={cn(
                  'text-muted-foreground',
                  updating &&
                    'cursor-default hover:bg-transparent hover:text-muted-foreground dark:hover:bg-transparent active:not-aria-[haspopup]:translate-y-0',
                )}
                aria-label={t(
                  updating
                    ? 'ticketAgent.summaryUpdating'
                    : 'ticketAgent.summaryAgain',
                )}
                aria-disabled={updating || undefined}
                onClick={() => {
                  if (!updating) void request(true);
                }}
              />
            }
          >
            {updating ? <Spinner /> : <RefreshCwIcon />}
          </TooltipTrigger>
          <TooltipContent side='left'>
            {t(
              updating
                ? 'ticketAgent.summaryUpdating'
                : 'ticketAgent.summaryAgain',
            )}
          </TooltipContent>
        </Tooltip>
      ) : null}
    </>
  );
  const renderSummary = () => {
    if (!hasSummary && !insights.triagePending && summaryState !== 'none')
      return null;
    return (
      <div className='flex flex-col gap-2'>
        {insights.summary.text ? (
          <div className='flex flex-col gap-1'>
            {/* Out of date, it is being written again, which the heading's turning button shows: nothing is said
                        under it. */}
            <SummaryText text={insights.summary.text} />
            {summaryWords.block}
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
      </div>
    );
  };
  return (
    // ui-component-exception: The compact summary at the timeline's foot reads at 13px, a step below the messages above it and the size of a PropertyCard's values (client/styles.css); the type scale has 12px and 14px only.
    <section
      aria-label={t('ticketAgent.summary')}
      data-ticket-summary=''
      // At the timeline's foot a card of its own, set apart from the messages above it; in the side column, unframed as
      // the column's other cards are.
      // At the timeline's foot, tinted with the theme colour and marked with a sparkle, so it reads as the agents'
      // and not as one more message.
      className={cn(
        'flex flex-col gap-2 text-sm',
        // Compact at the timeline's foot: a few lines over the reply box, smaller than the messages above it.
        summaryTarget &&
          'gap-1 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-[0.8125rem]',
      )}
    >
      <div className='flex min-h-5 flex-wrap items-center justify-between gap-x-2 gap-y-1'>
        {/* ui-component-exception: 13px, the size client/styles.css gives a PropertyCard's title ([data-slot='property-card']), so the side column's titles are one size; the type scale has 12px and 14px only. */}
        <h2 className='flex items-center gap-1.5 text-[0.8125rem] font-semibold text-muted-foreground'>
          <SparklesIcon className='size-3.5 text-primary' aria-hidden />
          {/* The heading names what the agent wrote, and opens how it wrote it, as an agent's name does on the
                    timeline. */}
          <ProcessName
            runId={insights.summary.text ? insights.summary.runId : null}
          >
            {t('ticketAgent.summary')}
          </ProcessName>
        </h2>
        {/* The icon buttons touch, so their glyphs sit as far apart as the time does from the first; one size for all
            of them, translating's and writing it again's, as the draft's heading has. */}
        <div className='-mr-2 flex items-center [&_button]:size-6 [&_button_svg]:size-3.5!'>
          {insights.summary.text && insights.summary.at ? (
            <span className='mr-1.5 inline-flex shrink-0 items-baseline gap-x-1 text-xs text-muted-foreground'>
              <RelativeTime
                at={insights.summary.at}
                full={format.fullDateTime(insights.summary.at)}
              />
            </span>
          ) : null}
          {insights.summary.text ? summaryWords.control : null}
          {renderRefresh()}
        </div>
      </div>
      {renderSummary()}
    </section>
  );
}
function SimilarTickets({
  ticket,
  insights,
  reload,
}: {
  ticket: TicketDetail;
  insights: Insights;
  reload: () => void;
}) {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const path = `tickets/${encodeURIComponent(ticket.id)}`;
  const [grouping, setGrouping] = useState<string>();
  const groups = insights.groups ?? [];
  const maybeSame = insights.maybeSame?.tickets.length
    ? insights.maybeSame
    : null;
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
  // Said of a ticket the look was not sure of: the same problem, which puts the two together for everyone, or not,
  // which is remembered. Either way the lead is answered and leaves the list.
  const answerMaybeSame = async (
    suggestionId: string,
    answer: 'confirm' | 'dismiss',
  ): Promise<void> => {
    setGrouping(suggestionId);
    try {
      await api.request({
        path: `${path}/agentMaybeSame/${encodeURIComponent(suggestionId)}/${answer}`,
        method: 'POST',
      });
    } catch (error) {
      toaster.show({
        type: 'error',
        title: t(
          answer === 'confirm' && reasonOf(error) === 'GROUP_REFUSED'
            ? 'ticketAgent.maybeSameRefused'
            : 'ticketAgent.groupFailed',
        ),
      });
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
  // A look on its way says whether it has started: a new ticket's waits for its triage, whose tags it reads, rather
  // than seeming under way already.
  const similarPendingKey = !insights.similar?.waiting
    ? 'ticketAgent.actions.findingSimilar'
    : insights.triagePending
      ? 'ticketAgent.similarWaitingTriage'
      : 'ticketAgent.similarQueued';

  const renderSimilarActions = () => {
    // Asking for a look reads as what it would be: the first, another, or one already on its way.
    const similarAction = insights.similar?.pending
      ? similarPendingKey
      : groups.length || insights.similar?.at
        ? 'ticketAgent.similarAgain'
        : 'ticketAgent.actions.findSimilar';
    return (
      <>
        {groups.length <= 1 ? (
          <GroupFound
            {...lastLook(groups[0], insights.similar)}
            // Alone, its words end where the rows do: the card pulls its actions out by a button's padding.
            className={cn('self-center', !insights.similar?.on && 'mr-2')}
          />
        ) : null}
        {/* Looked for again on the asker's word, as a summary is written again: tickets have come in since. */}
        {insights.similar?.on ? (
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant='ghost'
                  size='icon-xs'
                  // On its way it answers no press and still the pointer (`aria-disabled`, not `disabled`,
                  // which takes no pointer at all): the turning mark alone does not say what is going on.
                  className={cn(
                    'text-muted-foreground',
                    insights.similar.pending &&
                      'cursor-default hover:bg-transparent hover:text-muted-foreground dark:hover:bg-transparent active:not-aria-[haspopup]:translate-y-0',
                  )}
                  aria-label={t(similarAction)}
                  aria-disabled={insights.similar.pending || undefined}
                  onClick={() => {
                    if (!insights.similar?.pending) void findSimilar();
                  }}
                />
              }
            >
              {insights.similar.pending ? <Spinner /> : <RefreshCwIcon />}
            </TooltipTrigger>
            <TooltipContent side='left'>{t(similarAction)}</TooltipContent>
          </Tooltip>
        ) : null}
      </>
    );
  };
  if (!groups.length && !maybeSame && !insights.similar?.on) return null;
  const renderEmpty = () => {
    if (groups.length || maybeSame) return null;
    return (
      <p role='status' className='text-sm text-muted-foreground'>
        {t(
          insights.similar?.pending
            ? similarPendingKey
            : insights.similar?.at
              ? 'ticketAgent.similarEmpty'
              : 'ticketAgent.similarNever',
        )}
      </p>
    );
  };
  return (
    <SideCard
      title={t('ticketAgent.sections.similar')}
      heading={
        // With one look to tell of, the heading opens its process; several groups each open their own.
        groups.length <= 1 ? (
          <ProcessName runId={lastLook(groups[0], insights.similar).runId}>
            {t('ticketAgent.sections.similar')}
          </ProcessName>
        ) : undefined
      }
      framed={false}
      actions={renderSimilarActions()}
    >
      {renderEmpty()}
      {groups.map((group) => (
        <GroupCard
          key={group.suggestionId}
          group={group}
          canDecide={ticket.can.handle}
          // A look on its way may add to the group or make two into one: nothing is taken out of a list that is
          // about to change under the pointer.
          busy={grouping !== undefined || Boolean(insights.similar?.pending)}
          onExclude={(other) => void excludeFromGroup(group, other)}
          onLeave={() => void leaveGroup(group)}
          showSource={groups.length > 1}
        />
      ))}
      {maybeSame ? (
        <>
          {/* Under a group, a line sets the leads apart: what is found above, what still asks to be judged
                  below. */}
          {groups.length ? <Separator /> : null}
          <MaybeSameList
            maybe={maybeSame}
            canDecide={ticket.can.handle}
            busy={grouping !== undefined || Boolean(insights.similar?.pending)}
            onConfirm={(one) =>
              void answerMaybeSame(one.suggestionId, 'confirm')
            }
            onDismiss={(one) =>
              void answerMaybeSame(one.suggestionId, 'dismiss')
            }
          />
        </>
      ) : null}
    </SideCard>
  );
}
