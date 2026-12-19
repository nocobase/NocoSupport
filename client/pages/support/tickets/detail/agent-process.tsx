import { useTranslation } from '@nocobase/i18n/client';
import { ChevronRightIcon, CircleMinusIcon, RefreshCwIcon } from 'lucide-react';
import { useState, type ReactElement, type ReactNode } from 'react';
import { useParams } from 'react-router';

import { Markdown } from '#components/message-markdown';
import { RouteDrawer } from '#components/route-drawer';
import { StatusBadge } from '#components/status-badge';
import { Button } from '#components/ui/button';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '#components/ui/collapsible';
import { Skeleton } from '#components/ui/skeleton';
import { useListData } from '#hooks/use-list-data';
import { cn } from 'cn';

import { LoadError } from '../../load-error.js';
import type { Named } from '../../types.js';
import { useTicketFormat } from '../format.js';
import { agentSourceText } from './agent-source-data.js';
import { TriageSet, type TriageSetValues } from './agent-triage.js';
import { ASSISTANT_TOOLS } from './assistant-tools.js';
import { Citations, citationsOf } from './citations.js';
import { Hint } from '#components/hint';

/** One reference a step read, as far as the viewer may see it now. */
export interface ProcessRef {
  /** `doc`, `ticket`, `entry` or `task`. */
  readonly type: string;
  readonly id: string;
  /** A ticket's or a task's number, as people name it. */
  readonly number?: number;
  readonly title?: string;
  readonly excerpt?: string;
  readonly excerptTruncated?: boolean;
  readonly content?: string;
  readonly readCharacters?: number;
  readonly contentTruncated?: boolean;
}
export interface ProcessStep {
  readonly seq: number;
  readonly tool: string;
  readonly status: string;
  readonly failureCode?: string;
  readonly resultCount?: number;
  readonly input?: { readonly q?: string };
  readonly refs: readonly ProcessRef[];
  /** References the viewer may not see, counted only. */
  readonly hidden: number;
  /** References deleted since they were read, counted only; absent when none. */
  readonly gone?: number;
}
/** `GET tickets/:id/agentRuns/:runId` and `GET tickets/:id/assistant/executions/:executionId`. */
export interface AgentProcess {
  readonly id: string;
  /** A queued run's (`queued`, `running`, `succeeded`, `failed`, `skipped`) or an assistant answer's (`running`, `completed`, `failed`, `cancelled`). */
  readonly status: string;
  /** What kind of work a queued run did; null for an answer of the ticket assistant. */
  readonly capability?: string | null;
  readonly trigger: string | null;
  readonly triggerInferred: boolean;
  readonly authorizedBy: Named | null;
  readonly at: string | null;
  readonly instruction: Instruction | null;
  readonly steps: readonly ProcessStep[];
  readonly conclusion: unknown;
  /** Recorded before processes were kept: only its conclusion. */
  readonly legacy: boolean;
  /** A colleague's assistant answer: its steps and what it wrote here, not their question or the answer. */
  readonly shared: boolean;
}
interface Instruction {
  readonly question?: string;
  readonly skill?: string;
  readonly skillVersion?: string;
  readonly backgroundIncluded?: boolean;
  /** An automatic reply's: whether the help center was open, so its articles were searched. */
  readonly helpCenterOpen?: boolean;
  readonly entryCount?: number;
  /** A grouping's: how many open tickets it read, and how many of them the viewer may see. */
  readonly readTickets?: number;
  readonly visibleTickets?: number;
}

