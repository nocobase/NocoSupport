import { useTranslation } from '@nocobase/i18n/client';
import { CheckIcon, UnlinkIcon, XIcon } from 'lucide-react';
import { type ReactElement, useState } from 'react';

import { cn } from 'cn';

import { RecordLink } from '#components/record-link';
import { StatusBadge } from '#components/status-badge';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '#components/ui/alert-dialog';
import { Button } from '#components/ui/button';
import { Spinner } from '#components/ui/spinner';
import { Tooltip, TooltipContent, TooltipTrigger } from '#components/tooltip';

import { RelativeTime } from '../../relative-time.js';
import { CompanyLogo } from '../../companies/company-logo.js';
import type { CompanyLogo as CompanyLogoFile, Named } from '../../types.js';
import { allTicketsLink } from '../all-tickets-link.js';
import { useTicketFormat } from '../format.js';
import { SubstatusIcon } from '../substatus-icon.js';
import type { SubstatusRef, TicketState } from '../types.js';
import { AgentSource, ProcessName } from './agent-source.js';
import { Hint } from '#components/hint';
import { CutHint } from '../../truncated.js';
import { useAgentWordsTranslation } from './use-agent-words-translation.js';

/** One of the other tickets that report the same problem, which the viewer may see. */
export interface GroupTicket {
  readonly id: string;
  readonly number: number;
  readonly title: string;
  readonly company: string | null;
  /** The company's id and logo, for the mark before its name. Absent from an older server. */
  readonly companyId?: string | null;
  readonly companyLogo?: CompanyLogoFile | null;
  /** The name the team uses for the company, shown in its place. Absent from an older server. */
  readonly companyShortName?: string | null;
  /** Where the ticket stands and when it last changed, as a ticket row shows them. Absent from an older server. */
  readonly status?: TicketState;
  readonly substatus?: SubstatusRef | null;
  readonly updatedAt?: string;
  /** From this ticket's own company: likely the same report sent twice. Absent from an older server. */
  readonly sameCompany?: boolean;
  readonly done?: boolean;
  /** The tasks that ticket is linked to, which the card does not show. Absent from an older server. */
  readonly tasks?: readonly { readonly id: string; readonly number: number }[];
}

/** How many other tickets a card lists before the rest unfold. */
const LISTED_TICKETS = 5;

/**
 * A ticket's status as its icon at the head of its row, named under the pointer, as the task page lists a task's
 * tickets. Over the link that fills the row, so the pointer reaches it. Nothing from an older server.
 */
function RowStatus({
  ticket,
}: {
  readonly ticket: Pick<GroupTicket, 'status' | 'substatus'>;
}): ReactElement | null {
  const format = useTicketFormat();
  if (!ticket.status) return null;
  const line = format.statusLine(ticket.status, ticket.substatus ?? null);
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span className='relative z-10 mt-0.5 flex shrink-0 text-muted-foreground' />
        }
      >
        <SubstatusIcon
          status={ticket.status}
          substatusKey={ticket.substatus?.key}
          className='size-4'
        />
        <span className='sr-only'>{line}</span>
      </TooltipTrigger>
      <TooltipContent>{line}</TooltipContent>
    </Tooltip>
  );
}

/** A ticket's number then its title, on two lines at most: a link that fills the row. */
function RowTitle({ ticket }: { readonly ticket: GroupTicket }): ReactElement {
  return (
    <CutHint
      text={ticket.title}
      render={
        <RecordLink
          to={allTicketsLink(ticket)}
          className='line-clamp-2 break-words after:absolute after:inset-0 hover:no-underline'
        />
      }
    >
      <span className='text-muted-foreground tabular-nums'>
        #{ticket.number}
      </span>{' '}
      {ticket.title}
    </CutHint>
  );
}

/**
 * Under the title: the company with its logo and the name the team uses (the full name on hover), then when the
 * ticket last changed, and that it is from this ticket's own company.
 */
