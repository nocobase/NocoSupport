import { useTranslation } from '@nocobase/i18n/client';
import type { ColumnDef } from '@tanstack/react-table';
import { cn } from 'cn';
import { type ReactElement, type ReactNode, useState } from 'react';
import { Link, useLocation } from 'react-router';

import { DataTable } from '#components/data-table';
import { StatusBadge } from '#components/status-badge';
import { useListData } from '#hooks/use-list-data';

import { PriorityBadge, TagBadge } from '../badges.js';
import { LoadError } from '../load-error.js';
import { RUN_SKILL, type RunStatus } from './results-types.js';
import { TableSkeleton } from '../skeletons.js';
import { useTicketFormat } from '../tickets/format.js';
import type { TagRef } from '../tickets/types.js';
import type { Priority } from '../values.js';
import { useLanguageName } from '../languages.js';
import { Hint } from '#components/hint';

type Status = RunStatus;

/** One run as `GET /supportAgentRuns` answers it. */
export interface AgentRun {
  readonly id: string;
  readonly capability:
    | 'triage'
    | 'summary'
    | 'draft'
    | 'reply'
    | 'grouping'
    | 'groupBrief'
    | 'review'
    | 'insight'
    | 'nextStep'
    | 'translate'
    | 'translateReply'
    | 'translateAck'
    | 'investigation'
    | 'gapAdvice';
  readonly status: Status;
  readonly ticket: {
    readonly id: string;
    readonly number: number;
    readonly title: string;
  } | null;
  readonly authorizedBy: { readonly name: string } | null;
  /** What started it: `person` when someone asked for it, anything else when it ran by itself. */
  readonly trigger: string | null;
  /** `v<n>`: the skill library's version it followed; else the shipped file's hash. */
  readonly skillVersion: string | null;
  readonly failureCode: string | null;
  readonly result: {
    readonly tags?: readonly {
      readonly id: string;
      readonly name: string;
      readonly color: TagRef['color'];
    }[];
    readonly priority?: Priority;
    readonly reason?: string;
    readonly text?: string;
    /** For an investigation: its conclusion. */
    readonly summary?: string;
    /** A colleague's reply translated: the language it was put into. */
    readonly target?: string;
    /** A group's description written again: the group as it stands, null once it is gone. */
    readonly group?: {
      readonly theme: string;
      readonly tickets: readonly { readonly number: number }[];
    } | null;
    /** The description there still fitted, and was kept. */
    readonly kept?: boolean;
    /** The name it gave the group, where it gave one. */
    readonly renamed?: string;
    readonly mode?: 'test' | 'suggest' | 'auto';
    readonly sent?: boolean;
    readonly held?: 'trust' | 'personReplied' | 'notGrounded' | 'askedBefore';
    /** For a grouping: the problem it found the ticket to share, and how many tickets joined its group. */
    readonly groups?: readonly {
      readonly theme: string;
      readonly tickets: number;
    }[];
    readonly proposed?: number;
    /** For one ticket's look: the other tickets it named as reporting the same problem, where it recorded them. */
    readonly found?: readonly {
      readonly id: string;
      readonly number: number;
      readonly title: string;
    }[];
    /** For one ticket's look: how many tickets it was not sure of, and whether it took the ticket out of its group. */
    readonly doubted?: number;
    readonly left?: boolean;
    /** For a review: its score from 1 to 5. */
    readonly steps?: readonly {
      readonly kind: string;
      readonly reason: string;
    }[];
    readonly score?: number;
    /** For a weekly summary: its themes, and how many companies jumped. */
    readonly themes?: readonly {
      readonly theme: string;
      readonly tickets: number;
    }[];
    readonly spikes?: number;
    readonly handoff?: {
      readonly reason: string;
      readonly note: string;
    } | null;
    /** For a translation: the language found (null for none) and any asked for; `text` is the translation. */
    readonly language?: string | null;
    readonly requested?: string | null;
  } | null;
  /** What a person took back of what the run set by itself: a tag triage added, or the priority it set. */
  readonly changed: readonly {
    readonly id: string;
    readonly tag: {
      readonly id: string;
      readonly name: string;
      readonly color: TagRef['color'];
    } | null;
    readonly priority: Priority | null;
    /** For a look for the same problem, the ticket a person took out of the group it put it in. */
    readonly ticket: TicketRef | null;
    readonly reason: string;
    readonly decidedBy: { readonly name: string } | null;
    readonly decidedAt: string | null;
  }[];
  /** For a look for the same problem, the tickets it was not sure of, each with how a person answered. */
  readonly doubts: readonly {
    readonly id: string;
    readonly other: TicketRef | null;
    /** `pending` until a person answers; `accepted` the same problem, `rejected` not. */
    readonly status: string;
    readonly reason: string;
    readonly decidedBy: { readonly name: string } | null;
    readonly decidedAt: string | null;
  }[];
  /** For a reply it drafted or sent, what became of it (`SupportAgentRun.reply`). */
  readonly reply?: {
    readonly status: string;
    readonly decidedBy: { readonly name: string } | null;
    readonly decidedAt: string | null;
    /** For one it sent itself that was counted against it, what turned it. */
    readonly cause?: 'flagged' | 'poorReview' | 'handedOver' | null;
  } | null;
  readonly createdAt: string;
}