const SKILLS = [
  'ticket-triage',
  'ticket-summary',
  'reply-draft',
  'auto-reply',
  // The name `auto-reply` had until 2026-11-30: runs of then still say it.
  'customer-reply',
  // Retired into `reply-draft`: runs of then still say it.
  'follow-up',
  'ticket-grouping',
  'weekly-insight',
  'ticket-assistant',
  // The name `ticket-brief` had while it wrote the next step alone: runs of then still say it.
  'next-step',
  'ticket-brief',
  'translation',
  // Merged into `translation` on 2026-11-30: runs of then still say them.
  'message-translation',
  'reply-translation',
  'ticket-investigation',
] as const;
const QUEUED_TOOLS = [
  'read_ticket',
  'read_timeline',
  'search_knowledge',
  'read_open_tickets',
  'read_recent_tickets',
  'read_company_tickets',
  'read_same_problem',
  'read_solved_tickets',
  'read_tasks',
  'search_github_issues',
  'read_github_issue',
  'read_github_releases',
  'search_github_code',
  'read_github_file',
] as const;
const GITHUB_FAILURES = new Set([
  'GITHUB_RATE_LIMITED',
  'GITHUB_FORBIDDEN',
  'GITHUB_UNAUTHORIZED',
  'GITHUB_NOT_FOUND',
  'GITHUB_INVALID_QUERY',
  'GITHUB_UNREACHABLE',
  'GITHUB_UNAVAILABLE',
]);

const TONES: Record<string, 'neutral' | 'info' | 'success' | 'danger'> = {
  queued: 'neutral',
  running: 'info',
  succeeded: 'success',
  completed: 'success',
  skipped: 'neutral',
  failed: 'danger',
  cancelled: 'neutral',
};

/**
 * Routes `agent-runs/:runId` and `agent-executions/:executionId` under a ticket: how an agent's output came about, in a
 * drawer over the ticket. What it was asked, every step it took with what each read, and what it concluded — each
 * reference only as far as the viewer may see it now. Nothing here changes anything.
 */
export default function AgentProcessDrawer(): ReactElement {
  const { t } = useTranslation();
  const { ticketId = '', runId, executionId } = useParams();
  const path = executionId
    ? `tickets/${encodeURIComponent(ticketId)}/assistant/executions/${encodeURIComponent(executionId)}`
    : `tickets/${encodeURIComponent(ticketId)}/agentRuns/${encodeURIComponent(runId ?? '')}`;
  const { data, error, reload } = useListData<{ data: AgentProcess }>(path, {
    keepPreviousData: true,
  });
  const process = data?.data;
  const ran =
    process?.instruction?.skill ??
    (executionId ? 'ticket-assistant' : undefined);
  // A run is named by its capability as Agent settings and the runs list name it (`agentRuns.capabilities`), so one
  // run has one name wherever it is read; an assistant answer, which is no capability, by its skill, as is a run of
  // a capability that list does not name.
  const skill = process?.capability
    ? t(`agentRuns.capabilities.${process.capability}`, {
        defaultValue: ran ? skillName(ran, t) : process.capability,
      })
    : ran
      ? skillName(ran, t)
      : undefined;
  return (
    <RouteDrawer
      // One line names what ran: the capability is the subject, not a caption a row below the title.
      title={
        skill ? t('agentProcess.titleOf', { skill }) : t('agentProcess.title')
      }
    >
      {error && !process ? (
        <LoadError
          error={error}
          onRetry={reload}
          notFoundMessage={t('agentProcess.notFound')}
        />
      ) : process ? (
        <ProcessBody process={process} onRefresh={reload} />
      ) : (
        <div role='status' className='flex flex-col gap-3'>
          <Skeleton className='h-5 w-1/2' />
          <Skeleton className='h-16 w-full' />
          <Skeleton className='h-16 w-full' />
        </div>
      )}
    </RouteDrawer>
  );
}

type Translate = (key: string, options?: Record<string, unknown>) => string;

function skillName(skill: string, t: Translate): string {
  return SKILLS.some((known) => known === skill)
    ? t(`agentProcess.skills.${skill}`)
    : skill;
}

function toolName(tool: string, t: Translate): string {
  if (QUEUED_TOOLS.some((known) => known === tool))
    return t(`agentProcess.tools.${tool}`);
  if (ASSISTANT_TOOLS.some((known) => known === tool))
    return t(`ticketAgent.tools.${tool}`);
  return tool;
}

