import { useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import type { LifecycleClient } from '@nocobase/lifecycle/react';
import { LinkIcon, XIcon } from 'lucide-react';
import { type ReactElement, useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useResolvedPath } from 'react-router';

import {
  PropertyCard,
  PropertyRow,
  PropertySelect,
} from '#components/property-fields';
import { RecordLink } from '#components/record-link';
import { Button } from '#components/ui/button';
import { Spinner } from '#components/ui/spinner';
import { cn } from 'cn';
import { Tooltip, TooltipContent, TooltipTrigger } from '#components/tooltip';

import { allTicketsLink } from '../../tickets/all-tickets-link.js';
import { EmptyValue } from '../../empty-value.js';

import { CompanyLogo } from '../../companies/company-logo.js';
import { RelativeTime } from '../../relative-time.js';
import { SubstatusIcon } from '../../tickets/substatus-icon.js';
import { reasonOf, statusOf } from '../../errors.js';
import { RowError, RowLabel } from '../../inline-fields.js';
import { personMark, withPersonMarks } from '../../option-marks.js';
import { useTicketFormat } from '../../tickets/format.js';
import type { Named } from '../../types.js';
import { useInlineSave } from '../../use-inline-save.js';
import { usePropertyLabels } from '../../use-property-labels.js';
import { useFocusOnReturn } from '../../use-focus-on-return.js';
import { SIDE_CARD_ACTION, SideCard } from '../side-card.js';
import type { TaskDetail } from '../types.js';
import { TaskDueField } from './due-field.js';
import { UnlinkConfirm } from '../unlink-confirm.js';
import { TaskStatusRow } from './status-row.js';
import { Hint } from '#components/hint';

const ID = 'task-card';

/**
 * The people a task can be given to (`/supportAssignees`), with the current owner kept among them, and the load's
 * failure with a retry under the row (design §5).
 */
function useOwnerOptions(
  enabled: boolean,
  current: Named | null,
): {
  readonly options: { value: string; label: string }[];
  readonly loading: boolean;
  readonly failed: boolean;
  readonly retry: () => void;
} {
  const api = useApiClient();
  const [state, setState] = useState<{
    readonly people?: Named[];
    readonly failed: boolean;
  }>({ failed: false });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    api
      .request<{ data: Named[] }>({
        path: 'supportAssignees',
        query: { limit: 500 },
        signal: controller.signal,
      })
      .then(
        ({ data }) => {
          if (!controller.signal.aborted)
            setState({ people: data, failed: false });
        },
        () => {
          if (!controller.signal.aborted)
            setState((previous) => ({ ...previous, failed: true }));
        },
      );
    return () => controller.abort();
  }, [api, enabled, attempt]);
  const options = (state.people ?? []).map((person) => ({
    value: person.id,
    label: person.name,
  }));
  if (current && !options.some((option) => option.value === current.id))
    options.unshift({ value: current.id, label: current.name });
  const retry = useCallback(() => {
    setState((previous) => ({ ...previous, failed: false }));
    setAttempt((count) => count + 1);
  }, []);
  return {
    options,
    loading: enabled && state.people === undefined && !state.failed,
    failed: state.failed,
    retry,
  };
}

/**
 * The task's particulars: status, owner and due time edited in place, then who created it and when (§3.4). In the
 * dialog a task on another platform opens in, without its frame and title, and without its status, which the dialog's
 * header already shows and the platform decides.
 */