function RowFacts({
  ticket,
}: {
  readonly ticket: GroupTicket;
}): ReactElement | null {
  const { t } = useTranslation();
  const format = useTicketFormat();
  // Said in words only where no status icon says it (an older server).
  const done = !ticket.status && ticket.done;
  if (!ticket.company && !ticket.updatedAt && !ticket.sameCompany && !done)
    return null;
  const facts: ReactElement[] = [];
  if (ticket.updatedAt)
    facts.push(
      <RelativeTime
        key='at'
        at={ticket.updatedAt}
        full={format.fullDateTime(ticket.updatedAt)}
        className='shrink-0'
      />,
    );
  if (ticket.sameCompany)
    facts.push(
      <span key='same' className='shrink-0'>
        {t('ticketAgent.groupSameCompany')}
      </span>,
    );
  if (done)
    facts.push(
      <span key='done' className='shrink-0'>
        {t('ticketAgent.groupTicketDone')}
      </span>,
    );
  return (
    <span className='flex min-w-0 flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground'>
      {ticket.company ? (
        <span className='flex min-w-0 items-center gap-1.5'>
          {ticket.companyId ? (
            <CompanyLogo
              company={{
                id: ticket.companyId,
                logo: ticket.companyLogo ?? null,
              }}
              size='sm'
              // A size below the text's, so the name, not the mark, carries the line.
              className='size-3.5 rounded-sm [&_svg]:size-2'
            />
          ) : null}
          <Hint
            text={ticket.company}
            render={<span className='min-w-0 truncate' />}
          >
            {ticket.companyShortName || ticket.company}
          </Hint>
        </span>
      ) : null}
      {facts.map((fact, index) => (
        <span key={fact.key} className='flex shrink-0 items-center gap-x-1.5'>
          {ticket.company || index > 0 ? (
            <span aria-hidden='true'>·</span>
          ) : null}
          {fact}
        </span>
      ))}
    </span>
  );
}

/** The tickets found to report one problem, this one among them (`agentInsights.groups`). */
export interface Group {
  readonly runId?: string;
  readonly trigger?: string | null;
  readonly authorizedBy?: Named | null;
  readonly suggestionId: string;
  readonly theme: string;
  /** What its tickets share is being written again. Absent from an older server. */
  readonly describing?: boolean;
  /**
   * The people whose word put tickets in the group. The card does not say so: the look's process, a click away on
   * the time it ran, does. Absent from an older server.
   */
  readonly confirmedBy?: readonly Named[];
  readonly reason: string;
  /** When the group was found. Absent from an older server. */
  readonly at?: string | null;
  /** How many other tickets report it, whether or not they are named in `tickets`. */
  readonly others: number;
  /** This ticket itself, as one of the group. Absent from an older server. */
  readonly own?: GroupTicket;
  /** Absent from an older server. */
  readonly tickets?: readonly GroupTicket[];
}

/**
 * Tickets the last look was not sure report the same problem as this one (`agentInsights.maybeSame`), those the
 * viewer may see.
 */
export interface MaybeSame {
  readonly runId: string;
  /** Why the look was not sure; null unless the viewer may see every ticket it speaks of. */
  readonly reason: string | null;
  readonly tickets: readonly (GroupTicket & {
    readonly suggestionId: string;
  })[];
}

/**
 * The tickets a look was not sure report the same problem as this one: leads, under the group if there is one. They
 * are in no group, shown on this ticket alone, and ask for nothing; whoever opens one and knows says so from its
 * row, which either puts the two together for everyone or is remembered so the two are not named together again.
 * Either answer is asked for once more before it is sent.
 */