function statusName(status: string, t: Translate): string {
  return status in TONES ? t(`agentProcess.status.${status}`) : status;
}

export function ProcessBody({
  process,
  onRefresh,
}: {
  readonly process: AgentProcess;
  readonly onRefresh: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const source = agentSourceText(
    {
      trigger: process.trigger,
      authorizedBy: process.authorizedBy,
      inferred: process.triggerInferred,
    },
    t,
  );
  const unfinished =
    process.status === 'queued' || process.status === 'running';
  const investigation = process.capability === 'investigation';
  const triageReason =
    triageSetOf(process.conclusion) &&
    typeof (process.conclusion as { reason?: unknown }).reason === 'string'
      ? (process.conclusion as { reason: string }).reason.trim() || null
      : null;
  return (
    <div className='flex flex-col gap-5 text-sm'>
      {/* Who or what started it, how it ended, and when: the first thing asked of any output. */}
      <div className='flex flex-wrap items-center gap-x-2.5 gap-y-1'>
        <StatusBadge tone={TONES[process.status] ?? 'neutral'} size='sm'>
          {statusName(process.status, t)}
        </StatusBadge>
        {source ? <span className='font-medium'>{source}</span> : null}
        {process.at ? (
          // The time itself, not how long ago: what led here said only "2 hours ago", and this is where to read when.
          <Hint
            text={format.fullDateTime(process.at)}
            render={
              <time
                dateTime={process.at}
                className='text-xs text-muted-foreground'
              />
            }
          >
            {format.dateTime(process.at)}
          </Hint>
        ) : null}
        {unfinished ? (
          <Button
            variant='ghost'
            size='xs'
            className='ml-auto'
            onClick={onRefresh}
          >
            <RefreshCwIcon data-icon='inline-start' />
            {t('agentProcess.refresh')}
          </Button>
        ) : null}
      </div>
      {unfinished ? (
        <p role='status' className='text-xs text-muted-foreground'>
          {t('agentProcess.runningHint')}
        </p>
      ) : null}
      {process.legacy ? (
        <p role='note' className='rounded-md bg-muted p-2 text-xs'>
          {t('agentProcess.legacy')}
        </p>
      ) : null}
      {process.shared ? (
        <p role='note' className='rounded-md bg-muted p-2 text-xs'>
          {t('agentProcess.shared', {
            name: process.authorizedBy?.name ?? t('agentProcess.someone'),
          })}
        </p>
      ) : null}
      {process.instruction ? (
        <Section title={t('agentProcess.instruction')}>
          <InstructionView instruction={process.instruction} />
        </Section>
      ) : null}
      {process.legacy ? null : (
        <Section title={t('agentProcess.steps')}>
          {/* What a customer is told rests only on what any customer may read: the automatic reply searches the
              Public space and external documents as the help center reads them, never the Internal space. */}
          {process.capability === 'reply' ? (
            <p className='text-xs text-muted-foreground'>
              {/* A closed help center's articles are not searched either; a run from before this was recorded searched them. */}
              {process.instruction?.helpCenterOpen === false
                ? t('agentProcess.customerSearchScopeClosed')
                : t('agentProcess.customerSearchScope')}
            </p>
          ) : null}
          {process.steps.length ? (
            <ol className='flex flex-col gap-3'>
              {process.steps.map((step) => (
                <StepView key={step.seq} step={step} />
              ))}
            </ol>
          ) : (
            <p className='text-muted-foreground'>
              {unfinished
                ? t('agentProcess.noStepsYet')
                : t('agentProcess.noSteps')}
            </p>
          )}
          {/* What an investigation never looked at, and why: no step says it, as none was taken. */}
          {investigation ? (
            <SkippedSources conclusion={process.conclusion} />
          ) : null}
        </Section>
      )}
      <Section title={t('agentProcess.conclusion')}>
        {/* An investigation concludes with the note it wrote, read here with its steps, whatever it holds besides. */}
        {investigation ? (
          <InvestigationConclusion process={process} />
        ) : (
          <ConclusionView process={process} />
        )}
      </Section>
      {/* A triage concludes with what it set; why it did is a part of its own. */}
      {triageReason ? (
        <Section title={t('ticketAgent.triage.reason')}>
          <p className='break-words whitespace-pre-wrap'>{triageReason}</p>
        </Section>
      ) : null}
    </div>
  );
}

function Section({
  title,
  children,
}: {
  readonly title: string;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <section aria-label={title} className='flex flex-col gap-2'>
      <h3 className='text-xs font-semibold text-muted-foreground'>{title}</h3>
      {children}
    </section>
  );
}

function InstructionView({
  instruction,
}: {
  readonly instruction: Instruction;
}): ReactElement {
  const { t } = useTranslation();
  const lines: string[] = [];
  // The skill by its own name, as the skill library and Agent settings name it, so it is found there as read here.
  if (instruction.skill)
    lines.push(
      instruction.skillVersion
        ? t('agentProcess.skillVersion', {
            skill: instruction.skill,
            version: instruction.skillVersion,
          })
        : t('agentProcess.skillOnly', { skill: instruction.skill }),
    );
  if (instruction.backgroundIncluded !== undefined)
    lines.push(
      instruction.backgroundIncluded
        ? t('agentProcess.backgroundIncluded')
        : t('agentProcess.backgroundNone'),
    );
  if (instruction.entryCount)
    lines.push(
      t('agentProcess.readEntries', { count: instruction.entryCount }),
    );
  if (instruction.readTickets !== undefined) {
    // How many other tickets it was compared with, and only where some are kept from this reader, how many.
    const hidden = Math.max(
      0,
      instruction.readTickets -
        (instruction.visibleTickets ?? instruction.readTickets),
    );
    lines.push(
      hidden
        ? t('agentProcess.readTicketsHidden', {
            count: instruction.readTickets,
            hidden,
          })
        : t('agentProcess.readTickets', { count: instruction.readTickets }),
    );
  }
  return (
    <div className='flex flex-col gap-1.5'>
      {instruction.question ? (
        <blockquote className='rounded-md bg-tint px-3 py-2 whitespace-pre-wrap'>
          {instruction.question}
        </blockquote>
      ) : null}
      {lines.length ? (
        <ul className='flex flex-col gap-0.5 text-xs text-muted-foreground'>
          {lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** The most references a step shows before the earlier ones are folded away. */
const MOST_REFS_SHOWN = 3;
// A disclosure in the steps: its words after a mark that turns down while it is open, as a native disclosure's does.
const DISCLOSURE_TRIGGER =
  'flex w-full cursor-pointer items-start gap-1 text-left select-none hover:text-primary [&[data-panel-open]>svg]:rotate-90';
const DISCLOSURE_MARK =
  'mt-0.5 size-3 shrink-0 transition-transform motion-reduce:transition-none';

function StepView({ step }: { readonly step: ProcessStep }): ReactElement {
  const { t } = useTranslation();
  const wordless = (ref: ProcessRef): boolean =>
    ref.type === 'entry' && !ref.title && !ref.excerpt && !ref.content;
  const listed = step.refs.filter((ref) => !wordless(ref));
  const activities = step.refs.length - listed.length;
  // A long timeline would fill the drawer: the newest few are shown, the rest one click away.
  const [all, setAll] = useState(false);
  const folded = !all && listed.length > MOST_REFS_SHOWN;
  const shown = folded ? listed.slice(-MOST_REFS_SHOWN) : listed;
  const translatedFailure =
    step.failureCode && GITHUB_FAILURES.has(step.failureCode);
  return (
    <li className='flex flex-col gap-1.5 rounded-md border p-2.5'>
      <div className='flex flex-wrap items-center gap-x-2 gap-y-1'>
        <span className='text-xs text-muted-foreground tabular-nums'>
          {step.seq}.
        </span>
        <span className='font-medium'>{toolName(step.tool, t)}</span>
        <StatusBadge tone={TONES[step.status] ?? 'neutral'} size='sm'>
          {statusName(step.status, t)}
        </StatusBadge>
        {translatedFailure ? (
          <span className='text-xs text-destructive'>
            {t(`agentProcess.failures.${step.failureCode}`)}
          </span>
        ) : step.failureCode ? (
          <code className='text-xs text-destructive'>{step.failureCode}</code>
        ) : null}
      </div>
      {step.input?.q ? (
        <p className='text-xs text-muted-foreground'>
          {t('agentProcess.searched', { q: step.input.q })}
        </p>
      ) : null}
      {step.resultCount !== undefined ? (
        <p className='text-xs text-muted-foreground'>
          {t('agentProcess.searchResults', { count: step.resultCount })}
        </p>
      ) : null}
      {folded ? (
        <Button
          variant='link'
          size='sm'
          className='h-auto self-start p-0 text-xs'
          onClick={() => setAll(true)}
        >
          {t('agentProcess.earlierRefs', {
            count: listed.length - shown.length,
          })}
        </Button>
      ) : null}
      {shown.length ? (
        <ul className='flex flex-col gap-1.5'>
          {shown.map((ref) => (
            <li key={`${ref.type}:${ref.id}`}>
              <RefView reference={ref} />
            </li>
          ))}
        </ul>
      ) : null}
      {/* Activities such as a status change carry no words of their own: counted, not listed one by one. */}
      {activities ? (
        <p className='text-xs text-muted-foreground'>
          {t('agentProcess.activities', { count: activities })}
        </p>
      ) : null}
      {step.hidden ? (
        <p className='text-xs text-muted-foreground'>
          {t('agentProcess.hidden', { count: step.hidden })}
        </p>
      ) : null}
      {/* Deleted since it was read: gone for everyone, so not counted with what the viewer may not see. */}
      {step.gone ? (
        <p className='text-xs text-muted-foreground'>
          {t('agentProcess.gone', { count: step.gone })}
        </p>
      ) : null}
    </li>
  );
}

/**
 * The sources an investigation did not look at and why, which its steps cannot say since none was taken for them. One
 * it tried and failed at is its step's to say, so it is not repeated here.
 */
function SkippedSources({
  conclusion,
}: {
  readonly conclusion: unknown;
}): ReactElement | null {
  const { t } = useTranslation();
  const sources =
    conclusion &&
    typeof conclusion === 'object' &&
    Array.isArray((conclusion as { sources?: unknown }).sources)
      ? ((conclusion as { sources: unknown[] }).sources as Record<
          string,
          unknown
        >[])
      : [];
  const skipped = sources.filter(
    (one) => one.status === 'skipped' && one.reason !== 'searchFailed',
  );
  if (!skipped.length) return null;
  return (
    <ul className='mt-3 flex flex-col gap-1 text-xs text-muted-foreground'>
      {skipped.map((one) => (
        <li key={String(one.source)} className='flex items-start gap-1.5'>
          <CircleMinusIcon className='mt-0.5 size-3.5 shrink-0' aria-hidden />
          <span>
            <span className='font-medium text-foreground'>
              {t(`ticketAgent.investigation.sources.${String(one.source)}`, {
                defaultValue: String(one.source),
              })}
            </span>
            {' · '}
            {t(`ticketAgent.investigation.reasons.${String(one.reason)}`, {
              defaultValue: t('ticketAgent.investigation.notChecked'),
            })}
          </span>
        </li>
      ))}
    </ul>
  );
}

function RefView({
  reference,
}: {
  readonly reference: ProcessRef;
}): ReactElement {
  const { t } = useTranslation();
  const kind =
    reference.type === 'doc' ||
    reference.type === 'ticket' ||
    reference.type === 'entry' ||
    reference.type === 'task'
      ? t(`agentProcess.refTypes.${reference.type}`)
      : reference.type;
  const body = reference.excerpt ?? reference.content;
  const name = (
    <>
      <span className='text-muted-foreground'>
        {/* Each named by its number as it is everywhere else: a ticket `#7`, a task `T-10`, which tells the two apart
            where a step read both. */}
        {reference.type === 'ticket' && reference.number !== undefined
          ? `#${reference.number}`
          : reference.type === 'task' && reference.number !== undefined
            ? t('tasks.numberLabel', { number: reference.number })
            : `${kind}${reference.number !== undefined ? ` #${reference.number}` : ''}`}
      </span>{' '}
      {reference.title ?? (body ? firstLine(body) : t('agentProcess.untitled'))}
    </>
  );
  // Only what was read with words of its own opens: a ticket or a task named by its number and title has nothing
  // under it, and an arrow that opens nothing reads as something broken.
  if (!body) return <p className='text-xs break-words'>{name}</p>;
  return (
    <Collapsible className='text-xs'>
      <CollapsibleTrigger className={DISCLOSURE_TRIGGER}>
        <ChevronRightIcon aria-hidden className={DISCLOSURE_MARK} />
        <span className='min-w-0 break-words'>{name}</span>
      </CollapsibleTrigger>
      {/* Found by the browser's search while closed, as a native disclosure's words are. */}
      <CollapsibleContent hiddenUntilFound>
        <div className='mt-1 flex flex-col gap-1 rounded-md bg-muted p-2'>
          <p className='break-words whitespace-pre-wrap'>{body}</p>
          {reference.excerptTruncated ? (
            <p className='text-muted-foreground'>
              {t('agentProcess.excerptTruncated')}
            </p>
          ) : null}
          {reference.contentTruncated ? (
            <p className='text-muted-foreground'>
              {t('agentProcess.contentTruncated', {
                count: reference.readCharacters ?? body.length,
              })}
            </p>
          ) : null}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

// The first line with words of its own: a note's heading such as "### Conclusion and status" is the same on every
// note and names none of them, so it is passed over, and the marks Markdown puts before a line are left off.
const firstLine = (text: string): string => {
  const lines = text.trim().split('\n');
  const line = (
    lines.find((one) => one.trim() && !/^\s*#{1,6}\s/u.test(one)) ??
    lines[0] ??
    ''
  )
    .replace(/^\s*(?:#{1,6}\s+|[-*]\s+|\d+\.\s+)?/u, '')
    .trim();
  return line.length > 80 ? `${line.slice(0, 80)}…` : line;
};

/** What a triage set, when the conclusion is a triage's (`{ triage, reason }`). */
function triageSetOf(conclusion: unknown): TriageSetValues | null {
  const triage = (conclusion as { triage?: unknown } | null)?.triage;
  if (!triage || typeof triage !== 'object') return null;
  const { tags, priority } = triage as {
    tags?: unknown;
    priority?: unknown;
  };
  return {
    tags: Array.isArray(tags) ? (tags as TriageSetValues['tags']) : [],
    priority:
      priority && typeof priority === 'object'
        ? (priority as NonNullable<TriageSetValues['priority']>)
        : null,
  };
}

/** What it concluded, as far as can be shown: the answer's words, a run's result, or why none is shown. */
/** An investigation's conclusion: the internal note it wrote, as the timeline shows it, without its data beside it. */
function InvestigationConclusion({
  process,
}: {
  readonly process: AgentProcess;
}): ReactElement {
  const { t } = useTranslation();
  const value = process.conclusion as Record<string, unknown> | null;
  if (value && typeof value === 'object' && value.redacted === true)
    return (
      <p className='text-muted-foreground'>{t('agentProcess.redacted')}</p>
    );
  const note =
    value && typeof value === 'object' && typeof value.note === 'string'
      ? value.note.trim()
      : '';
  if (note) return <Markdown>{note}</Markdown>;
  return (
    <p className='text-muted-foreground'>
      {process.status === 'queued' || process.status === 'running'
        ? t('agentProcess.noConclusionYet')
        : t('agentProcess.noConclusion')}
    </p>
  );
}

function ConclusionView({
  process,
}: {
  readonly process: AgentProcess;
}): ReactElement {
  const { t } = useTranslation();
  const { conclusion } = process;
  const none = (
    <p className='text-muted-foreground'>
      {process.status === 'queued' || process.status === 'running'
        ? t('agentProcess.noConclusionYet')
        : t('agentProcess.noConclusion')}
    </p>
  );
  if (conclusion === null || conclusion === undefined) return none;
  if (typeof conclusion === 'string')
    return conclusion.trim() ? <Markdown>{conclusion}</Markdown> : none;
  if (typeof conclusion !== 'object') return none;
  const value = conclusion as Record<string, unknown>;
  if (value.redacted === true)
    return (
      <p className='text-muted-foreground'>{t('agentProcess.redacted')}</p>
    );
  if (Array.isArray(value.entries))
    return (
      <p>{t('agentProcess.sharedEntries', { count: value.entries.length })}</p>
    );
  const set = triageSetOf(conclusion);
  if (set)
    return set.tags.length || set.priority ? (
      // What it set, as the timeline tells it: the tags and the priority as their badges.
      <p className='flex flex-wrap items-center gap-x-1.5 gap-y-0.5 break-words'>
        <TriageSet set={set} />
      </p>
    ) : (
      <p>{t('agentProcess.triageNothing')}</p>
    );
  // A look for the same problem that was not sure of what it found: no grouping was made of it, and it is said
  // here, where whoever wonders why a ticket was not grouped can find it. One a person asked for that no longer
  // found the group the ticket stood in took the ticket out of it: said first, since it is what changed on the
  // ticket.
  const unsure = value.unsure as
    { readonly tickets?: unknown; readonly reason?: unknown } | undefined;
  const doubted =
    unsure && Array.isArray(unsure.tickets) && unsure.tickets.length
      ? unsure
      : null;
  const notes =
    value.left === true || doubted ? (
      <div className='flex flex-col gap-1'>
        {value.left === true ? <p>{t('agentProcess.similarLeft')}</p> : null}
        {doubted ? (
          <p>
            {t('agentProcess.similarUnsure', {
              tickets: (doubted.tickets as unknown[])
                .map((number) => `#${String(number)}`)
                .join(' '),
            })}
          </p>
        ) : null}
        {doubted && typeof doubted.reason === 'string' && doubted.reason ? (
          // In the conclusion's own colour: the reason is what the reader came for, not a note beside it.
          <p className='break-words'>{doubted.reason}</p>
        ) : null}
      </div>
    ) : null;
  // What a person said since of the tickets this look doubted: theirs, set apart from what the look concluded.
  const confirmed = (Array.isArray(value.confirmed) ? value.confirmed : []) as {
    readonly by: { readonly name?: string | null } | null;
    readonly tickets: readonly ProcessRef[];
  }[];
  const said = confirmed.filter((one) => one.tickets.length);
  const later = said.length ? (
    <div className='flex flex-col gap-1 border-t pt-2 text-muted-foreground'>
      {said.map((one) => (
        <p
          key={`${one.by?.name ?? ''}:${one.tickets.map((ticket) => ticket.id).join(',')}`}
        >
          {t('agentProcess.similarConfirmed', {
            name: one.by?.name ?? t('agentProcess.someone'),
            tickets: one.tickets
              .map((ticket) =>
                ticket.number !== undefined
                  ? `#${String(ticket.number)}`
                  : (ticket.title ?? ticket.id),
              )
              .join(' '),
          })}
        </p>
      ))}
    </div>
  ) : null;
  if (Array.isArray(value.groups)) {
    // A look that grouped nothing says so, or what it did instead: an empty list would read as no conclusion.
    if (!value.groups.length)
      return (
        <div className='flex flex-col gap-2'>
          {notes ?? <p>{t('ticketAgent.similarEmpty')}</p>}
          {later}
        </div>
      );
    return (
      <div className='flex flex-col gap-2'>
        {notes}
        <ul className='flex flex-col gap-2'>
          {(value.groups as { id: string; tickets: ProcessRef[] }[]).map(
            (group) => (
              <li key={group.id} className='flex flex-col gap-1'>
                {/* In the conclusion's own size and colour: it is the conclusion, with the tickets under it. */}
                <p>
                  {t('agentProcess.group', { count: group.tickets.length })}
                </p>
                <ul className='list-disc pl-5'>
                  {group.tickets.map((ticket) => (
                    <li key={ticket.id}>
                      {ticket.number !== undefined ? (
                        <span className='text-muted-foreground'>
                          #{ticket.number}{' '}
                        </span>
                      ) : null}
                      {ticket.title ?? ticket.id}
                    </li>
                  ))}
                </ul>
              </li>
            ),
          )}
        </ul>
        {later}
      </div>
    );
  }
  if (notes) return notes;
  return <ResultView value={value} />;
}

/** A run's result: its words and reasons as text, anything else as the data it is, so nothing is left out. */
function ResultView({
  value,
}: {
  readonly value: Record<string, unknown>;
}): ReactElement {
  const { t } = useTranslation();
  const text = typeof value.text === 'string' ? value.text : null;
  // An investigation's internal note, as the timeline shows it.
  const note = typeof value.note === 'string' ? value.note : null;
  const reason = typeof value.reason === 'string' ? value.reason : null;
  const actions = Array.isArray(value.actions)
    ? (value.actions as Record<string, unknown>[])
    : null;
  // Where the ticket stands, which a next step says in the same answer as its actions. An investigation's is told by
  // its note, so its own short summary stays with the rest of its data.
  const summary =
    typeof value.summary === 'string' && !note ? value.summary : null;
  const rest = Object.fromEntries(
    Object.entries(value).filter(
      ([key, item]) =>
        // What the page says otherwise: the citations as their row, and whether it could answer and at which level,
        // which the reply itself and the run's name tell.
        ![
          'text',
          'note',
          'reason',
          'actions',
          'citations',
          'answerable',
          'mode',
        ].includes(key) &&
        !(key === 'summary' && summary) &&
        item !== null &&
        item !== undefined,
    ),
  );
  return (
    <div className='flex flex-col gap-2'>
      {summary ? (
        <p className='break-words whitespace-pre-wrap'>{summary}</p>
      ) : null}
      {text ? <Markdown>{text}</Markdown> : null}
      {note ? <Markdown>{note}</Markdown> : null}
      {reason ? (
        <p className='break-words whitespace-pre-wrap'>{reason}</p>
      ) : null}
      <Citations citations={citationsOf(value.citations)} />
      {actions?.length ? (
        <ul className='list-disc pl-5'>
          {actions.map((action) => (
            <li key={JSON.stringify(action)}>
              {[action.title, action.reason, action.text]
                .filter((part): part is string => typeof part === 'string')
                .join(' — ')}
            </li>
          ))}
        </ul>
      ) : null}
      {Object.keys(rest).length ? (
        <Collapsible className='text-xs'>
          <CollapsibleTrigger className={cn(DISCLOSURE_TRIGGER, 'w-fit')}>
            <ChevronRightIcon aria-hidden className={DISCLOSURE_MARK} />
            {t('agentProcess.details')}
          </CollapsibleTrigger>
          <CollapsibleContent hiddenUntilFound>
            <pre className='mt-1 overflow-x-auto rounded-md bg-muted p-2 whitespace-pre-wrap'>
              {JSON.stringify(rest, null, 2)}
            </pre>
          </CollapsibleContent>
        </Collapsible>
      ) : null}
    </div>
  );
}