export function TaskPropertiesCard({
  task,
  client,
  onSaved,
  onChanged,
  onNotFound,
  inDialog = false,
  framed = true,
}: {
  readonly task: TaskDetail;
  readonly inDialog?: boolean;
  /** Without its frame, as a section of the page's side column (`ASIDE`). */
  readonly framed?: boolean;
  readonly client: LifecycleClient;
  readonly onSaved: (task: TaskDetail) => void;
  readonly onChanged: () => void;
  readonly onNotFound: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const labels = usePropertyLabels();
  const { saving, errors, denied, save } = useInlineSave<TaskDetail>({
    path: `tasks/${encodeURIComponent(task.id)}`,
    record: task,
    onSaved,
    onNotFound,
    fieldMessage: (field, reason) =>
      reason === 'OWNER_INVALID' || field === 'ownerId'
        ? t('support.ownerInvalid')
        : t('support.saveError.failed'),
  });
  const handle = task.can.handle && !denied;
  const owners = useOwnerOptions(handle, task.owner);

  return (
    <PropertyCard
      title={t('tasks.cards.properties')}
      titleHidden={inDialog}
      framed={framed && !inDialog}
      variant='inline'
      labels={labels}
    >
      {inDialog ? null : (
        <PropertyRow label={t('tasks.fields.status')} copyable={false}>
          <TaskStatusRow
            task={task}
            editable={handle}
            client={client}
            onChanged={onChanged}
            onNotFound={onNotFound}
          />
        </PropertyRow>
      )}
      <PropertyRow
        htmlFor={`${ID}-owner`}
        label={
          <RowLabel saving={saving === 'ownerId' || owners.loading}>
            {t('tasks.fields.owner')}
          </RowLabel>
        }
      >
        <PropertySelect
          id={`${ID}-owner`}
          aria-label={t('tasks.fields.owner')}
          options={withPersonMarks(owners.options)}
          value={task.ownerId}
          disabled={!handle}
          onChange={(value) => {
            if (value) void save('ownerId', value);
          }}
        />
        <RowError message={errors.ownerId} />
        {owners.failed ? (
          <div className='flex flex-wrap items-center gap-2'>
            <RowError message={t('support.picker.loadFailed')} />
            <Button variant='outline' size='sm' onClick={owners.retry}>
              {t('status.retry')}
            </Button>
          </div>
        ) : null}
      </PropertyRow>
      <PropertyRow label={t('tasks.fields.dueAt')}>
        <TaskDueField
          task={task}
          editable={handle}
          onSaved={onSaved}
          onNotFound={onNotFound}
        />
      </PropertyRow>
      <PropertyRow label={t('tasks.fields.createdBy')}>
        {/* With their avatar, as the owner above is shown. */}
        {task.createdBy ? (
          <span className='flex min-w-0 items-center gap-2 py-1'>
            {personMark(task.createdBy)}
            <span className='truncate'>{task.createdBy.name}</span>
          </span>
        ) : (
          <span className='block py-1'>
            <EmptyValue />
          </span>
        )}
      </PropertyRow>
      <PropertyRow label={t('tasks.fields.createdAt')}>
        <span className='block py-1'>{format.dateTime(task.createdAt)}</span>
      </PropertyRow>
      {task.status === 'done' && task.completedAt ? (
        <PropertyRow label={t('tasks.fields.completedAt')}>
          <span className='block py-1'>
            {format.dateTime(task.completedAt)}
          </span>
        </PropertyRow>
      ) : null}
    </PropertyCard>
  );
}

/**
 * The tickets the task is linked to (design §3.4): each opens its own page among All tickets, or reads as plain text
 * when this page is itself opened over a ticket (one level of nesting, §3.1). Unlinking asks first.
 */
export function TaskTicketsCard({
  task,
  nested,
  onChanged,
  onNotFound,
  focusTicketId,
  onFocused,
  framed = true,
}: {
  readonly task: TaskDetail;
  readonly nested: boolean;
  /** Without its frame, as a section of the dialog a task on another platform opens in. */
  readonly framed?: boolean;
  /** A link changed: read the task and its timeline again, and the view behind. */
  readonly onChanged: () => void;
  readonly onNotFound: () => void;
  /** The ticket a dialog just linked: focused once it shows. */
  readonly focusTicketId: string | null;
  /** The new row took focus: clear `focusTicketId`. */
  readonly onFocused: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const location = useLocation();
  const format = useTicketFormat();
  const [unlinking, setUnlinking] = useState<string | null>(null);
  // The row whose ✕ asked to unlink, while the confirmation is open.
  const [confirming, setConfirming] = useState<number | null>(null);
  const handle = task.can.handle;
  const tickets = task.tickets;
  // Back from a ticket opened over this task: focus its row again (A6), else Link ticket.
  const ownPath = useResolvedPath('.').pathname.replace(/\/+$/u, '');
  const focusLink = useCallback(
    () => document.getElementById(`${ID}-link`)?.focus(),
    [],
  );
  useFocusOnReturn(
    location.pathname.startsWith(`${ownPath}/tickets/`),
    focusLink,
    'tickets',
  );

  // Once: the new row takes focus when it first shows, then the request is spent, so later reloads (a note, the
  // poll, Refresh) leave focus where the user is (A6, A7).
  useEffect(() => {
    if (!focusTicketId) return;
    const row = document.querySelector<HTMLElement>(
      `[data-task-ticket="${CSS.escape(focusTicketId)}"]`,
    );
    if (!row) return;
    row.focus();
    onFocused();
  }, [focusTicketId, tickets, onFocused]);

  async function unlink(index: number): Promise<void> {
    const ticket = tickets[index];
    if (!ticket || unlinking) return;
    const number = format.number(ticket.number);
    // Focus goes to the next row's ✕, else the previous one's, else Link ticket (design §3.4).
    const next = tickets[index + 1] ?? tickets[index - 1];
    const focusNext = (): void => {
      const target = next
        ? document.querySelector<HTMLElement>(
            `[data-unlink-ticket="${CSS.escape(next.id)}"]`,
          )
        : document.getElementById(`${ID}-link`);
      target?.focus();
    };
    setUnlinking(ticket.id);
    try {
      await api.request({
        path: `tickets/${encodeURIComponent(ticket.id)}/tasks/${encodeURIComponent(task.id)}`,
        method: 'DELETE',
      });
      toaster.show({
        type: 'success',
        title: t('tasks.links.removed', { number }),
      });
      onChanged();
      window.setTimeout(focusNext, 300);
    } catch (error: unknown) {
      const status = statusOf(error);
      const reason = reasonOf(error);
      if (reason === 'LINK_NOT_FOUND') {
        onChanged();
        window.setTimeout(focusNext, 300);
      } else if (status === 404 && reason !== 'TICKET_NOT_FOUND') onNotFound();
      else
        toaster.show({
          type: 'error',
          title:
            status === 403
              ? t('tasks.error.ticketDeniedNamed', { number })
              : t('tasks.links.unlinkFailed'),
        });
    } finally {
      setUnlinking(null);
    }
  }

  return (
    <SideCard
      title={t('tasks.cards.tickets')}
      framed={framed}
      actions={
        handle ? (
          <Button
            id={`${ID}-link`}
            variant='ghost'
            size='xs'
            className={SIDE_CARD_ACTION}
            nativeButton={false}
            render={
              <Link to={{ pathname: 'link-ticket', search: location.search }} />
            }
          >
            <LinkIcon data-icon='inline-start' />
            {t('tasks.links.add')}
          </Button>
        ) : undefined
      }
    >
      {tickets.length === 0 ? (
        <p className='text-sm text-muted-foreground'>
          {t('tasks.links.empty')}
        </p>
      ) : (
        // A little apart, so that each ticket's two lines read as one.
        <ul className='flex flex-col gap-1.5'>
          {tickets.map((ticket, index) => {
            const label = `${format.number(ticket.number)} ${ticket.title}`;
            const number = format.number(ticket.number);
            return (
              // As a ticket's tasks list theirs: the status as its icon, the number then the title on two lines at
              // most, the company under it; the whole row opens the ticket, and Unlink shows under the pointer.
              <li
                key={ticket.id}
                className='group/ticket relative -mx-2 flex items-start gap-2 rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-hover'
              >
                {/* Its status named under the pointer; over the link that fills the row, so the pointer reaches it. */}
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
                    <span className='sr-only'>
                      {format.statusLine(ticket.status, ticket.substatus)}
                    </span>
                  </TooltipTrigger>
                  <TooltipContent>
                    {format.statusLine(ticket.status, ticket.substatus)}
                  </TooltipContent>
                </Tooltip>
                <div className='flex min-w-0 flex-1 flex-col gap-1'>
                  {nested ? (
                    // Plain text over a ticket (one level of nesting), still a focus target for a new link.
                    <span
                      data-task-ticket={ticket.id}
                      tabIndex={-1}
                      className='line-clamp-2 font-medium break-words outline-none'
                    >
                      <span className='text-muted-foreground tabular-nums'>
                        {number}
                      </span>{' '}
                      {ticket.title}
                    </span>
                  ) : (
                    <RecordLink
                      data-task-ticket={ticket.id}
                      aria-label={label}
                      // The ticket's own page among All tickets, as a task row's ticket chip opens it, with the list
                      // beside it filtered so that it is in it.
                      to={allTicketsLink(ticket)}
                      className='line-clamp-2 break-words after:absolute after:inset-0 hover:no-underline'
                    >
                      <span className='text-muted-foreground tabular-nums'>
                        {number}
                      </span>{' '}
                      {ticket.title}
                    </RecordLink>
                  )}
                  {ticket.company ? (
                    // Its logo and the name the team uses (the full name on hover), then when the ticket last changed.
                    <span className='flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground'>
                      <CompanyLogo
                        company={{
                          id: ticket.company.id,
                          logo: ticket.company.logo ?? null,
                        }}
                        size='sm'
                        // A size below the text's, so the name, not the mark, carries the line.
                        className='size-3.5 rounded-sm [&_svg]:size-2'
                      />
                      <Hint
                        text={ticket.company.name}
                        render={<span className='truncate' />}
                      >
                        {ticket.company.shortName || ticket.company.name}
                      </Hint>
                      {/* When it last changed, after the company, as a list row shows it. */}
                      <span aria-hidden='true'>·</span>
                      <RelativeTime
                        at={ticket.updatedAt}
                        full={format.fullDateTime(ticket.updatedAt)}
                        className='shrink-0'
                      />
                    </span>
                  ) : (
                    <RelativeTime
                      at={ticket.updatedAt}
                      full={format.fullDateTime(ticket.updatedAt)}
                      className='text-xs text-muted-foreground'
                    />
                  )}
                </div>
                {handle ? (
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <Button
                          variant='ghost'
                          size='icon-xs'
                          data-unlink-ticket={ticket.id}
                          aria-label={t('tasks.links.unlink', { number })}
                          aria-disabled={unlinking !== null || undefined}
                          // Over the link that fills the row, at its top right, taking no width from the title; shown
                          // under the pointer, or while it has focus, on the row's hover shade so the words under it
                          // do not show through.
                          className={cn(
                            'absolute top-1.5 right-1 z-10 bg-hover text-muted-foreground opacity-0 transition-opacity group-hover/ticket:opacity-100 focus-visible:opacity-100',
                            unlinking === ticket.id && 'opacity-100',
                          )}
                          onClick={() => {
                            if (!unlinking) setConfirming(index);
                          }}
                        />
                      }
                    >
                      {unlinking === ticket.id ? <Spinner /> : <XIcon />}
                    </TooltipTrigger>
                    <TooltipContent>
                      {t('tasks.links.unlink', { number })}
                    </TooltipContent>
                  </Tooltip>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      <UnlinkConfirm
        title={
          confirming !== null && tickets[confirming]
            ? t('tasks.links.unlinkConfirm', {
                number: format.number(tickets[confirming].number),
              })
            : null
        }
        onCancel={() => setConfirming(null)}
        onConfirm={() => {
          const index = confirming;
          setConfirming(null);
          if (index !== null) void unlink(index);
        }}
      />
    </SideCard>
  );
}