export function MaybeSameList({
  maybe,
  canDecide,
  busy,
  onConfirm,
  onDismiss,
}: {
  readonly maybe: MaybeSame;
  readonly canDecide: boolean;
  readonly busy: boolean;
  readonly onConfirm: (ticket: MaybeSame['tickets'][number]) => void;
  readonly onDismiss: (ticket: MaybeSame['tickets'][number]) => void;
}): ReactElement {
  const { t } = useTranslation();
  // Either answer is asked for once more before it is sent: saying yes puts the two tickets together for everyone,
  // and saying no is remembered, so no later look names the two together again.
  const [asking, setAsking] = useState<{
    readonly ticket: MaybeSame['tickets'][number];
    readonly answer: 'confirm' | 'dismiss';
  } | null>(null);
  const copy =
    asking?.answer === 'confirm'
      ? 'ticketAgent.maybeSameConfirmAsk'
      : 'ticketAgent.maybeSameDismissAsk';
  return (
    <div
      role='group'
      aria-label={t('ticketAgent.maybeSame')}
      className='flex flex-col gap-1 text-sm'
    >
      {/* What these are, as a tag at the head of why: the reason is what a person reads to decide. */}
      <p className='text-xs break-words text-muted-foreground'>
        <StatusBadge tone='warning' size='sm' className='mr-1.5 align-[0.5px]'>
          {t('ticketAgent.maybeSame')}
        </StatusBadge>
        {maybe.reason ?? t('ticketAgent.maybeSameHint')}
      </p>
      <ul
        aria-label={t('ticketAgent.maybeSameTickets')}
        className='-mb-1.5 flex flex-col gap-0.5'
      >
        {maybe.tickets.map((ticket) => (
          <li
            key={ticket.suggestionId}
            className='relative -mx-2 flex items-start gap-2 rounded-md px-2 py-1.5 transition-colors hover:bg-hover has-focus-visible:bg-hover'
          >
            <RowStatus ticket={ticket} />
            <div className='flex min-w-0 flex-1 flex-col gap-1'>
              <RowTitle ticket={ticket} />
              <RowFacts ticket={ticket} />
            </div>
            {canDecide ? (
              // Over the link that fills the row; the marks alone do not say what they do, so the words come up.
              <span className='relative z-10 -mr-1 flex shrink-0'>
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <Button
                        className='text-muted-foreground'
                        variant='ghost'
                        size='icon-xs'
                        disabled={busy}
                        aria-label={t('ticketAgent.maybeSameConfirmTicket', {
                          number: ticket.number,
                        })}
                        onClick={() => {
                          setAsking({ ticket, answer: 'confirm' });
                        }}
                      />
                    }
                  >
                    <CheckIcon aria-hidden />
                  </TooltipTrigger>
                  <TooltipContent>
                    {t('ticketAgent.maybeSameConfirm')}
                  </TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <Button
                        className='text-muted-foreground'
                        variant='ghost'
                        size='icon-xs'
                        disabled={busy}
                        aria-label={t('ticketAgent.maybeSameDismissTicket', {
                          number: ticket.number,
                        })}
                        onClick={() => {
                          setAsking({ ticket, answer: 'dismiss' });
                        }}
                      />
                    }
                  >
                    <XIcon aria-hidden />
                  </TooltipTrigger>
                  <TooltipContent>
                    {t('ticketAgent.maybeSameDismiss')}
                  </TooltipContent>
                </Tooltip>
              </span>
            ) : null}
          </li>
        ))}
      </ul>
      <AlertDialog
        open={asking !== null}
        onOpenChange={(open) => {
          if (!open) setAsking(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t(`${copy}.title`, { number: asking?.ticket.number })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t(`${copy}.description`)}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>
              {t('ticketAgent.groupRejectConfirm.keep')}
            </AlertDialogCancel>
            <Button
              onClick={() => {
                if (asking?.answer === 'confirm') onConfirm(asking.ticket);
                else if (asking) onDismiss(asking.ticket);
                setAsking(null);
              }}
            >
              {t(`${copy}.confirm`)}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/**
 * When the tickets reporting one problem were last looked for and the way to how, as a summary says when it was
 * written: whoever reads the group should know how old the finding is.
 */
export function GroupFound({
  at,
  runId,
  className,
}: {
  readonly at?: string | null;
  readonly runId?: string | null;
  readonly className?: string;
}): ReactElement | null {
  const format = useTicketFormat();
  if (!at && !runId) return null;
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-baseline gap-x-1 text-xs text-muted-foreground',
        className,
      )}
    >
      {at ? (
        // When it was looked for; the name over it (the card's heading, or the group's theme) opens how.
        <RelativeTime at={at} full={format.fullDateTime(at)} />
      ) : runId ? (
        // No time to say (an older server): the plain way to the process.
        <AgentSource source={{}} target={{ runId }} />
      ) : null}
    </span>
  );
}

