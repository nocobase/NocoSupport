import { useTranslation } from '@nocobase/i18n/client';
import { XIcon } from 'lucide-react';
import { type ReactElement, useState } from 'react';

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

import type { Named } from '../../types.js';
import { allTicketsLink } from '../all-tickets-link.js';
import { AgentSource } from './agent-source.js';

/** One of the other tickets that report the same problem, which the viewer may see. */
export interface GroupTicket {
  readonly id: string;
  readonly number: number;
  readonly title: string;
  readonly company: string | null;
  /** From this ticket's own company: likely the same report sent twice. Absent from an older server. */
  readonly sameCompany?: boolean;
  readonly done?: boolean;
  /** The tasks that ticket is linked to. Absent from an older server. */
  readonly tasks?: readonly { readonly id: string; readonly number: number }[];
}

/** The other tickets found to report the same problem as this one (`agentInsights.groups`). */
export interface Group {
  readonly runId?: string;
  readonly trigger?: string | null;
  readonly authorizedBy?: Named | null;
  readonly suggestionId: string;
  readonly theme: string;
  readonly reason: string;
  readonly confidence?: 'certain' | 'uncertain';
  /** How many other tickets report it, whether or not they are named in `tickets`. */
  readonly others: number;
  /** Absent from an older server. */
  readonly tickets?: readonly GroupTicket[];
}

/**
 * The other tickets that report the same problem as this one: what the problem is and why they are taken for one, then
 * the tickets themselves, each a way to open it, with its company, whether it is finished and the tasks it is linked
 * to. It tells and asks for nothing: linking a task is done where tasks are linked.
 *
 * What the agent found is judged ticket by ticket, so each row carries the way to say that one is not the same thing,
 * which takes that ticket out for everyone and counts against what the agent found. It is asked again before it is
 * done: the ticket does not come back to the group, and a small mark on a row is easy to press by mistake.
 */
export function GroupCard({
  group,
  canDecide,
  busy,
  onExclude,
}: {
  readonly group: Group;
  /** Only someone who may handle the ticket says another does not report the same problem. */
  readonly canDecide: boolean;
  readonly busy: boolean;
  readonly onExclude: (ticket: GroupTicket) => void;
}): ReactElement {
  const { t } = useTranslation();
  // The ticket somebody is about to take out, while they are asked whether they mean it.
  const [asking, setAsking] = useState<GroupTicket | null>(null);
  const tickets = group.tickets ?? [];
  const uncertain = group.confidence !== 'certain';
  // Those the viewer may not see, and those past the few a card names.
  const unlisted = group.others - tickets.length;
  return (
    <div
      role='note'
      className='flex flex-col gap-3 rounded-md bg-muted p-3 text-xs'
    >
      <div className='flex flex-col gap-1'>
        {/* What started it is not said here: only the way to how it got there, at the top right, out of the reading
            order. */}
        <div className='flex items-baseline justify-between gap-2'>
          <p className='text-muted-foreground'>{t('ticketAgent.groupLabel')}</p>
          {group.runId ? (
            <AgentSource
              source={{}}
              target={{ runId: group.runId }}
              className='shrink-0'
            />
          ) : null}
        </div>
        <p className='text-sm font-medium break-words'>
          {group.theme}
          {uncertain ? (
            <StatusBadge tone='warning' size='sm' className='ms-2 align-middle'>
              {t('ticketAgent.groupUncertain')}
            </StatusBadge>
          ) : null}
        </p>
        {uncertain ? (
          <p className='text-muted-foreground'>
            {t('ticketAgent.groupUncertainHint')}
          </p>
        ) : null}
        {group.reason ? (
          <p className='break-words text-muted-foreground'>{group.reason}</p>
        ) : null}
      </div>

      <div className='flex flex-col gap-1.5'>
        <p className='font-medium'>
          {t('ticketAgent.groupOthers', { count: group.others })}
        </p>
        {tickets.length ? (
          <ul
            aria-label={t('ticketAgent.groupTickets')}
            className='flex flex-col divide-y divide-border overflow-hidden rounded-md border border-border bg-background'
          >
            {tickets.map((ticket) => (
              // A row that opens the ticket, as the ticket's own list of tasks draws one: the whole row answers the
              // pointer with its background, and the title turns to the link colour rather than taking an underline.
              <li
                key={ticket.id}
                className='relative flex items-start gap-2 py-1.5 ps-2 pe-1 transition-colors hover:bg-hover has-focus-visible:bg-hover'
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
                  <span className='flex flex-wrap items-baseline gap-x-1.5 text-muted-foreground'>
                    {ticket.company ? (
                      <span className='min-w-0 truncate'>{ticket.company}</span>
                    ) : null}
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
                {canDecide ? (
                  <Button
                    // Over the link that fills the row.
                    className='relative z-10 shrink-0 text-muted-foreground'
                    variant='ghost'
                    size='icon-xs'
                    disabled={busy}
                    title={t('ticketAgent.groupReject')}
                    aria-label={t('ticketAgent.groupRejectTicket', {
                      number: ticket.number,
                    })}
                    onClick={() => setAsking(ticket)}
                  >
                    <XIcon aria-hidden />
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
        {unlisted > 0 && tickets.length ? (
          <p className='text-muted-foreground'>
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
              {t('ticketAgent.groupRejectConfirm.title', {
                number: asking?.number,
              })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t('ticketAgent.groupRejectConfirm.description')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>
              {t('ticketAgent.groupRejectConfirm.keep')}
            </AlertDialogCancel>
            <Button
              onClick={() => {
                if (asking) onExclude(asking);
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
