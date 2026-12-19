import { useToaster } from '@nocobase/app-client';
import { useLocale, useTranslation } from '@nocobase/i18n/client';
import {
  type LifecycleClient,
  LifecycleRequestError,
} from '@nocobase/lifecycle/react';
import { lazy, Suspense, type ReactElement, useMemo, useState } from 'react';

import { Skeleton } from '#components/ui/skeleton';
import type { PropertyOption } from '#components/property-fields';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#components/ui/select';
import { Spinner } from '#components/ui/spinner';
import { Textarea } from '#components/ui/textarea';

import { RequiredMark } from '../../required-mark.js';
import { cn } from 'cn';
import { useTicketFormat } from '../format.js';
import { SubstatusIcon } from '../substatus-icon.js';
import { TICKET_LIFECYCLE } from '../options.js';
import type {
  AvailableTransition,
  Blocker,
  OptionSubstatus,
  TicketDetail,
  TicketOptions,
  TicketState,
} from '../types.js';
import { useDateLocale } from '#hooks/use-date-locale';

type FireResult =
  | { readonly ok: true }
  | { readonly problems: readonly { field?: string; message: string }[] }
  | { readonly message: string };

/** The transitions people move a ticket to another lifecycle state with. */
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
    return code === 'TICKET_HANDLE_DENIED'
      ? t(`tickets.lifecycle.blockers.${code}`)
      : t('tickets.lifecycle.blockers.fallback');
  };
}

/**
 * Moving a ticket to another sub-status, shared by the status row and the phone's status button: every sub-status as
 * an option with its icon, those the lifecycle cannot reach now disabled with why; `choose` fires the transition, or
 * first asks for the time a sub-status waits until, in `dialog`, which the caller renders.
 */
function useTicketStatusChange({
  ticket,
  options,
  client,
  onChanged,
  focusId,
}: {
  readonly ticket: TicketDetail;
  readonly options: TicketOptions | undefined;
  readonly client: LifecycleClient;
  readonly onChanged: () => void;
  /** The control focus returns to once the ticket has moved. */
  readonly focusId: string;
}): {
  readonly selectOptions: PropertyOption[];
  readonly busy: boolean;
  readonly choose: (value: string | null) => void;
  readonly dialog: ReactElement | null;
} {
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
        ? (['open', 'paused', 'done'] as const).flatMap(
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
    chosen: OptionSubstatus,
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
        // The status as it was chosen ("Waiting on customer"), not the kind it belongs to ("Paused").
        title: t('tickets.lifecycle.moved', {
          status: format.substatusName(chosen),
        }),
      });
      onChanged();
      // The pressed button goes away with the old status: focus lands on the status value (guideline A6).
      requestAnimationFrame(() => document.getElementById(focusId)?.focus());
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
      icon: <SubstatusIcon status={item.status} substatusKey={item.key} />,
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
      icon: <SubstatusIcon status={ticket.status} substatusKey={current.key} />,
    });

  const choose = (value: string | null): void => {
    const item = substatuses.find((entry) => entry.id === value);
    if (!item) return;
    const transition = transitionTo(
      ticket.available,
      ticket.status,
      item.status,
    );
    if (!transition?.allowed) return;
    if (item.needsPausedUntil) setScheduling({ transition, substatus: item });
    else void fire(transition, { substatusId: item.id }, item);
  };

  const dialog = scheduling ? (
    <PauseUntilDialog
      onCancel={() => setScheduling(null)}
      onConfirm={async (until, reason) => {
        const result = await fire(
          scheduling.transition,
          {
            substatusId: scheduling.substatus.id,
            pausedUntil: until,
            ...(reason ? { pausedReason: reason } : {}),
          },
          scheduling.substatus,
          true,
        );
        if ('ok' in result) setScheduling(null);
        return result;
      }}
    />
  ) : null;

  return { selectOptions, busy, choose, dialog };
}

/**
 * The ticket's status, beside its title on every width (on a phone in the toolbar above it): its icon and name, and
 * when a postponed ticket comes back. Its list holds every sub-status with its icon; those the lifecycle cannot reach
 * now are disabled and say why, picking one under another status moves the ticket there, and a sub-status that waits
 * until a time asks for that time first. A finished ticket says under the pointer until when it can be reopened.
 */
