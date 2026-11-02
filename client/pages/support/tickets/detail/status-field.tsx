import { useToaster } from '@nocobase/app-client';
import { useLocale, useTranslation } from '@nocobase/i18n/client';
import {
  type LifecycleClient,
  LifecycleRequestError,
} from '@nocobase/lifecycle/react';
import { enUS, zhCN } from 'date-fns/locale';
import { type ReactElement, useMemo, useState } from 'react';

import { DatePicker } from '#components/date-picker';
import {
  PropertySelect,
  type PropertyOption,
} from '#components/property-fields';
import { Alert, AlertDescription } from '#components/ui/alert';
import { Button } from '#components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#components/ui/dialog';
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '#components/ui/field';
import { Input } from '#components/ui/input';
import { Spinner } from '#components/ui/spinner';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '#components/ui/tooltip';

import { TicketStatusBadge } from '../../badges.js';
import { RowError } from '../../inline-fields.js';
import { RequiredMark } from '../../required-mark.js';
import { useTicketFormat } from '../format.js';
import { TICKET_LIFECYCLE } from '../options.js';
import type {
  AvailableTransition,
  Blocker,
  OptionSubstatus,
  TicketDetail,
  TicketOptions,
  TicketState,
} from '../types.js';

type FireResult =
  | { readonly ok: true }
  | { readonly problems: readonly { field?: string; message: string }[] }
  | { readonly message: string };

/** The transitions people move a ticket to another status with, in button order. */
const STATE_CHANGES = ['pause', 'resume', 'complete', 'reopen'] as const;

function isSelf(transition: AvailableTransition, state: TicketState): boolean {
  return transition.to.length === 1 && transition.to[0] === state;
}

/** The transition that reaches `target` from where the ticket is, if the view offers one. */
function transitionTo(
  available: readonly AvailableTransition[],
  current: TicketState,
  target: TicketState,
): AvailableTransition | undefined {
  return target === current
    ? available.find((transition) => isSelf(transition, current))
    : available.find(
        (transition) =>
          !isSelf(transition, current) &&
          (STATE_CHANGES as readonly string[]).includes(transition.name) &&
          transition.to.includes(target),
      );
}

function useBlockerText(): (blockers: readonly Blocker[]) => string {
  const { t } = useTranslation();
  return (blockers) => {
    const code = blockers[0]?.code;
    return code === 'REOPEN_WINDOW_PASSED' || code === 'TICKET_HANDLE_DENIED'
      ? t(`tickets.lifecycle.blockers.${code}`)
      : t('tickets.lifecycle.blockers.fallback');
  };
}

/**
 * The status row of the ticket's particulars (design §3.4): the status and sub-status, edited in place among the
 * sub-statuses the lifecycle can reach now, and under it the state changes the ticket offers, each with its target's
 * default sub-status. Picking a sub-status that waits until a time asks for that time first.
 */
