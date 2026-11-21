import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';
import { useLocation } from 'react-router';

import { RecordLink } from '#components/record-link';
import { StatusBadge } from '#components/status-badge';
import { Button } from '#components/ui/button';
import { cn } from 'cn';

import { EXTERNAL_TASK_STATE } from '../../tasks/task-link.js';
import { TaskMark } from '../../tasks/task-mark.js';
import type { Named } from '../../types.js';
import { allTicketsLink } from '../all-tickets-link.js';
import { AgentSource } from './agent-source.js';

/** One of the other tickets that report the same problem, which the viewer may see. */
export interface GroupTicket {
  readonly id: string;
  readonly number: number;
  readonly title: string;
  readonly company: string | null;
  /** Already linked to the task the group names. */
  readonly linked: boolean;
}

/** The same problem from other customers, waiting on this ticket's owner (`agentInsights.groups`). */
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
  readonly task: {
    readonly id: string;
    readonly number: number;
    readonly title: string;
    /** Absent from an older server, which reads as not done. */
    readonly done?: boolean;
    /** Whether it follows an issue on another platform, which is what completes it. */
    readonly external?: boolean;
  } | null;
}

/**
 * A row that opens a record, as the ticket's own list of tasks draws one: the whole row answers the pointer with its
 * background, and the name turns to the link colour rather than taking an underline.
 */
const ROW =
  'relative flex gap-2 px-2 py-1.5 transition-colors hover:bg-hover has-focus-visible:bg-hover';
/** The link that fills its row. */
const ROW_LINK =
  'block min-w-0 truncate font-normal after:absolute after:inset-0 hover:no-underline';

/**
 * A grouping put to the ticket's owner, in the order they decide it: what the problem is and why these tickets are
 * taken for one, the other tickets themselves, so they can open one and judge, the task that covers it, and the
 * decision. The task has a line of its own, so the button that links to it stays short enough for the side column.
 */
export function GroupCard({
  group,
  canDecide,
  busy,
  onDecide,
}: {
  readonly group: Group;
  /** Only someone who may handle the ticket decides. */
  readonly canDecide: boolean;
  readonly busy: boolean;
  readonly onDecide: (accept: boolean) => void;
}): ReactElement {
  const { t } = useTranslation();
  const location = useLocation();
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
        {/* A grouping is always the schedule's, so what started it is not said here: only the way to how it got
            there, at the top right, out of the reading order. */}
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
              <li key={ticket.id} className={cn(ROW, 'flex-col gap-0.5')}>
                <span className='flex items-baseline gap-1.5'>
                  <span className='shrink-0 text-muted-foreground tabular-nums'>
                    #{ticket.number}
                  </span>
                  <RecordLink to={allTicketsLink(ticket)} className={ROW_LINK}>
                    {ticket.title}
                  </RecordLink>
                </span>
                {ticket.company || ticket.linked ? (
                  <span className='flex flex-wrap items-baseline gap-x-1.5 text-muted-foreground'>
                    {ticket.company ? (
                      <span className='min-w-0 truncate'>{ticket.company}</span>
                    ) : null}
                    {ticket.linked && group.task ? (
                      <span className='shrink-0'>
                        {t('ticketAgent.groupTicketLinked', {
                          number: group.task.number,
                        })}
                      </span>
                    ) : null}
                  </span>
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

      <div className='flex flex-col gap-1'>
        <p className='font-medium'>{t('ticketAgent.groupTask')}</p>
        {group.task ? (
          // Drawn as a row of the ticket's own task list is: the round mark says whether it is done, grey when another
          // platform is what completes it, and the row opens it.
          <div className={cn(ROW, '-mx-2 items-center rounded-md')}>
            <TaskMark
              done={group.task.done === true}
              tone={group.task.external ? 'external' : undefined}
              className='size-3.5'
            />
            <span className='sr-only'>
              {t(`tasks.status.${group.task.done ? 'done' : 'todo'}`)}
            </span>
            <span className='shrink-0 text-muted-foreground tabular-nums'>
              {t('tasks.numberLabel', { number: group.task.number })}
            </span>
            <RecordLink
              to={{
                pathname: `tasks/${encodeURIComponent(group.task.id)}`,
                search: location.search,
              }}
              state={group.task.external ? EXTERNAL_TASK_STATE : undefined}
              className={cn(
                ROW_LINK,
                group.task.done && 'text-muted-foreground',
              )}
            >
              {group.task.title}
            </RecordLink>
          </div>
        ) : (
          <p className='text-muted-foreground'>
            {t('ticketAgent.groupNoTask')}
          </p>
        )}
      </div>

      {canDecide ? (
        <div className='flex flex-wrap items-center gap-2'>
          <Button size='xs' disabled={busy} onClick={() => onDecide(true)}>
            {group.task
              ? t('ticketAgent.groupLink', { number: group.task.number })
              : t('ticketAgent.groupCreate')}
          </Button>
          <Button
            variant='ghost'
            size='xs'
            disabled={busy}
            onClick={() => onDecide(false)}
          >
            {t('ticketAgent.groupReject')}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
