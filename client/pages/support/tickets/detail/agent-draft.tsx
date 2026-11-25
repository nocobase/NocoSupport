import { useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { SparklesIcon } from 'lucide-react';
import { type ReactElement, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';

import { Markdown } from '#components/markdown';
import { Button } from '#components/ui/button';
import { Spinner } from '#components/ui/spinner';
import { useListData } from '#hooks/use-list-data';

import type { Named } from '../../types.js';
import { useTicketFormat } from '../format.js';
import { AgentSource, ProcessTime } from './agent-source.js';
import {
  basisOutOfDate,
  useInvestigationFreshness,
} from './investigation-freshness.js';

interface Citation {
  readonly docId: string;
  readonly title: string;
  readonly scope: string;
  /** The page an external document was read from. */
  readonly url?: string;
}
/** `GET tickets/:id/agentDrafts/:runId`. */
interface DraftRun {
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

/**
 * Asks an agent to draft the reply, and shows what it wrote with what it rests on. Nothing is sent from here: using a
 * draft puts it in the editor beside what is already written, and the colleague sends it themselves.
 */
export function AgentDraft({
  ticketId,
  onUse,
  askNow = false,
  onAsked,
}: {
  readonly ticketId: string;
  /** The draft's words, and the run they came from, to send with the reply. */
  readonly onUse: (text: string, runId: string) => void;
  /** Something else on the page asked for a draft: it is asked for as soon as it can be, as by its own button. */
  readonly askNow?: boolean;
  /** That ask has been taken up. */
  readonly onAsked?: () => void;
}): ReactElement | null {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const api = useApiClient();
  const toaster = useToaster();
  const path = `tickets/${encodeURIComponent(ticketId)}`;
  const insights = useListData<{
    data: {
      enabled: boolean;
      customerReply: { runId: string; waiting: boolean } | null;
      followUp: { runId: string } | null;
    };
  }>(`${path}/agentInsights`);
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
  const runId = asked ?? waiting;
  const [asking, setAsking] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  // Whether what a draft rests on has gone out of date, as the assistant panel last read it.
  const investigationShown = useInvestigationFreshness(ticketId);
  const run = useListData<{ data: DraftRun }>(
    `${path}/agentDrafts/${encodeURIComponent(runId ?? '')}`,
    { active: Boolean(runId) },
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

  const askButton = (
    <Button
      variant='outline'
      size='xs'
      disabled={asking || working}
      onClick={() => void ask()}
    >
      {asking || working ? (
        <Spinner data-icon='inline-start' />
      ) : (
        <SparklesIcon data-icon='inline-start' />
      )}
      {working ? t('ticketAgent.drafting') : t('ticketAgent.draft')}
    </Button>
  );
  const draft = current?.draft;
  const basisStale = draft?.basis
    ? basisOutOfDate(draft.basis.investigationRunId, investigationShown)
    : false;
  if (!current || working || dismissed)
    return <div className='flex justify-start'>{askButton}</div>;
  if (current.status !== 'succeeded' || !draft)
    return (
      <div className='flex flex-wrap items-center gap-2 text-xs text-muted-foreground'>
        {askButton}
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
            ? // Named as its card in Agent settings is, with the level it was prepared at: this is the capability
              // that answers customers, and on trial its drafts are what earn sending.
              t(
                current.level === 'auto'
                  ? 'ticketAgent.replyTitleHeld'
                  : 'ticketAgent.replyTitleTrial',
              )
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
        {/* The automatic reply starts on its own when a customer writes, so its card says only when it was written, the
            time opening how; any other draft says what started it, with the way to its process. */}
        {current.kind === 'reply' && current.finishedAt ? (
          <ProcessTime
            at={current.finishedAt}
            full={format.fullDateTime(current.finishedAt)}
            runId={current.id}
            what={t('ticketAgent.replyWrittenAt')}
            className='shrink-0 whitespace-nowrap'
          />
        ) : null}
      </div>
      {current.kind === 'reply' ? null : (
        <AgentSource source={current} target={{ runId: current.id }} />
      )}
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
        <div className='max-h-48 overflow-y-auto text-sm'>
          <Markdown>{draft.text}</Markdown>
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
      {draft.citations.length ? (
        <ul className='flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground'>
          <li>{t('ticketAgent.draftSources')}</li>
          {draft.citations.map((citation) => (
            <li key={citation.docId}>
              {citation.url ? (
                <a
                  href={citation.url}
                  target='_blank'
                  rel='noreferrer'
                  className='underline underline-offset-2 hover:text-primary'
                >
                  {citation.title}
                </a>
              ) : citation.scope === 'help' || citation.scope === 'internal' ? (
                // An article of the knowledge base opens there, in its own space, in another tab so the ticket stays.
                <Link
                  to={`/knowledge?space=${citation.scope}&doc=${encodeURIComponent(citation.docId)}`}
                  target='_blank'
                  className='underline underline-offset-2 hover:text-primary'
                >
                  {citation.title}
                </Link>
              ) : (
                citation.title
              )}
              {citation.scope === 'internal'
                ? ` (${t('knowledge.spaces.internal')})`
                : ''}
            </li>
          ))}
        </ul>
      ) : null}
      <div className='flex items-center gap-2'>
        {draft.text && !current.stale ? (
          <Button
            size='sm'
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
          onClick={() => void reject(current.id)}
        >
          {t('ticketAgent.reject')}
        </Button>
        {current.stale ? askButton : null}
      </div>
    </section>
  );
}
