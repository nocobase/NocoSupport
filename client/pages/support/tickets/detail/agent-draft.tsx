import { useTicketInsights } from './ticket-insights.js';
import { useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { SparklesIcon } from 'lucide-react';
import { type ReactElement, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';

import { Markdown } from '#components/message-markdown';
import { Button } from '#components/ui/button';
import { useListData } from '#hooks/use-list-data';

import type { Named } from '../../types.js';
import { useTicketFormat } from '../format.js';
import { RelativeTime } from '../../relative-time.js';
import { AgentSource, ProcessName } from './agent-source.js';
import { useAgentWordsTranslation } from './use-agent-words-translation.js';
import { type Citation, Citations } from './citations.js';
import {
  basisOutOfDate,
  useInvestigationFreshness,
} from './investigation-freshness.js';

/** `GET tickets/:id/agentDrafts/:runId`. */
export interface DraftRun {
  readonly id: string;
  /** Asked for, prepared when the customer wrote, or a follow-up once a task was done. */
  readonly kind: 'draft' | 'reply' | 'followUp';
  /** The customer agent's level when it prepared a reply: absent from an older server. */
  readonly level?: 'suggest' | 'auto' | null;
  /**
   * Why a reply the customer agent prepared would not, or did not, go out by itself: on trial its words alone, when
   * sending also the figures or a person's reply. Null where it would have gone; absent from an older server.
   */
  readonly held?:
    'trust' | 'personReplied' | 'notGrounded' | 'askedBefore' | null;
  readonly taskTitle: string | null;
  readonly approval: {
    readonly number: number;
    readonly status: 'approved' | 'rejected';
  } | null;
  readonly status: 'queued' | 'running' | 'succeeded' | 'failed' | 'skipped';
  /** When it was written: absent from an older server. */
  readonly finishedAt?: string | null;
  /** What started it, and on whose word: absent from an older server. */
  readonly trigger?: string | null;
  readonly authorizedBy?: Named | null;
  readonly stale: boolean;
  readonly draft: {
    readonly text: string;
    readonly answerable: boolean;
    /** It only answers a greeting or thanks, needing no source: absent from an older server. */
    readonly courtesy?: boolean;
    /** It only asks the customer for what the team needs: absent from an older server. */
    readonly asks?: boolean;
    readonly gap: string | null;
    readonly citations: readonly Citation[];
    /** The investigation it was written to agree with, up to date or not: absent when it was given none. */
    readonly basis?: {
      readonly investigationRunId: string;
      readonly at: string | null;
    };
    /** The solved tickets reporting the same problem whose replies it was shown: absent when it was shown none. */
    readonly solvedBefore?: readonly {
      readonly id: string;
      readonly number: number;
    }[];
  } | null;
}

const POLL_MS = 1500;

/** Reject on a draft's card: its words alone, muted, taking the primary colour on hover. */
const QUIET_ACTION =
  'px-2 text-muted-foreground hover:bg-transparent hover:text-primary aria-expanded:bg-transparent dark:hover:bg-transparent';

/** `GET tickets/:id/agentInsights`, as far as a draft reads it. */
export interface DraftInsights {
  readonly data: {
    readonly enabled: boolean;
    /** Whether a colleague may ask for a draft: absent from an older server, where they always may. */
    readonly draft?: boolean;
    readonly customerReply: {
      readonly runId: string;
      readonly waiting: boolean;
      /** It handed the ticket to a person, until someone answers the customer. */
      readonly handoff?: {
        readonly reason: string;
        readonly note: string;
      } | null;
    } | null;
    readonly followUp?: { readonly runId: string } | null;
  };
}

/** The run a card shows unasked: the automatic reply's waiting draft or its handover, while it is open. */
// oxlint-disable-next-line react/only-export-components -- A helper of this component, kept beside it.
export const preparedRunOf = (
  insights: DraftInsights | undefined,
): string | undefined => {
  const reply = insights?.data.enabled ? insights.data.customerReply : null;
  return reply && (reply.waiting || reply.handoff) ? reply.runId : undefined;
};

/** `GET tickets/:id/agentDrafts/:runId`, read before the box opens. */
export type PreparedDraft = { readonly data: DraftRun };

/**
 * Shows what an agent drafted for the reply, with what it rests on, or the customer agent's handover. A draft is asked
 * for from the reply box's own button (`askNow`), apart from these cards. A draft is edited in the reply box, beside what
 * is already written there, or sent as it is on the colleague's word (`onSend`), through the box's own sending. A draft
 * not in the colleague's own language can be translated for them to read, as its handover's note can; what is sent stays
 * the draft's words.
 */
export function AgentDraft({
  ticketId,
  onUse,
  onSend,
  askNow = false,
  onAsked,
  onWorkingChange,
  insightsData,
  preparedRun,
}: {
  readonly ticketId: string;
  /** What the page read before the box opened, so its card shows as the box opens rather than pushing it down after. */
  readonly insightsData?: DraftInsights;
  readonly preparedRun?: PreparedDraft;
  /** The draft's words, and the run they came from, to send with the reply. */
  readonly onUse: (text: string, runId: string) => void;
  /** Sends the draft's words as they are, recorded as this run's. */
  readonly onSend?: (
    text: string,
    runId: string,
    onSent: () => void,
  ) => Promise<void>;
  /** Something else on the page asked for a draft: it is asked for as soon as it can be, as by its own button. */
  readonly askNow?: boolean;
  /** That ask has been taken up. */
  readonly onAsked?: () => void;
  /** Whether a draft is being asked for or written, for the button that asks. */
  readonly onWorkingChange?: (working: boolean) => void;
}): ReactElement | null {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const api = useApiClient();
  const toaster = useToaster();
  const path = `tickets/${encodeURIComponent(ticketId)}`;
  const insights = useTicketInsights(ticketId).data ?? insightsData;
  const [asked, setAsked] = useState<string>();
  // What was prepared without anyone asking waits here, the newer first, until a draft is asked for: the customer agent's
  // answer to what the customer wrote, or a follow-up once a task was done. Run ids sort in the order they were made.
  const prepared = insights?.data.customerReply;
  const waiting = [
    prepared?.waiting ? prepared.runId : undefined,
    insights?.data.followUp?.runId,
  ]
    .filter((id): id is string => Boolean(id))
    .sort()
    .at(-1);
  // Its handover shows here too, where a colleague answers the customer, as a reply it prepared does, until someone has.
  const handoff = prepared?.handoff ?? null;
  const runId = asked ?? waiting ?? (handoff ? prepared?.runId : undefined);
  const [asking, setAsking] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [sendingDraft, setSendingDraft] = useState(false);
  // Whether what a draft rests on has gone out of date, as the assistant panel last read it.
  const investigationShown = useInvestigationFreshness(ticketId);
  const { current, working } = useDraftRun(path, runId, preparedRun);

  const enabled = insights?.data.enabled;
  // The draft translated, asked for from the translate icon on its title's line, as a message's is, whatever language
  // it is in: one already in the language chosen is said to need none.
  const draftWords = useAgentWordsTranslation(
    current?.draft?.text ?? '',
    undefined,
    { whole: true },
  );
  // A handover's note the same way: the translate icon on its title's line, the translation under the note.
  const handoffWords = useAgentWordsTranslation(handoff?.note ?? '');
  useEffect(() => {
    onWorkingChange?.(asking || working);
  }, [asking, working, onWorkingChange]);
  const ask = useCallback(async (): Promise<void> => {
    setAsking(true);
    setDismissed(false);
    try {
      const { data } = await api.request<{ data: DraftRun }>({
        path: `${path}/agentDrafts`,
        method: 'POST',
      });
      setAsked(data.id);
    } catch {
      toaster.show({ type: 'error', title: t('ticketAgent.draftFailed') });
    } finally {
      setAsking(false);
    }
  }, [api, path, toaster, t]);
  // Asked for from elsewhere on the page, as its own button asks.
  useEffect(() => {
    if (!askNow || !enabled) return;
    // After this render, as a click would: the ask is taken up once it has gone.
    const timer = window.setTimeout(() => {
      onAsked?.();
      void ask();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [askNow, enabled, onAsked, ask]);

  if (!enabled) return null;

  const reject = async (id: string): Promise<void> => {
    setDismissed(true);
    await api
      .request({ path: `${path}/agentDrafts/${id}/reject`, method: 'POST' })
      .catch(() => undefined);
  };

  const draft = current?.draft;
  const basisStale = draft?.basis
    ? basisOutOfDate(draft.basis.investigationRunId, investigationShown)
    : false;
  if (!current || working || dismissed) return null;
  // Named as its card in Agent settings is, with the level it was prepared at: this is the capability that answers
  // customers, and on trial its drafts are what earn sending.
  const replyTitle = t(
    current.level === 'auto'
      ? 'ticketAgent.replyTitleHeld'
      : 'ticketAgent.replyTitleTrial',
  );
  const renderHandoff = () => {
    if (!handoff) return null;
    return (
      <section
        aria-label={replyTitle}
        className='flex flex-col gap-2 rounded-md bg-tint p-3'
      >
        {/* Titled as the reply it prepares is, so the customer agent's card reads the same whatever it did. Why it
            handed over heads its note, the two together and the note quieter. */}
        <div className='flex items-center gap-2'>
          <h3 className='flex min-w-0 flex-1 items-center gap-1.5 text-xs font-medium text-muted-foreground'>
            <SparklesIcon className='size-3.5 shrink-0' aria-hidden />
            <ProcessName runId={current.id}>{replyTitle}</ProcessName>
          </h3>
          {current.finishedAt ? (
            <RelativeTime
              at={current.finishedAt}
              full={format.fullDateTime(current.finishedAt)}
              className='shrink-0 text-xs whitespace-nowrap text-muted-foreground'
            />
          ) : null}
          {handoff.note && handoffWords.control ? (
            // Sized to the title's line, as the draft's is.
            <span className='-my-1 -mr-1 -ml-1 flex shrink-0 text-muted-foreground [&_button]:size-6 [&_svg]:size-3.5!'>
              {handoffWords.control}
            </span>
          ) : null}
        </div>
        <div className='flex flex-col gap-1'>
          <p className='text-sm font-medium text-(--status-warning)'>
            {t('ticketAgent.handoffLine', {
              reason: t(`ticketAgent.handoffReasons.${handoff.reason}`, {
                defaultValue: t('ticketAgent.handoffReasons.noKnowledge'),
              }),
            })}
          </p>
          {handoff.note ? (
            <p className='text-sm whitespace-pre-wrap text-muted-foreground'>
              {handoff.note}
            </p>
          ) : null}
          {handoff.note ? handoffWords.block : null}
        </div>
        {draft?.gap ? (
          <p className='text-xs text-muted-foreground'>
            <Link
              to='/knowledge-gaps'
              target='_blank'
              className='hover:text-primary'
            >
              {t('ticketAgent.draftGapNoted')}
            </Link>
          </p>
        ) : null}
        {/* Nothing to put in the editor: a draft from everything the team knows is the reply box's own button. It
            stays until someone answers the customer. */}
      </section>
    );
  };
  if (
    handoff &&
    current.kind === 'reply' &&
    current.id === prepared?.runId &&
    current.status === 'succeeded'
  )
    return renderHandoff();
  if (current.status !== 'succeeded' || !draft)
    return (
      <div className='flex flex-wrap items-center gap-2 text-xs text-muted-foreground'>
        {t('ticketAgent.draftFailed')}
        <AgentSource source={current} target={{ runId: current.id }} />
      </div>
    );
  const renderDraftActions = () => (
    <div className='flex items-center gap-2 border-t border-dashed border-foreground/15 pt-3'>
      {draft.text && !current.stale && onSend ? (
        <Button
          size='sm'
          disabled={sendingDraft}
          onClick={() => {
            setSendingDraft(true);
            void onSend(draft.text, current.id, () =>
              setDismissed(true),
            ).finally(() => setSendingDraft(false));
          }}
        >
          {t('ticketAgent.draftSend')}
        </Button>
      ) : null}
      {/* Send and Edit are a pair of buttons, Edit outlined on the card's own tint rather than white; Reject stands
            apart at the far end as quiet words. */}
      {draft.text && !current.stale ? (
        <Button
          variant='outline'
          size='sm'
          className='bg-transparent dark:bg-transparent'
          onClick={() => {
            onUse(draft.text, current.id);
            setDismissed(true);
          }}
        >
          {t('ticketAgent.draftUse')}
        </Button>
      ) : null}
      <Button
        variant='ghost'
        size='sm'
        className={`ml-auto ${QUIET_ACTION}`}
        onClick={() => void reject(current.id)}
      >
        {t('ticketAgent.reject')}
      </Button>
    </div>
  );
  return (
    <section
      aria-label={t('ticketAgent.draftTitle')}
      className='flex flex-col gap-2 rounded-md bg-tint p-3'
    >
      <DraftHeading
        current={current}
        replyTitle={replyTitle}
        draftWords={draftWords}
      />
      {/* What the draft says, what it rests on and its translation, whole, in one area that scrolls past a third of the
          screen: the card's title and actions, and the reply box and its buttons under it, stay in view. Its scroll
          stays its own at either end, not moving the conversation behind it. */}
      <DraftContent
        current={current}
        draft={draft}
        basisStale={basisStale}
        draftWords={draftWords}
      />
      {renderDraftActions()}
    </section>
  );
}
function DraftHeading({
  current,
  replyTitle,
  draftWords,
}: {
  current: DraftRun;
  replyTitle: string;
  draftWords: ReturnType<typeof useAgentWordsTranslation>;
}) {
  const { t } = useTranslation();
  const format = useTicketFormat();
  return (
    <div className='flex items-center gap-2'>
      <h3 className='flex min-w-0 flex-1 items-center gap-1.5 text-xs font-medium text-muted-foreground'>
        <SparklesIcon className='size-3.5 shrink-0' aria-hidden />
        {/* The title says what it is and opens how it was written, as an agent's name does on the timeline. */}
        <ProcessName runId={current.id}>
          {current.kind === 'reply'
            ? replyTitle
            : current.kind !== 'followUp'
              ? t('ticketAgent.draftTitle')
              : current.approval
                ? t(`ticketAgent.followUpApproval.${current.approval.status}`, {
                    number: current.approval.number,
                  })
                : t('ticketAgent.followUpTitle', {
                    task: current.taskTitle ?? '',
                  })}
        </ProcessName>
      </h3>
      {/* Every draft's card says when it was written on the title's line; with no time yet, what started it. */}
      {current.finishedAt ? (
        <RelativeTime
          at={current.finishedAt}
          full={format.fullDateTime(current.finishedAt)}
          className='shrink-0 text-xs whitespace-nowrap text-muted-foreground'
        />
      ) : (
        <AgentSource source={current} />
      )}
      {draftWords.control ? (
        // Sized to the title's line, as the title's icons are: the icon as large as the sparkles before the title,
        // close after the time, its button's padding taken back so its edge meets the card's.
        <span className='-my-1 -mr-1 -ml-1 flex shrink-0 text-muted-foreground [&_button]:size-6 [&_svg]:size-3.5!'>
          {draftWords.control}
        </span>
      ) : null}
    </div>
  );
}
function DraftContent({
  current,
  draft,
  basisStale,
  draftWords,
}: {
  current: DraftRun;
  draft: NonNullable<DraftRun['draft']>;
  basisStale: boolean;
  draftWords: ReturnType<typeof useAgentWordsTranslation>;
}) {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const renderDraftWarnings = () => (
    <>
      {current.kind === 'reply' && current.level && current.held ? (
        <p
          data-reply-held={current.held}
          className='text-xs text-muted-foreground'
        >
          {t(
            current.level === 'suggest'
              ? 'ticketAgent.replyWouldHold'
              : 'ticketAgent.replyHeld',
            { reason: t(`ticketAgent.heldReasons.${current.held}`) },
          )}
          {draft.gap ? ` ${t('ticketAgent.draftGapNoted')}` : ''}
        </p>
      ) : null}
      {/* A follow-up rests on the task, not on the knowledge base. */}
      {!draft.answerable &&
      !draft.courtesy &&
      !draft.asks &&
      current.kind !== 'followUp' &&
      !(current.kind === 'reply' && current.held) ? (
        <p className='text-xs text-muted-foreground'>
          {t('ticketAgent.draftNoSource')}
          {draft.gap ? ` ${t('ticketAgent.draftGapNoted')}` : ''}
        </p>
      ) : null}
    </>
  );
  return (
    <div className='-mr-3 flex max-h-[35dvh] min-h-0 flex-col gap-2 overflow-y-auto overscroll-contain pr-3'>
      {current.stale ? (
        <p className='text-xs text-(--status-warning)'>
          {t('ticketAgent.draftStale')}
        </p>
      ) : null}
      {/* Why a reply of the customer agent waits for a person: while it sends, the figures or a person's reply held
            it; on trial, only a draft from before replies its words keep were handed over says it would wait too. A
            trial's other drafts are each one sending would send, so they say nothing. */}
      {renderDraftWarnings()}
      {draft.text ? (
        <div className='flex flex-col gap-1'>
          <div className='text-sm'>
            <Markdown>{draft.text}</Markdown>
          </div>
        </div>
      ) : null}
      {draft.basis ? (
        <p className='flex flex-wrap items-center gap-x-1 text-xs text-muted-foreground'>
          <span>{t('ticketAgent.draftBasis')}</span>
          <AgentSource
            source={{}}
            target={{ runId: draft.basis.investigationRunId }}
          />
          {basisStale ? (
            <span className='basis-full text-(--status-warning)'>
              {t('ticketAgent.draftBasisStale')}
            </span>
          ) : null}
        </p>
      ) : null}
      {draft.solvedBefore?.length ? (
        // Drawn on, not cited: how the same problem was answered for others, each a click away.
        <p className='flex flex-wrap items-center gap-x-1 text-xs text-muted-foreground'>
          <span>{t('ticketAgent.draftSolvedBefore')}</span>
          {draft.solvedBefore.map((one) => (
            <Link
              key={one.id}
              to={`/tickets/everything/${encodeURIComponent(one.id)}`}
              className='tabular-nums hover:text-primary'
            >
              {format.number(one.number)}
            </Link>
          ))}
        </p>
      ) : null}
      <Citations citations={draft.citations} />
      {/* After what the draft rests on and cites, which are the draft's own: the translation is of its words alone. */}
      {draftWords.block}
    </div>
  );
}
function useDraftRun(
  path: string,
  runId: string | undefined,
  preparedRun?: PreparedDraft,
) {
  const run = useListData<{ data: DraftRun }>(
    `${path}/agentDrafts/${encodeURIComponent(runId ?? '')}`,
    {
      active: Boolean(runId),
      placeholderData:
        preparedRun && preparedRun.data.id === runId ? preparedRun : undefined,
    },
  );
  const current = runId ? run.data?.data : undefined;
  const working =
    Boolean(runId) &&
    (!current || current.status === 'queued' || current.status === 'running');
  const { reload } = run;
  useEffect(() => {
    if (!working) return;
    const timer = window.setTimeout(reload, POLL_MS);
    return () => window.clearTimeout(timer);
  }, [working, reload, run.data]);
  return { current, working };
}