interface TicketRef {
  readonly id: string;
  readonly number: number;
  readonly title: string;
}

const TONES: Readonly<
  Record<Status, 'neutral' | 'info' | 'success' | 'danger'>
> = {
  queued: 'neutral',
  running: 'info',
  succeeded: 'success',
  failed: 'danger',
  skipped: 'neutral',
};

/**
 * What came of a run: what it found, or why it found nothing. `brief` is a capability's own page, where the rows are
 * read down for what the run did and what a person made of it: it leaves out the sentence of why triage set what it
 * set, which is in the run's process, and marks what a person took back or answered.
 */
function Outcome({
  run,
  brief = false,
}: {
  readonly run: AgentRun;
  readonly brief?: boolean;
}): ReactElement | null {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const languageName = useLanguageName();
  // A translation says what it did: the language an acknowledgement goes in, or the customer's language and whether
  // their words were translated, with the translation's start; two runs on one ticket read alike otherwise.
  if (run.result && 'language' in run.result) {
    const { language, requested, text } = run.result;
    if (run.capability === 'translateAck')
      return (
        <p className='w-72 text-xs whitespace-normal text-muted-foreground'>
          {language
            ? t('agentRuns.translation.ack', {
                language: languageName(language),
              })
            : t('agentRuns.translation.ackTeam')}
        </p>
      );
    return (
      <Hint
        text={text ?? undefined}
        render={
          <p className='line-clamp-2 w-72 text-xs whitespace-normal text-muted-foreground' />
        }
      >
        {language
          ? t('agentRuns.translation.language', {
              language: languageName(language),
            })
          : t('agentRuns.translation.noWords')}
        {requested
          ? ` · ${t('agentRuns.translation.requested', {
              language: languageName(requested),
            })}`
          : ''}
        {text
          ? ` · ${t('agentRuns.translation.translated')}${text}`
          : language
            ? ` · ${t('agentRuns.translation.notNeeded')}`
            : ''}
      </Hint>
    );
  }
  if (run.result?.themes)
    return (
      <p className='w-72 text-xs whitespace-normal text-muted-foreground'>
        {t('agentRuns.insight', {
          themes: run.result.themes.length,
          spikes: run.result.spikes ?? 0,
        })}
      </p>
    );
  if (typeof run.result?.score === 'number')
    return (
      <p className='text-xs text-muted-foreground'>
        {t('replyReviews.scoreValue', { score: run.result.score })}
      </p>
    );
  if (run.result?.steps)
    return (
      <ul className='flex w-72 flex-col gap-0.5 text-xs whitespace-normal text-muted-foreground'>
        {run.result.steps.length ? (
          run.result.steps.map((step) => (
            <li key={step.kind}>
              {t(`ticketAgent.nextStep.kinds.${step.kind}`)} · {step.reason}
            </li>
          ))
        ) : (
          <li>{t('ticketAgent.nextStep.nothing')}</li>
        )}
      </ul>
    );
  // On the look's own page, what came of a look is said whole where it ran: the group it put the ticket in, the
  // ticket a person took out of it struck through with who did and when, and each ticket it was not sure of with how
  // a person answered. Each had a list of its own, a tab apart from the run that did it.
  if (run.result?.groups && brief) {
    const out = run.changed;
    const found = run.result.found ?? [];
    // The group's tickets by their numbers, in order, after its problem and how many report it: the ticket the look
    // ran on, those it named, and any a person took out of the group since, where its result does not name them.
    const members = [
      ...(run.ticket ? [run.ticket] : []),
      ...found,
      ...out.flatMap((one) => (one.ticket ? [one.ticket] : [])),
    ]
      .filter(
        (ticket, index, all) =>
          all.findIndex((other) => other.id === ticket.id) === index,
      )
      .sort((a, b) => a.number - b.number);
    return (
      <div
        data-run-outcome={run.id}
        data-run-changed={out.length ? run.id : undefined}
        className='flex w-80 flex-col items-start gap-1 whitespace-normal'
      >
        {run.result.groups.map((group) => (
          <span key={group.theme}>
            {found.length
              ? t('agentRuns.groupWith', {
                  theme: group.theme,
                  count: group.tickets,
                  tickets: members
                    .map((ticket) => format.number(ticket.number))
                    .join(t('agentRuns.numberJoin')),
                })
              : t('agentRuns.group', {
                  theme: group.theme,
                  count: group.tickets,
                })}
          </span>
        ))}
        {run.result.groups.length ||
        run.doubts.length ||
        run.result.left ? null : (
          <span className='text-muted-foreground'>
            {t('agentRuns.noGroups')}
          </span>
        )}
        {/* What a look did besides grouping: it is why a ticket shows no group, or lost one. */}
        {run.result.left ? (
          <span className='text-muted-foreground'>
            {t('agentRuns.leftGroup')}
          </span>
        ) : null}
        {/* A line to each ticket a person took out of the group this look put it in: which, who, and when. It is
            told here, on the look that put the ticket in, wherever the person was when they took it out. */}
        {out.map((one) => (
          <p
            key={one.id}
            data-taken-back
            className='text-xs text-muted-foreground'
          >
            {t('agentRuns.takenOut', {
              ticket: one.ticket
                ? format.number(one.ticket.number)
                : t('agentRuns.ticketGone'),
              name: one.decidedBy?.name ?? '—',
              time: one.decidedAt ? format.dateTime(one.decidedAt) : '—',
            })}
          </p>
        ))}
        {/* What the look was not sure of, as the ticket's card marks it (`StatusBadge` warning), with the tickets by
            their numbers on its line; then a line to each a person answered: which, who, what and when. One nobody
            answered has no line: its number on the first is all there is to say of it. */}
        {run.doubts.length ? (
          <>
            <span className='flex flex-wrap items-baseline gap-x-1.5'>
              <StatusBadge tone='warning' size='sm' className='align-[0.5px]'>
                {t('ticketAgent.maybeSame')}
              </StatusBadge>
              <span className='tabular-nums'>
                {run.doubts
                  .map((one) =>
                    one.other
                      ? format.number(one.other.number)
                      : t('agentRuns.ticketGone'),
                  )
                  .join(t('agentRuns.numberJoin'))}
              </span>
            </span>
            {run.doubts
              .filter(
                (one) => one.status === 'accepted' || one.status === 'rejected',
              )
              .map((one) => (
                <p
                  key={one.id}
                  data-run-doubt={one.id}
                  className='text-xs text-muted-foreground'
                >
                  {t(
                    one.status === 'accepted'
                      ? 'agentRuns.confirmedSame'
                      : 'agentRuns.confirmedApart',
                    {
                      ticket: one.other
                        ? format.number(one.other.number)
                        : t('agentRuns.ticketGone'),
                      name: one.decidedBy?.name ?? '—',
                      time: one.decidedAt
                        ? format.dateTime(one.decidedAt)
                        : '—',
                    },
                  )}
                </p>
              ))}
          </>
        ) : null}
      </div>
    );
  }
  if (run.result?.groups)
    return (
      <ul className='flex w-72 flex-col gap-0.5 text-xs whitespace-normal text-muted-foreground'>
        {run.result.groups.length ? (
          run.result.groups.map((group) => (
            <li key={group.theme}>
              {t('agentRuns.group', {
                theme: group.theme,
                count: group.tickets,
              })}
            </li>
          ))
        ) : run.result.doubted || run.result.left ? null : (
          <li>{t('agentRuns.noGroups')}</li>
        )}
        {/* What a look did besides grouping: it is why a ticket shows no group, or lost one. */}
        {run.result.left ? <li>{t('agentRuns.leftGroup')}</li> : null}
        {run.result.doubted ? (
          <li>{t('agentRuns.doubted', { count: run.result.doubted })}</li>
        ) : null}
      </ul>
    );
  if (run.result?.handoff)
    return (
      <p className='w-72 text-xs whitespace-normal text-muted-foreground'>
        {t('ticketAgent.handoffTitle', {
          reason: t(`ticketAgent.handoffReasons.${run.result.handoff.reason}`, {
            defaultValue: t('ticketAgent.handoffReasons.noKnowledge'),
          }),
        })}
      </p>
    );
  // A colleague's reply translated, before it is sent: into what language, and the translation's start. One from
  // before the language was kept says only that it was translated.
  if (run.capability === 'translateReply' && run.result?.text)
    return (
      <Hint
        text={run.result.text}
        render={
          <p className='line-clamp-2 w-72 text-xs whitespace-normal text-muted-foreground' />
        }
      >
        {run.result.target
          ? t('agentRuns.translation.replyInto', {
              language: languageName(run.result.target),
            })
          : t('agentRuns.translation.translated')}
        {run.result.text}
      </Hint>
    );
  // A group's description written again: what it wrote, or that the one there still fitted, and a new name.
  if (run.capability === 'groupBrief' && run.result)
    return (
      <Hint
        text={run.result.text}
        render={
          <p className='line-clamp-2 w-72 text-xs whitespace-normal text-muted-foreground' />
        }
      >
        {run.result.renamed
          ? `${t('agentRuns.renamed', { theme: run.result.renamed })} · `
          : ''}
        {run.result.text ?? (run.result.kept ? t('agentRuns.kept') : '')}
      </Hint>
    );
  // An investigation's conclusion or a ticket's summary, at most two lines: the note it heads is the run's process.
  if (run.result?.summary)
    return (
      <Hint
        text={run.result.summary}
        render={
          <p className='line-clamp-2 w-72 text-xs whitespace-normal text-muted-foreground' />
        }
      >
        {run.result.summary}
      </Hint>
    );
  // A reply it wrote, at most two lines as the others, the whole of it on hover; whether it was a trial or sent
  // directly is the Mode column's. Why one meant to be sent was held as a draft comes before its words, where the
  // clamp would cut it off after them.
  if (run.result?.text) {
    // Under it, a line of what became of it and when: used as written or after editing, or rejected, by whom; for one it
    // sent itself, what turned it (marked wrong by a person, a poor review, a handover). Nothing while it waits or stands.
    const reply = run.reply;
    const outcome =
      reply?.status === 'accepted' || reply?.status === 'edited'
        ? reply.status
        : reply?.status === 'rejected'
          ? (reply.cause ?? 'rejected')
          : null;
    return (
      <div className='flex w-72 flex-col gap-1'>
        <Hint
          text={run.result.text}
          render={
            <p className='line-clamp-2 text-xs whitespace-normal text-muted-foreground' />
          }
        >
          {/* On trial nothing was to be sent: what it says there is what sending would have done. */}
          {run.result.held
            ? `${t(
                run.result.mode === 'auto'
                  ? `agentRuns.held.${run.result.held}`
                  : `agentRuns.heldOnTrial.${run.result.held}`,
              )} · `
            : ''}
          {run.result.text}
        </Hint>
        {outcome && reply ? (
          <p
            data-run-reply={outcome}
            // One colour whatever a person did: set apart from the reply's grey words above it as theirs.
            className='text-xs whitespace-normal text-foreground'
          >
            {t(`agentRuns.replyOutcome.${outcome}`, {
              name: reply.decidedBy?.name ?? '—',
              time: reply.decidedAt ? format.dateTime(reply.decidedAt) : '—',
            })}
          </p>
        ) : null}
      </div>
    );
  }
  if (run.result?.priority) {
    // On triage's own page, what a person took back of what the run set is said where it was set: the priority or
    // the tag struck through in its place, and under the two lines one line of who changed it and when. It had a
    // column of its own beside this one, which said the same thing twice.
    const back = brief ? run.changed : [];
    const gone = new Set(back.flatMap((one) => one.tag?.id ?? []));
    const tags = run.result.tags ?? [];
    // A tag taken back that the run's result no longer lists, deleted since or not: still one it set.
    const unlisted = back.filter(
      (one) =>
        !one.priority &&
        !(one.tag && tags.some((tag) => tag.id === one.tag?.id)),
    );
    const names = [
      ...new Set(back.flatMap((one) => one.decidedBy?.name ?? [])),
    ];
    const latest = back
      .flatMap((one) => one.decidedAt ?? [])
      .sort()
      .at(-1);
    return (
      // The priority on a line of its own over the tags: two things set, read apart, at one size (a tag drawn at
      // the words' size, where its own is a label's) and with no names before them, which took the cell's room from
      // the tags. With its sentence the cell is wide enough for it to read as one: the table scrolls before it
      // squeezes this.
      <div
        data-run-outcome={run.id}
        data-run-changed={back.length ? run.id : undefined}
        className={cn(
          'flex flex-col items-start gap-1',
          brief ? 'min-w-44' : 'w-72',
        )}
      >
        <TakenBack struck={back.some((one) => one.priority)}>
          <PriorityBadge priority={run.result.priority} inline />
        </TakenBack>
        <div className='flex flex-wrap items-center gap-x-3 gap-y-1 whitespace-normal'>
          {tags.map((tag) => (
            <TakenBack key={tag.id} struck={gone.has(tag.id)}>
              <TagBadge tag={tag} inline />
            </TakenBack>
          ))}
          {unlisted.map((one) => (
            <TakenBack key={one.id} struck>
              {one.tag ? (
                <TagBadge tag={one.tag} inline />
              ) : (
                <span>{t('agentRuns.tagGone')}</span>
              )}
            </TakenBack>
          ))}
          {tags.length || unlisted.length ? null : (
            <span className='text-muted-foreground'>
              {t('agentRuns.noTags')}
            </span>
          )}
        </div>
        {back.length ? (
          <p className='text-xs whitespace-nowrap text-muted-foreground'>
            {t('agentRuns.takenBack', {
              name: names.join(t('agentRuns.nameJoin')) || '—',
              time: latest ? format.dateTime(latest) : '—',
            })}
          </p>
        ) : null}
        {brief ? null : (
          <p className='text-xs whitespace-normal text-muted-foreground'>
            {run.result.reason}
          </p>
        )}
      </div>
    );
  }
  if (!run.failureCode) return null;
  return (
    <p className='text-xs whitespace-normal text-muted-foreground'>
      {t(`agentRuns.failure.${run.failureCode}`, {
        defaultValue: t('agentRuns.failure.unknown'),
      })}
    </p>
  );
}