export function TicketStatusButton({
  ticket,
  options,
  editable,
  client,
  onChanged,
  iconOnly = false,
}: {
  readonly ticket: TicketDetail;
  readonly options: TicketOptions | undefined;
  readonly editable: boolean;
  readonly client: LifecycleClient;
  readonly onChanged: () => void;
  /** Its icon alone, for a phone's crowded toolbar; the name is its accessible name and shows under the pointer. */
  readonly iconOnly?: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const { selectOptions, busy, choose, dialog } = useTicketStatusChange({
    ticket,
    options,
    client,
    onChanged,
    focusId: 'ticket-status-button',
  });
  const current = ticket.substatus;
  const name = current
    ? format.substatusName(current)
    : t(`tickets.status.${ticket.status}`);
  const until = ticket.pausedUntil
    ? t('tickets.pausedUntilShort', {
        time: format.dateTime(ticket.pausedUntil),
      })
    : null;
  const reopenUntil =
    ticket.status === 'done' && !ticket.mergedIntoId && ticket.reopenUntil
      ? t('tickets.lifecycle.reopenUntil', {
          time: format.dateTime(ticket.reopenUntil),
        })
      : undefined;
  return (
    <>
      <Select
        items={selectOptions}
        value={current?.id ?? null}
        disabled={!editable || busy || !options}
        onValueChange={(next: string | null) => {
          if (next !== null && next !== current?.id) choose(next);
        }}
      >
        <SelectTrigger
          id='ticket-status-button'
          aria-label={`${t('tickets.fields.status')}: ${[name, until].filter(Boolean).join(' ')}`}
          title={
            iconOnly
              ? [name, until, reopenUntil].filter(Boolean).join(' · ')
              : reopenUntil
          }
          // A soft pill rather than a form's field: no border and no chevron (the trigger's own `svg` child), as the
          // status it names is what it is about. As tall as the icon buttons beside it, in the line's own weight.
          className={cn(
            'max-w-60 min-w-0 gap-1 rounded-full border-transparent bg-muted px-2.5 data-[size=default]:h-7 [&_svg]:size-3.5 hover:bg-hover disabled:opacity-100 dark:bg-muted dark:hover:bg-hover [&>svg]:hidden',
            // Its icon alone: a round button as large as the others beside it.
            iconOnly &&
              'w-7 justify-center px-0 *:data-[slot=select-value]:flex-none',
          )}
        >
          <SelectValue className={iconOnly ? 'flex-none' : 'min-w-0'}>
            {() => (
              <span className='flex min-w-0 items-center gap-1.5'>
                <SubstatusIcon
                  status={ticket.status}
                  substatusKey={current?.key}
                />
                {iconOnly ? null : <span className='truncate'>{name}</span>}
                {until && !iconOnly ? (
                  <span className='truncate font-normal text-muted-foreground'>
                    {until}
                  </span>
                ) : null}
              </span>
            )}
          </SelectValue>
        </SelectTrigger>
        <SelectContent
          align='end'
          alignItemWithTrigger={false}
          className='w-auto max-w-[min(24rem,var(--available-width))]'
        >
          {selectOptions.map((item) => (
            <SelectItem
              key={item.value}
              value={item.value}
              disabled={item.disabled === true && item.value !== current?.id}
            >
              <span className='flex min-w-0 items-center gap-2'>
                <span className='flex shrink-0 text-muted-foreground [&_svg]:size-3.5'>
                  {item.icon}
                </span>
                <span className='truncate'>{item.label}</span>
                {item.note ? (
                  <span className='shrink-0 text-xs text-muted-foreground'>
                    {item.note}
                  </span>
                ) : null}
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {dialog}
    </>
  );
}

const DatePicker = lazy(async () => ({
  default: (await import('#components/date-picker')).DatePicker,
}));

/** Asks when a postponed ticket comes back, a future date and time, both required, and why, if anyone cares to say. */
function PauseUntilDialog({
  onCancel,
  onConfirm,
}: {
  readonly onCancel: () => void;
  readonly onConfirm: (until: string, reason: string) => Promise<FireResult>;
}): ReactElement {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const [date, setDate] = useState<Date>();
  const [time, setTime] = useState('09:00');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string>();
  const [failure, setFailure] = useState<string>();
  const [submitting, setSubmitting] = useState(false);
  const dateLocale = useDateLocale(locale);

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
      const result = await onConfirm(until.toISOString(), reason.trim());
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
          <DialogTitle>{t('tickets.lifecycle.pausedUntilTitle')}</DialogTitle>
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
                <Suspense fallback={<Skeleton className='h-9 w-full' />}>
                  <DatePicker
                    id='ticket-pause-until-date'
                    value={date}
                    locale={dateLocale}
                    onChange={setDate}
                    className='w-full'
                  />
                </Suspense>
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
            <Field>
              <FieldLabel htmlFor='ticket-pause-until-reason'>
                {t('tickets.lifecycle.pausedReason')}
              </FieldLabel>
              <Textarea
                id='ticket-pause-until-reason'
                value={reason}
                maxLength={500}
                rows={2}
                placeholder={t('tickets.lifecycle.pausedReasonHint')}
                onChange={(event) => setReason(event.target.value)}
              />
            </Field>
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
