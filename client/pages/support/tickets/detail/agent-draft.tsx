import { useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { SparklesIcon } from 'lucide-react';
import { type ReactElement, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';

import { Markdown } from '#components/markdown';
import { Button } from '#components/ui/button';
import { useListData } from '#hooks/use-list-data';

import type { Named } from '../../types.js';
import { useTicketFormat } from '../format.js';
import { AgentSource, ProcessTime } from './agent-source.js';
import { writtenIn } from './reply-language-data.js';
import { TranslationBlock } from './translation.js';
import type { Translation } from './translation-data.js';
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
    readonly gap: string | null;
    readonly citations: readonly Citation[];
    /** The investigation it was written to agree with, up to date or not: absent when it was given none. */
    readonly basis?: {
      readonly investigationRunId: string;
      readonly at: string | null;
    };
  } | null;
}

const POLL_MS = 1500;

/** `GET tickets/:id/agentInsights`, as far as a draft reads it. */
export interface DraftInsights {
  readonly data: {
    readonly enabled: boolean;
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
 * not in the team's language can be translated for the colleague to read; what is sent stays the draft's words.
 */
export function AgentDraft({
  ticketId,
  onUse,
  onSend,
  teamLanguage,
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
  /** The team's language: a draft in another can be translated into it, or any language, for the colleague to read. */
  readonly teamLanguage?: string;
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
  const insights = useListData<DraftInsights>(`${path}/agentInsights`, {
    placeholderData: insightsData,
  });
  const [asked, setAsked] = useState<string>();
  // What was prepared without anyone asking waits here, the newer first, until a draft is asked for: the customer agent's
  // answer to what the customer wrote, or a follow-up once a task was done. Run ids sort in the order they were made.
  const prepared = insights.data?.data.customerReply;
  const waiting = [
    prepared?.waiting ? prepared.runId : undefined,
    insights.data?.data.followUp?.runId,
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
  // The draft read in another language, for the colleague only, by the run it translates.
  const [translation, setTranslation] = useState<
    (Translation & { readonly runId: string }) | undefined
  >();
  // Whether what a draft rests on has gone out of date, as the assistant panel last read it.
  const investigationShown = useInvestigationFreshness(ticketId);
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

  const enabled = insights.data?.data.enabled;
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

  const translateDraft = async (
    id: string,
    text: string,
    language: string,
  ): Promise<void> => {
    setTranslation({
      runId: id,
      sourceKey: id,
      state: 'pending',
      targetLanguage: language,
      language: null,
      title: null,
      text: translation?.runId === id ? translation.text : null,
    });
    try {
      const { data } = await api.request<{ data: { text: string } }>({
        path: `${path}/replyTranslation`,
        method: 'POST',
        json: { text, language },
      });
      setTranslation({
        runId: id,
        sourceKey: id,
        state: 'ready',
        targetLanguage: language,
        language: null,
        title: null,
        text: data.text,
      });
    } catch {
      setTranslation((shown) =>
        shown ? { ...shown, state: 'failed' } : shown,
      );
    }
  };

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
  if (
    handoff &&
    current.kind === 'reply' &&
    current.id === prepared?.runId &&
    current.status === 'succeeded'
  )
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
            {replyTitle}
          </h3>
          {current.finishedAt ? (
            <ProcessTime
              at={current.finishedAt}
              full={format.fullDateTime(current.finishedAt)}
              runId={current.id}
              what={t('ticketAgent.replyWrittenAt')}
              className='shrink-0 whitespace-nowrap'
            />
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
  if (current.status !== 'succeeded' || !draft)
    return (
      <div className='flex flex-wrap items-center gap-2 text-xs text-muted-foreground'>
        {t('ticketAgent.draftFailed')}
        <AgentSource source={current} target={{ runId: current.id }} />
      </div>
    );
  return (
    <section
      aria-label={t('ticketAgent.draftTitle')}
      className='flex flex-col gap-2 rounded-md bg-tint p-3'
    >
      <div className='flex items-center gap-2'>
        <h3 className='flex min-w-0 flex-1 items-center gap-1.5 text-xs font-medium text-muted-foreground'>
          <SparklesIcon className='size-3.5 shrink-0' aria-hidden />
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
        </h3>
        {/* Every draft's card says when it was written on the title's line, the time opening how; the title says what
            it is, and its process who or what started it. */}
        {current.finishedAt ? (
          <ProcessTime
            at={current.finishedAt}
            full={format.fullDateTime(current.finishedAt)}
            runId={current.id}
            what={t(
              current.kind === 'reply'
                ? 'ticketAgent.replyWrittenAt'
                : 'ticketAgent.draftWrittenAt',
            )}
            className='shrink-0 whitespace-nowrap'
          />
        ) : (
          <AgentSource source={current} target={{ runId: current.id }} />
        )}
      </div>
      {current.stale ? (
        <p className='text-xs text-(--status-warning)'>
          {t('ticketAgent.draftStale')}
        </p>
      ) : null}
      {/* A follow-up rests on the task, not on the knowledge base. */}
      {!draft.answerable && current.kind !== 'followUp' ? (
        <p className='text-xs text-muted-foreground'>
          {t('ticketAgent.draftNoSource')}
          {draft.gap ? ` ${t('ticketAgent.draftGapNoted')}` : ''}
        </p>
      ) : null}
      {draft.text ? (
        <div className='flex flex-col gap-1'>
          <div className='max-h-48 overflow-y-auto text-sm'>
            <Markdown>{draft.text}</Markdown>
          </div>
          {teamLanguage ? (
            <TranslationBlock
              translation={
                translation?.runId === current.id ? translation : undefined
              }
              offer={
                writtenIn(draft.text, teamLanguage) ? undefined : teamLanguage
              }
              onTranslate={(language) =>
                void translateDraft(
                  current.id,
                  draft.text,
                  language ?? teamLanguage,
                )
              }
            />
          ) : null}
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
      <Citations citations={draft.citations} />
      <div className='flex items-center gap-2'>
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
        {draft.text && !current.stale ? (
          <Button
            variant='outline'
            size='sm'
            onClick={() => {
              onUse(draft.text, current.id);
              setDismissed(true);
            }}
          >
            {t('ticketAgent.draftUse')}
          </Button>
        ) : null}
        {/* A quiet action beside Edit: on hover only its words take the primary colour, with no background. */}
        <Button
          variant='ghost'
          size='sm'
          className='hover:bg-transparent hover:text-primary aria-expanded:bg-transparent dark:hover:bg-transparent'
          onClick={() => void reject(current.id)}
        >
          {t('ticketAgent.reject')}
        </Button>
      </div>
    </section>
  );
}
