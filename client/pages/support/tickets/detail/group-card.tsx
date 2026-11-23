import { useTranslation } from '@nocobase/i18n/client';
import { CheckIcon, XIcon } from 'lucide-react';
import { type ReactElement, useState } from 'react';

import { cn } from 'cn';

import { RecordLink } from '#components/record-link';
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
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '#components/ui/tooltip';

import { RelativeTime } from '../../relative-time.js';
import { CompanyLogo } from '../../companies/company-logo.js';
import type { CompanyLogo as CompanyLogoFile, Named } from '../../types.js';
import { allTicketsLink } from '../all-tickets-link.js';
import { useTicketFormat } from '../format.js';
import { AgentSource } from './agent-source.js';

/** One of the other tickets that report the same problem, which the viewer may see. */
export interface GroupTicket {
  readonly id: string;
  readonly number: number;
  readonly title: string;
  readonly company: string | null;
  /** The company's id and logo, for the mark before its name. Absent from an older server. */
  readonly companyId?: string | null;
  readonly companyLogo?: CompanyLogoFile | null;
  /** From this ticket's own company: likely the same report sent twice. Absent from an older server. */
  readonly sameCompany?: boolean;
  readonly done?: boolean;
  /** The tasks that ticket is linked to. Absent from an older server. */
  readonly tasks?: readonly { readonly id: string; readonly number: number }[];
}

/** A ticket's company on its row: its logo, as every list that names a company shows it, then its name. */
function CompanyMark({
  ticket,
}: {
  readonly ticket: Pick<GroupTicket, 'company' | 'companyId' | 'companyLogo'>;
}): ReactElement | null {
  if (!ticket.company) return null;
  return (
    <span className='flex min-w-0 items-center gap-1'>
      {ticket.companyId ? (
        <CompanyLogo
          company={{ id: ticket.companyId, logo: ticket.companyLogo ?? null }}
          size='sm'
          // A size below the text's, so the name, not the mark, carries the line.
          className='size-3.5 rounded-sm [&_svg]:size-2'
        />
      ) : null}
      <span className='min-w-0 truncate'>{ticket.company}</span>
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
 * Neither is asked twice: saying it is the same problem can be undone from the group, and the other only takes a
 * lead away.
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
  return (
    <div
      role='group'
      aria-label={t('ticketAgent.maybeSame')}
      className='flex flex-col gap-1 text-sm'
    >
      <div className='flex flex-col gap-1'>
        <p className='font-medium'>{t('ticketAgent.maybeSame')}</p>
        <p className='text-xs break-words text-muted-foreground'>
          {maybe.reason ?? t('ticketAgent.maybeSameHint')}
        </p>
      </div>
      <ul
        aria-label={t('ticketAgent.maybeSameTickets')}
        className='-mb-1.5 flex flex-col gap-0.5'
      >
        {maybe.tickets.map((ticket) => (
          <li
            key={ticket.suggestionId}
            className='relative -mx-2 flex items-start gap-1 rounded-md px-2 py-1.5 transition-colors hover:bg-hover has-focus-visible:bg-hover'
          >
            <div className='flex min-w-0 flex-1 flex-col gap-0.5'>
              <span className='flex items-baseline gap-1.5'>
                <span className='shrink-0 text-muted-foreground tabular-nums'>
                  #{ticket.number}
                </span>
                <RecordLink
                  to={allTicketsLink(ticket)}
                  className='block min-w-0 truncate font-normal after:absolute after:inset-0 hover:no-underline'
                >
                  {ticket.title}
                </RecordLink>
              </span>
              {ticket.company || ticket.sameCompany || ticket.done ? (
                <span className='flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground'>
                  <CompanyMark ticket={ticket} />
                  {ticket.sameCompany ? (
                    <span className='shrink-0'>
                      {t('ticketAgent.groupSameCompany')}
                    </span>
                  ) : null}
                  {ticket.done ? (
                    <span className='shrink-0'>
                      {t('ticketAgent.groupTicketDone')}
                    </span>
                  ) : null}
                </span>
              ) : null}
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
                        onClick={() => onConfirm(ticket)}
                      />
                    }
                  >
                    <CheckIcon aria-hidden />
                  </TooltipTrigger>
                  <TooltipContent side='left'>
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
                        onClick={() => onDismiss(ticket)}
                      />
                    }
                  >
                    <XIcon aria-hidden />
                  </TooltipTrigger>
                  <TooltipContent side='left'>
                    {t('ticketAgent.maybeSameDismiss')}
                  </TooltipContent>
                </Tooltip>
              </span>
            ) : null}
          </li>
        ))}
      </ul>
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
  const { t } = useTranslation();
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
        <span>
          {t('ticketAgent.similarAt')}{' '}
          <RelativeTime at={at} full={format.fullDateTime(at)} />
        </span>
      ) : null}
      {at && runId ? <span aria-hidden='true'>·</span> : null}
      {runId ? <AgentSource source={{}} target={{ runId }} /> : null}
    </span>
  );
}