export function TicketStatusField({
  ticket,
  options,
  optionsError,
  onRetryOptions,
  editable,
  client,
  onChanged,
}: {
  readonly ticket: TicketDetail;
  readonly options: TicketOptions | undefined;
  readonly optionsError: boolean;
  readonly onRetryOptions: () => void;
  readonly editable: boolean;
  /** The tickets lifecycle's client; transitions go with the version the page shows (lifecycle.md §5). */
  readonly client: LifecycleClient;
  /** The transition went through, or the ticket moved on under it: read it again. */
  readonly onChanged: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const toaster = useToaster();
  const format = useTicketFormat();
  const blockerText = useBlockerText();
  const [busy, setBusy] = useState(false);
  const [scheduling, setScheduling] = useState<{
    readonly transition: AvailableTransition;
    readonly substatus: OptionSubstatus;
  } | null>(null);

  const substatuses = useMemo(
    () =>
      options
        ? (['pending', 'paused', 'done'] as const).flatMap(
            (state) => options.substatuses[state],
          )
        : [],
    [options],
  );

  /**
   * Fires a transition. From the status row and its buttons, a refusal is a toast; from the Pause until dialog
   * (`inDialog`), every failure comes back so the dialog shows it and keeps its inputs (guideline I3).
   */
  async function fire(
    transition: AvailableTransition,
    input: Record<string, string>,
    target: TicketState,
    inDialog = false,
  ): Promise<FireResult> {
    setBusy(true);
    try {
      await client.fire(TICKET_LIFECYCLE, ticket.id, transition.name, {
        input,
        expectVersion: ticket.version,
      });
      toaster.show({
        type: 'success',
        title: t('tickets.lifecycle.moved', {
          status: t(`tickets.status.${target}`),
        }),
      });
      onChanged();
      // The pressed button goes away with the old status: focus lands on the status value (guideline A6).
      requestAnimationFrame(() =>
        document.getElementById('ticket-status')?.focus(),
      );
      return { ok: true };
    } catch (error: unknown) {
      let message: string;
      // A server failure (5xx) is not a refusal: it says try again rather than "cannot do this now".
      if (error instanceof LifecycleRequestError && (error.status ?? 0) < 500) {
        if (error.reason === 'INVALID_INPUT' && error.problems.length)
          return { problems: error.problems };
        message =
          error.reason === 'CONFLICT' || error.status === 409
            ? t('support.saveError.changed')
            : error.blockers.length
              ? blockerText(error.blockers)
              : t('tickets.lifecycle.blockers.fallback');
        onChanged();
      } else message = t('support.saveError.failed');
      if (inDialog) return { message };
      toaster.show({ type: 'error', title: message });
      return { message };
    } finally {
      setBusy(false);
    }
  }

  const selectOptions: PropertyOption[] = substatuses.map((item) => {
    const transition = transitionTo(
      ticket.available,
      ticket.status,
      item.status,
    );
    const reachable = transition?.allowed === true;
    return {
      value: item.id,
      label: format.substatusName(item),
      group: t(`tickets.status.${item.status}`),
      disabled: !reachable,
      note:
        transition && !transition.allowed
          ? blockerText(transition.blockers)
          : undefined,
    };
  });
  const current = ticket.substatus;
  if (current && !selectOptions.some((option) => option.value === current.id))
    selectOptions.unshift({
      value: current.id,
      label: format.substatusName(current),
      group: t(`tickets.status.${ticket.status}`),
    });

  const stateChanges = STATE_CHANGES.flatMap((name) => {
    const transition = ticket.available.find((item) => item.name === name);
    return transition && !isSelf(transition, ticket.status) ? [transition] : [];
  });

  return (
    <div className='flex flex-col gap-2'>
      <PropertySelect
        id='ticket-status'
        aria-label={t('tickets.fields.status')}
        options={selectOptions}
        value={current?.id ?? null}
        disabled={!editable || busy || !options}
        renderValue={() => (
          <span className='flex min-w-0 flex-wrap items-center gap-1.5'>
            <TicketStatusBadge
              status={ticket.status}
              substatus={current}
              wrap
            />
            {ticket.pausedUntil ? (
              <span className='text-xs text-muted-foreground'>
                {t('tickets.pausedUntilShort', {
                  time: format.dateTime(ticket.pausedUntil),
                })}
              </span>
            ) : null}
          </span>
        )}
        onChange={(value) => {
          const item = substatuses.find((entry) => entry.id === value);
          if (!item) return;
          const transition = transitionTo(
            ticket.available,
            ticket.status,
            item.status,
          );
          if (!transition?.allowed) return;
          if (item.needsPausedUntil)
            setScheduling({ transition, substatus: item });
          else void fire(transition, { substatusId: item.id }, item.status);
        }}
      />
      {optionsError ? (
        <div className='flex flex-wrap items-center gap-2'>
          <RowError message={t('tickets.options.failed')} />
          <Button variant='outline' size='sm' onClick={onRetryOptions}>
            {t('status.retry')}
          </Button>
        </div>
      ) : null}
      {editable && stateChanges.length > 0 ? (
        <div className='flex flex-wrap gap-2'>
          {stateChanges.map((transition) => {
            const target = (transition.to[0] ?? ticket.status) as TicketState;
            const button = (
              <Button
                variant='outline'
                size='sm'
                // Busy keeps the pressed button focusable (aria-disabled), so focus does not fall to the page.
                disabled={!transition.allowed}
                aria-disabled={busy || undefined}
                onClick={() => {
                  if (!busy) void fire(transition, {}, target);
                }}
              >
                {t(`tickets.transitions.${transition.name}`)}
              </Button>
            );
            return transition.allowed ? (
              <span key={transition.name}>{button}</span>
            ) : (
              <Tooltip key={transition.name}>
                <TooltipTrigger render={<span tabIndex={0} />}>
                  {button}
                </TooltipTrigger>
                <TooltipContent>
                  {blockerText(transition.blockers)}
                </TooltipContent>
              </Tooltip>
            );
          })}
          {busy ? (
            <Spinner className='self-center text-muted-foreground' />
          ) : null}
        </div>
      ) : null}
      {ticket.status === 'done' && ticket.reopenUntil ? (
        <p className='text-xs text-muted-foreground'>
          {t('tickets.lifecycle.reopenUntil', {
            time: format.dateTime(ticket.reopenUntil),
          })}
        </p>
      ) : null}
      {scheduling ? (
        <PauseUntilDialog
          substatusName={format.substatusName(scheduling.substatus)}
          onCancel={() => setScheduling(null)}
          onConfirm={async (until) => {
            const result = await fire(
              scheduling.transition,
              { substatusId: scheduling.substatus.id, pausedUntil: until },
              scheduling.substatus.status,
              true,
            );
            if ('ok' in result) setScheduling(null);
            return result;
          }}
        />
      ) : null}
    </div>
  );
}

/** Asks when a ticket paused until a time wakes (design §3.4): a future date and time, both required. */
function PauseUntilDialog({
  substatusName,
  onCancel,
  onConfirm,
}: {
  readonly substatusName: string;
  readonly onCancel: () => void;
  readonly onConfirm: (until: string) => Promise<FireResult>;
}): ReactElement {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const [date, setDate] = useState<Date>();
  const [time, setTime] = useState('09:00');
  const [error, setError] = useState<string>();
  const [failure, setFailure] = useState<string>();
  const [submitting, setSubmitting] = useState(false);
  const dateLocale = locale.startsWith('zh') ? zhCN : enUS;

  async function submit(): Promise<void> {
    if (!date || !/^\d{2}:\d{2}$/u.test(time)) {
      setError(t('tickets.lifecycle.pausedUntilRequired'));
      return;
    }
    const [hours, minutes] = time.split(':').map(Number);
    const until = new Date(date);
    until.setHours(hours ?? 0, minutes ?? 0, 0, 0);
    if (until.getTime() <= Date.now()) {
      setError(t('tickets.lifecycle.pausedUntilPast'));
      return;
    }
    setError(undefined);
    setFailure(undefined);
    setSubmitting(true);
    try {
      const result = await onConfirm(until.toISOString());
      if ('problems' in result) {
        // The server names the field it refused; anything else is the date and time not being acceptable.
        const field = result.problems[0]?.field ?? '';
        if (field.includes('substatus'))
          setFailure(t('tickets.lifecycle.blockers.fallback'));
        else setError(t('tickets.lifecycle.pausedUntilPast'));
      } else if ('message' in result) setFailure(result.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !submitting) onCancel();
      }}
    >
      <DialogContent className='sm:max-w-md'>
        <DialogHeader>
          <DialogTitle>
            {t('tickets.lifecycle.pausedUntilTitle')} · {substatusName}
          </DialogTitle>
        </DialogHeader>
        <form
          id='ticket-pause-until'
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <FieldGroup>
            {failure ? (
              <Alert variant='destructive'>
                <AlertDescription>{failure}</AlertDescription>
              </Alert>
            ) : null}
            <div className='grid gap-4 sm:grid-cols-[minmax(0,1fr)_8rem]'>
              <Field data-invalid={error ? true : undefined}>
                <FieldLabel htmlFor='ticket-pause-until-date'>
                  {t('tickets.lifecycle.pausedUntilDate')}
                  <RequiredMark />
                </FieldLabel>
                <DatePicker
                  id='ticket-pause-until-date'
                  value={date}
                  locale={dateLocale}
                  onChange={setDate}
                  className='w-full'
                />
              </Field>
              <Field data-invalid={error ? true : undefined}>
                <FieldLabel htmlFor='ticket-pause-until-time'>
                  {t('tickets.lifecycle.pausedUntilTime')}
                  <RequiredMark />
                </FieldLabel>
                <Input
                  id='ticket-pause-until-time'
                  type='time'
                  value={time}
                  onChange={(event) => setTime(event.target.value)}
                  aria-invalid={error ? true : undefined}
                />
              </Field>
            </div>
            {error ? <FieldError>{error}</FieldError> : null}
          </FieldGroup>
        </form>
        <DialogFooter>
          <Button
            type='button'
            variant='outline'
            disabled={submitting}
            onClick={onCancel}
          >
            {t('actions.cancel')}
          </Button>
          <Button type='submit' form='ticket-pause-until' disabled={submitting}>
            {submitting ? <Spinner data-icon='inline-start' /> : null}
            {t('tickets.lifecycle.pauseConfirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
