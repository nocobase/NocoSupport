import { useLocale, useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';
import { Link, useLocation } from 'react-router';

import { StatusBadge } from '#components/status-badge';
import { cn } from 'cn';

import { relativeTime } from '../../list-row-styles.js';

import {
  agentProcessPath,
  agentSourceText,
  type AgentProcessTarget,
  type AgentSourceValue,
} from './agent-source-data.js';

/**
 * Says what started an agent's output — on its own when a ticket came in or a task was done, or on someone's word —
 * and opens how it got there in a drawer over the ticket, one click away wherever the output is shown.
 */
export function AgentSource({
  source,
  target,
  className,
}: {
  readonly source: AgentSourceValue;
  /** Without one, only the words: there is no process to open. */
  readonly target?: AgentProcessTarget | null;
  readonly className?: string;
}): ReactElement | null {
  const { t } = useTranslation();
  const location = useLocation();
  const text = agentSourceText(source, t);
  if (!text && !target) return null;
  return (
    <span
      data-agent-source=''
      className={cn(
        'inline-flex flex-wrap items-center gap-x-1 text-xs text-muted-foreground',
        className,
      )}
    >
      {text ? <span>{text}</span> : null}
      {text && target ? <span aria-hidden='true'>·</span> : null}
      {target ? (
        <Link
          className='transition-colors hover:text-primary focus-visible:text-primary'
          to={{ pathname: agentProcessPath(target), search: location.search }}
          aria-label={
            text ? `${t('agentSource.view')}: ${text}` : t('agentSource.view')
          }
        >
          {t('agentSource.view')}
        </Link>
      ) : null}
    </span>
  );
}

/**
 * When an agent did something, as the way into how it did: the time alone, as one link that opens its process in the
 * drawer, and says in its name what it opens. Used where nothing is to be said of what started the agent, so the words
 * for the process would stand beside the time with nothing between them to tell.
 */
export function ProcessTime({
  at,
  full,
  runId,
  target,
  what,
  className,
}: {
  readonly at: string;
  /** The actual time, as the caller's format writes it. */
  readonly full: string;
  /** The run whose process it opens; or `target`, such as an assistant's answer. */
  readonly runId?: string;
  readonly target?: AgentProcessTarget;
  /** What the time is the time of, for the link's name, where the words around it do not say. */
  readonly what?: string;
  readonly className?: string;
}): ReactElement {
  const { t } = useTranslation();
  const location = useLocation();
  const { locale } = useLocale();
  return (
    <Link
      data-agent-source=''
      // The dotted line the timeline draws under words that open more (`sent-text-hover.tsx`), so the time reads as one
      // to press.
      className={cn(
        'text-xs text-muted-foreground underline decoration-dotted decoration-from-font underline-offset-4 transition-colors hover:text-primary focus-visible:text-primary',
        className,
      )}
      to={{
        pathname: agentProcessPath(target ?? { runId: runId ?? '' }),
        search: location.search,
      }}
      aria-label={`${t('agentSource.view')}: ${what ? `${what} ` : ''}${full}`}
    >
      {/* The time in words, with no tooltip over it: the drawer it opens says the time in full. */}
      <time dateTime={at}>{relativeTime(at, locale)}</time>
    </Link>
  );
}

/**
 * The name of what an agent did — the agent on a timeline entry, or the card its output heads — as the way into how
 * it did it: the words with the dotted line the timeline draws under words that open more, opening its process in the
 * drawer. Without a run, the words alone. The time beside it stays a time.
 */
export function ProcessName({
  runId,
  target,
  className,
  children,
}: {
  readonly runId?: string | null;
  readonly target?: AgentProcessTarget | null;
  readonly className?: string;
  /** The name, in plain words: also the link's name. */
  readonly children: string;
}): ReactElement {
  const { t } = useTranslation();
  const location = useLocation();
  const to = target ?? (runId ? { runId } : null);
  if (!to) return <span className={className}>{children}</span>;
  return (
    <Link
      data-agent-source=''
      className={cn(
        'underline decoration-dotted decoration-from-font underline-offset-4 transition-colors hover:text-primary focus-visible:text-primary',
        className,
      )}
      to={{ pathname: agentProcessPath(to), search: location.search }}
      aria-label={`${t('agentSource.view')}: ${children}`}
    >
      {children}
    </Link>
  );
}

/**
 * On a reply the customer agent prepared, between the name and the time: "Automatic reply" when it sent it itself, or
 * what the colleague did with its draft, "used auto reply" or "edited auto reply". The words "auto reply"
 * open its run's process in the drawer; without a run they are words alone.
 */
export function AutoReplyMark({
  runId,
  used,
}: {
  readonly runId: string | null | undefined;
  /** How a colleague sent its draft: as written or edited; absent when the agent sent it itself. */
  readonly used?: 'asDrafted' | 'edited';
}): ReactElement {
  const { t } = useTranslation();
  const location = useLocation();
  // Within the sentence of what the colleague did, as the sentence says it ("used auto reply").
  const name = t(
    used
      ? 'tickets.activity.autoReplyInSentence'
      : 'tickets.activity.autoReply',
  );
  const link = runId ? (
    <Link
      data-agent-source=''
      // The dotted line the timeline draws under words that open more, as the time of an agent's note has.
      className='underline decoration-dotted decoration-from-font underline-offset-4 transition-colors hover:text-primary focus-visible:text-primary'
      to={{ pathname: agentProcessPath({ runId }), search: location.search }}
      aria-label={`${t('agentSource.view')}: ${name}`}
    >
      {name}
    </Link>
  ) : (
    <span>{name}</span>
  );
  if (!used)
    return <span className='text-xs text-muted-foreground'>{link}</span>;
  // The sentence with a marker where the words that open the process go, so each language puts them where it says them.
  const [before, after] = t(
    used === 'edited'
      ? 'tickets.activity.autoReplyEdited'
      : 'tickets.activity.autoReplyUsed',
    { reply: '\u0000' },
  ).split('\u0000');
  return (
    <span className='text-xs text-muted-foreground'>
      {before}
      {link}
      {after}
    </span>
  );
}

/**
 * Under an agent's output in the Agent card: whether newer timeline entries came after what it read, and what started
 * it with its process a click away.
 */
export function AgentStateMeta({
  stale,
  source,
  runId,
}: {
  readonly stale?: boolean;
  readonly source: AgentSourceValue;
  readonly runId?: string | null;
}): ReactElement | null {
  const { t } = useTranslation();
  if (!stale && !runId && !agentSourceText(source, t)) return null;
  return (
    <div className='flex flex-wrap items-center gap-x-2 gap-y-1'>
      {stale ? (
        <StatusBadge
          tone='warning'
          size='sm'
          title={t('ticketAgent.staleHint')}
        >
          {t('ticketAgent.stale')}
        </StatusBadge>
      ) : null}
      <AgentSource source={source} target={runId ? { runId } : null} />
    </div>
  );
}