/**
 * The tickets that report one problem: what the problem is and why they are taken for one, then the whole group, this
 * ticket first and marked as such, then the others, each a way to open it, with its company, whether it is finished
 * and the tasks it is linked to. It tells and asks for nothing: linking a task is done where tasks are linked.
 *
 * What the agent found is judged ticket by ticket, so each row carries the way to take that ticket out, which does so
 * for everyone and counts against what the agent found. It is asked again before it is done: the ticket does not come
 * back to the group, and a small mark on a row is easy to press by mistake.
 *
 * It is drawn as part of a card of the side column, not as a box of the assistant's: the column's own type and rows,
 * as the ticket's tasks are listed. The way to how it was found is the card's to place at its top right; only when a
 * ticket stands in more than one group does each say its own.
 *
 * This ticket is listed with the others because among three or more the odd one may be this one, and taking the
 * others out one by one would part tickets that do report one problem: its own row takes it out and leaves them
 * together, and the question asked before another row is taken out says so.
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
  const other = asking && asking !== 'self' ? asking : null;
  // With one other ticket, taking that one out and leaving are the same thing: one way to say it is enough.
  const canLeave = canDecide && group.others >= 2;
  const own = group.own;
  const tickets = group.tickets ?? [];
  const rows = [...(own ? [own] : []), ...tickets];
  // Those the viewer may not see, and those past the few a card names.
  const unlisted = group.others - tickets.length;
  return (
    <div role='note' className='flex flex-col gap-3 text-sm'>
      <div className='flex flex-col gap-1'>
        <div className='flex items-baseline justify-between gap-2'>
          <p className='min-w-0 font-medium break-words'>{group.theme}</p>
          {showSource ? <GroupFound at={group.at} runId={group.runId} /> : null}
        </div>
        {group.reason ? (
          <p className='text-xs break-words text-muted-foreground'>
            {group.reason}
          </p>
        ) : null}
      </div>

      {/* Less the rows' hover padding at its foot, as the ticket's tasks end. */}
      <div className='-mb-1.5 flex flex-col gap-1'>
        <p className='text-xs text-muted-foreground'>
          {own
            ? t('ticketAgent.groupAll', { count: group.others + 1 })
            : t('ticketAgent.groupOthers', { count: group.others })}
        </p>
        {rows.length ? (
          <ul
            aria-label={t('ticketAgent.groupTickets')}
            className='flex flex-col gap-0.5'
          >
            {rows.map((ticket) => {
              const isOwn = ticket === own;
              const removable = isOwn ? canLeave : canDecide;
              return (
                // A row that opens the ticket, as the ticket's own list of tasks draws one: the whole row answers
                // the pointer with its background, and the title turns to the link colour rather than taking an
                // underline. This ticket's own row opens nothing: it is the page being read.
                <li
                  key={ticket.id}
                  className={
                    isOwn
                      ? 'relative -mx-2 flex items-start gap-2 rounded-md px-2 py-1.5'
                      : 'relative -mx-2 flex items-start gap-2 rounded-md px-2 py-1.5 transition-colors hover:bg-hover has-focus-visible:bg-hover'
                  }
                >
                  <div className='flex min-w-0 flex-1 flex-col gap-0.5'>
                    <span className='flex items-baseline gap-1.5'>
                      <span className='shrink-0 text-muted-foreground tabular-nums'>
                        #{ticket.number}
                      </span>
                      {isOwn ? (
                        <span className='block min-w-0 truncate'>
                          {ticket.title}
                        </span>
                      ) : (
                        <RecordLink
                          to={allTicketsLink(ticket)}
                          className='block min-w-0 truncate font-normal after:absolute after:inset-0 hover:no-underline'
                        >
                          {ticket.title}
                        </RecordLink>
                      )}
                    </span>
                    <span className='flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground'>
                      {isOwn ? (
                        <span className='shrink-0 font-medium text-foreground'>
                          {t('ticketAgent.groupOwn')}
                        </span>
                      ) : null}
                      <CompanyMark ticket={ticket} />
                      {ticket.sameCompany ? (
                        <span className='shrink-0'>
                          {t('ticketAgent.groupSameCompany')}
                        </span>
                      ) : null}
                      {ticket.done ? (
                        <span className='shrink-0'>
                          {t('ticketAgent.groupTicketDone')}
                        </span>
                      ) : null}
                      {ticket.tasks?.length ? (
                        <span className='flex shrink-0 flex-wrap gap-x-1.5'>
                          <span>{t('ticketAgent.groupTicketLinked')}</span>
                          {ticket.tasks.map((task) => (
                            <span key={task.id} className='tabular-nums'>
                              {t('tasks.numberLabel', { number: task.number })}
                            </span>
                          ))}
                        </span>
                      ) : null}
                    </span>
                  </div>
                  {removable ? (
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
                            aria-label={
                              isOwn
                                ? t('ticketAgent.groupLeave')
                                : t('ticketAgent.groupRejectTicket', {
                                    number: ticket.number,
                                  })
                            }
                            onClick={() => setAsking(isOwn ? 'self' : ticket)}
                          />
                        }
                      >
                        <XIcon aria-hidden />
                      </TooltipTrigger>
                      <TooltipContent side='left'>
                        {isOwn
                          ? t('ticketAgent.groupLeave')
                          : t('ticketAgent.groupReject')}
                      </TooltipContent>
                    </Tooltip>
                  ) : null}
                </li>
              );
            })}
          </ul>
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