/**
 * The tickets that report one problem: what the problem is and why they are taken for one, how many others there
 * are, then those others, each a way to open it, with where it stands, its company and when it last changed. The
 * tasks a ticket is linked to are not said here: they are on that ticket's own page, and this ticket's on its Tasks
 * card. It tells and asks for nothing: linking a task is done where tasks are linked.
 *
 * What the agent found is judged ticket by ticket, so each row carries the way to take that ticket out, which does so
 * for everyone and counts against what the agent found. It is asked again before it is done: the ticket does not come
 * back to the group, and a small mark on a row is easy to press by mistake.
 *
 * It is drawn as part of a card of the side column, not as a box of the assistant's: the column's own type and rows,
 * as the ticket's tasks are listed. The way to how it was found is the card's to place at its top right; only when a
 * ticket stands in more than one group does each say its own.
 *
 * This ticket has no row of its own, the page being it. Among three or more the odd one may be this one, and taking
 * the others out one by one would part tickets that do report one problem: the way to take this ticket out stands at
 * the end of the count, leaves the others together, and the question asked before another row is taken out says so.
 */
export function GroupCard({
  group,
  canDecide,
  busy,
  onExclude,
  onLeave,
  showSource = false,
}: {
  readonly group: Group;
  /** Only someone who may handle the ticket says another does not report the same problem. */
  readonly canDecide: boolean;
  readonly busy: boolean;
  readonly onExclude: (ticket: GroupTicket) => void;
  /** Takes this ticket out and leaves the others together. */
  readonly onLeave: () => void;
  /** Says how it was found beside its name, where the card around it does not. */
  readonly showSource?: boolean;
}): ReactElement {
  const { t } = useTranslation();
  // The ticket somebody is about to take out, or this ticket itself, while they are asked whether they mean it.
  const [asking, setAsking] = useState<GroupTicket | 'self' | null>(null);
  const [unfolded, setUnfolded] = useState(false);
  const other = asking && asking !== 'self' ? asking : null;
  // With one other ticket, taking that one out and leaving are the same thing: one way to say it is enough.
  const canLeave = canDecide && group.others >= 2;
  const tickets = group.tickets ?? [];
  // The card names the first few; the rest unfold in place, for a fault that brought many tickets in.
  const folded = Math.max(0, tickets.length - LISTED_TICKETS);
  // This ticket itself is not a row: the page is it. Taking it out of the group is said beside the count.
  const rows = unfolded ? tickets : tickets.slice(0, LISTED_TICKETS);
  // Those the viewer may not see, and those past the few a card names.
  const unlisted = group.others - tickets.length;
  // What the group is and what its tickets share, for a colleague to read in another language: asked for beside its
  // name, as a message's is beside its More button, the translation under what it shares. Not while that is rewritten.
  const words = useAgentWordsTranslation(
    group.describing
      ? ''
      : [group.theme, group.reason].filter(Boolean).join('\n\n'),
  );
  return (
    <div role='note' className='flex flex-col gap-3 text-sm'>
      <div className='flex flex-col gap-1'>
        <div className='flex items-baseline justify-between gap-2'>
          <p className='min-w-0 font-medium break-words'>
            {/* Where the card around it does not tell of one look, the theme opens the look that found the group. */}
            <ProcessName runId={showSource && group.at ? group.runId : null}>
              {/* Left out by the server when the group holds a ticket this person may not open. */}
              {group.theme ||
                t('ticketAgent.investigation.sources.sameProblem')}
            </ProcessName>
          </p>
          <span className='-my-1 flex shrink-0 items-center gap-1'>
            {showSource ? (
              <GroupFound at={group.at} runId={group.runId} />
            ) : null}
            {words.control}
          </span>
        </div>
        {group.describing ? (
          // Its tickets changed: what it said spoke of the tickets before, so it is not shown while what these
          // share is written.
          <p
            role='status'
            className='flex items-center gap-1.5 text-xs text-muted-foreground'
          >
            <Spinner className='size-3' />
            {t('ticketAgent.groupDescribing')}
          </p>
        ) : group.reason ? (
          <p className='text-xs break-words text-muted-foreground'>
            {group.reason}
          </p>
        ) : null}
        {words.block}
      </div>

      {/* Less the rows' hover padding at its foot, as the ticket's tasks end. */}
      <div className='-mb-1.5 flex flex-col gap-1'>
        <div className='flex items-baseline justify-between gap-2'>
          <p className='min-w-0 text-xs text-muted-foreground'>
            {t('ticketAgent.groupOthers', { count: group.others })}
          </p>
          {canLeave ? (
            // This ticket's own way out, which leaves the others together: a quiet line of text at the count's end.
            <Button
              type='button'
              variant='link'
              size='sm'
              disabled={busy}
              className='h-auto shrink-0 p-0 text-xs font-normal text-muted-foreground no-underline hover:text-foreground hover:no-underline'
              onClick={() => {
                setAsking('self');
              }}
            >
              {/* Taken out of the group, as the mark of a link broken. */}
              <UnlinkIcon data-icon='inline-start' />
              {t('ticketAgent.groupLeave')}
            </Button>
          ) : null}
        </div>
        {rows.length ? (
          <ul
            aria-label={t('ticketAgent.groupTickets')}
            className='flex flex-col gap-0.5'
          >
            {rows.map((ticket) => {
              return (
                // A row as the task page lists a task's tickets: the status as its icon, the number then the title
                // on two lines at most, the company and when it last changed under it. The whole row opens the
                // ticket and answers the pointer with its background.
                <li
                  key={ticket.id}
                  className='relative -mx-2 flex items-start gap-2 rounded-md px-2 py-1.5 transition-colors hover:bg-hover has-focus-visible:bg-hover'
                >
                  <RowStatus ticket={ticket} />
                  <div className='flex min-w-0 flex-1 flex-col gap-1'>
                    <RowTitle ticket={ticket} />
                    <RowFacts ticket={ticket} />
                  </div>
                  {canDecide ? (
                    // A mark alone does not say what it does: the words come up over it, at once.
                    <Tooltip>
                      <TooltipTrigger
                        render={
                          <Button
                            // Over the link that fills the row.
                            // The mark, not the button around it, ends where the column's other actions do.
                            className='relative z-10 -mr-1 shrink-0 text-muted-foreground'
                            variant='ghost'
                            size='icon-xs'
                            disabled={busy}
                            aria-label={t('ticketAgent.groupRejectTicket', {
                              number: ticket.number,
                            })}
                            onClick={() => setAsking(ticket)}
                          />
                        }
                      >
                        <XIcon aria-hidden />
                      </TooltipTrigger>
                      <TooltipContent>
                        {t('ticketAgent.groupReject')}
                      </TooltipContent>
                    </Tooltip>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : null}
        {folded > 0 ? (
          // A quiet line of text, as the ticket's other folds are (a message's translation): no underline, and its
          // spacing on the line around it, so the focus ring hugs the words.
          <div className='pb-1.5'>
            <Button
              type='button'
              variant='link'
              size='sm'
              aria-expanded={unfolded}
              className='h-auto p-0 text-xs font-normal text-muted-foreground no-underline hover:text-foreground hover:no-underline'
              onClick={() => {
                setUnfolded((now) => !now);
              }}
            >
              {unfolded
                ? t('ticketAgent.groupFold')
                : t('ticketAgent.groupUnfold', { count: folded })}
            </Button>
          </div>
        ) : null}
        {unlisted > 0 && tickets.length ? (
          <p className='pb-1.5 text-xs text-muted-foreground'>
            {t('ticketAgent.groupUnlisted', { count: unlisted })}
          </p>
        ) : null}
      </div>

      <AlertDialog
        open={asking !== null}
        onOpenChange={(open) => {
          if (!open) setAsking(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {asking === 'self'
                ? t('ticketAgent.groupLeaveConfirm.title')
                : t('ticketAgent.groupRejectConfirm.title', {
                    number: other?.number,
                  })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {asking === 'self'
                ? t('ticketAgent.groupLeaveConfirm.description')
                : t('ticketAgent.groupRejectConfirm.description')}
              {other && canLeave
                ? ` ${t('ticketAgent.groupRejectConfirm.leaveHint')}`
                : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>
              {t('ticketAgent.groupRejectConfirm.keep')}
            </AlertDialogCancel>
            <Button
              onClick={() => {
                if (asking === 'self') onLeave();
                else if (asking) onExclude(asking);
                setAsking(null);
              }}
            >
              {t('ticketAgent.groupRejectConfirm.confirm')}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