/**
 * What a run set, struck through and set back where a person took it back. The line is drawn on the words inside the
 * mark, which a line on the mark's own box does not reach.
 */
function TakenBack({
  struck,
  children,
}: {
  readonly struck: boolean;
  readonly children: ReactNode;
}): ReactElement {
  return struck ? (
    <span
      data-taken-back
      className='inline-flex text-muted-foreground opacity-80 [&_span]:line-through'
    >
      {children}
    </span>
  ) : (
    <>{children}</>
  );
}

/**
 * What one capability's agents did, newest first, on that capability's own page: the runs it is made of (`capabilities`),
 * which may narrow it to the runs of one status (`status`) and to those a person took something back of, or took
 * nothing back of (`changed`). The page around it asks again by giving it another `key`.
 */
export function AgentRunsTable({
  capabilities,
  status,
  changed,
  grouped = false,
  doubted = false,
  nothing = false,
  mode,
  empty,
}: {
  readonly capabilities: readonly string[];
  readonly status?: RunStatus;
  /** Only the runs something was taken back of (`true`) or nothing was (`false`); every run when left out. */
  readonly changed?: boolean;
  /** Only the looks for the same problem that put a ticket in a group, or were not sure of one. */
  readonly grouped?: boolean;
  readonly doubted?: boolean;
  /** Only the looks that found nothing: neither of the two. */
  readonly nothing?: boolean;
  /** Only the automatic replies of one mode: a trial, or sent directly. */
  readonly mode?: 'suggest' | 'auto';
  /** What an empty list says, where it is not the runs page's own words. */
  readonly empty?: string;
}): ReactElement {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const location = useLocation();
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize: 20 });
  const request = useListData<{ data: AgentRun[]; meta: { total: number } }>(
    `supportAgentRuns?page=${pagination.pageIndex + 1}&pageSize=${pagination.pageSize}${
      capabilities.length ? `&capability=${capabilities.join(',')}` : ''
    }${status ? `&status=${status}` : ''}${changed === undefined ? '' : `&changed=${String(changed)}`}${grouped ? '&grouped=true' : ''}${doubted ? '&doubted=true' : ''}${nothing ? '&nothing=true' : ''}${mode ? `&mode=${mode}` : ''}`,
  );
  // Every column but the ticket's keeps to its content (`w-px`), so the room a wide table has over goes to the
  // title, which is what is cut short, and not between the columns.
  const narrow = { className: 'w-px whitespace-nowrap' };
  const columns: ColumnDef<AgentRun>[] = [
    {
      id: 'ticket',
      header: t('agentRuns.ticket'),
      cell: ({ row }) => {
        const { ticket, capability } = row.original;
        // A weekly summary reads the tickets at large, as a grouping did before each ticket looked for its own.
        // And a group's description is of the group's tickets, not of one.
        if (
          (capability === 'grouping' && !ticket) ||
          capability === 'insight' ||
          (capability === 'groupBrief' && !row.original.result?.group)
        )
          return (
            <span className='text-muted-foreground'>
              {t(
                capability === 'insight'
                  ? 'agentRuns.weekTickets'
                  : capability === 'groupBrief'
                    ? 'agentRuns.groupTickets'
                    : 'agentRuns.openTickets',
              )}
            </span>
          );
        // A group's description is of the group: named as it stands, with its tickets by number.
        const group = row.original.result?.group;
        if (capability === 'groupBrief' && group)
          return (
            <span className='line-clamp-2 break-words whitespace-normal'>
              {t('agentRuns.groupWith', {
                theme: group.theme,
                tickets: group.tickets
                  .map((one) => `#${one.number}`)
                  .join(t('agentRuns.numberJoin')),
                count: group.tickets.length,
              })}
            </span>
          );
        if (!ticket)
          return (
            <span className='text-muted-foreground'>
              {t('agentRuns.ticketGone')}
            </span>
          );
        return (
          // Two lines at most, in whatever room the table leaves the column, cut short with an ellipsis where the
          // title is longer: a long title on one line took the table's room from what came of the run, and wrapped
          // whole it made a row as tall as its title. The whole of it is a click away, on the ticket.
          <Link
            className='line-clamp-2 min-w-40 font-medium whitespace-normal hover:text-primary'
            to={`/tickets/everything/${ticket.id}`}
          >
            {/* The number set back, as the lists of tickets draw it: the title is what is read. */}
            <span className='mr-1.5 font-normal text-muted-foreground tabular-nums'>
              {format.number(ticket.number)}
            </span>
            {ticket.title}
          </Link>
        );
      },
    },
    {
      id: 'capability',
      meta: narrow,
      // The skill a run worked by, named as the library names it, over its version: on every page alike, those with
      // more than one kind of run (the look's and the group descriptions it writes again) and those with one.
      header: t('agentRuns.skillVersionColumn'),
      cell: ({ row }) => {
        const version = row.original.skillVersion;
        // A library version, or the method as shipped.
        const followed = version
          ? /^v\d+$/u.test(version)
            ? version
            : t('agentRuns.shipped')
          : null;
        return (
          <div className='flex flex-col'>
            {/* The skill by the name it is shipped and kept under in the library, not a translated one. */}
            <span className='font-mono text-xs'>
              {RUN_SKILL[row.original.capability] ?? row.original.capability}
            </span>
            {followed ? (
              <span className='text-xs text-muted-foreground tabular-nums'>
                {followed}
              </span>
            ) : null}
          </div>
        );
      },
    },
    {
      id: 'status',
      meta: narrow,
      header: t('agentRuns.status'),
      cell: ({ row }) => (
        <StatusBadge tone={TONES[row.original.status]} size='sm'>
          {t(`agentRuns.statuses.${row.original.status}`)}
        </StatusBadge>
      ),
    },
    // Where its runs write replies, whether each was a trial, waiting for a person to send it, or sent to the customer
    // directly: what is said under its reply of what a person did reads by it.
    ...(capabilities.includes('reply')
      ? [
          {
            id: 'mode',
            meta: narrow,
            header: t('agentRuns.mode'),
            cell: ({ row }) => {
              const mode = row.original.result?.mode;
              return (
                <span data-run-mode={mode} className='whitespace-nowrap'>
                  {mode === 'auto'
                    ? t('agentSettings.customerLevels.auto')
                    : mode === 'suggest' || mode === 'test'
                      ? t('agentSettings.customerLevels.suggest')
                      : '—'}
                </span>
              );
            },
          } satisfies ColumnDef<AgentRun>,
        ]
      : []),
    {
      id: 'result',
      meta: narrow,
      header: t('agentRuns.result'),
      cell: ({ row }) => <Outcome run={row.original} brief />,
    },
    {
      // Who started it over when: one column. A run somebody asked for names them; one that ran by itself says so,
      // where it named whoever saved the settings last, on whose word it runs, which read as that person's doing.
      id: 'started',
      meta: narrow,
      header: t('agentRuns.started'),
      cell: ({ row }) => (
        <div
          data-run-started={row.original.id}
          className='flex flex-col whitespace-nowrap'
        >
          <span>
            {row.original.trigger === 'person'
              ? (row.original.authorizedBy?.name ?? '—')
              : t('agentRuns.automatic')}
          </span>
          {/* On a capability's own page, when it started opens how it went, in a drawer over the page: the
              ticket's own drawer, so a run on no ticket has none. */}
          {row.original.ticket ? (
            <Link
              // The dotted line the ticket's Agent card draws under the time that opens a run's process (`AgentSourceTime`).
              className='text-xs text-muted-foreground tabular-nums underline decoration-dotted decoration-from-font underline-offset-4 transition-colors hover:text-primary focus-visible:text-primary'
              to={{
                pathname: `tickets/${encodeURIComponent(row.original.ticket.id)}/runs/${encodeURIComponent(row.original.id)}`,
                search: location.search,
              }}
            >
              {format.dateTime(row.original.createdAt)}
            </Link>
          ) : (
            <span className='text-xs text-muted-foreground tabular-nums'>
              {format.dateTime(row.original.createdAt)}
            </span>
          )}
        </div>
      ),
    },
  ];
  return request.error ? (
    <LoadError error={request.error} onRetry={request.reload} />
  ) : request.loading ? (
    <TableSkeleton />
  ) : (
    <DataTable
      columns={columns}
      data={request.data?.data ?? []}
      manualPagination
      rowCount={request.data?.meta.total ?? 0}
      paginationState={pagination}
      onPaginationChange={setPagination}
      pageSizeOptions={[20, 50, 100]}
      emptyMessage={empty ?? t('agentRuns.empty')}
      // No run is selected for anything: the pager says nothing of a selection.
      showSelectedCount={false}
    />
  );
}
