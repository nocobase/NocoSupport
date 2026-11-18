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
import { Textarea } from '#components/ui/textarea';

import { RowError } from '../../inline-fields.js';
import { RequiredMark } from '../../required-mark.js';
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
 * The status row of the ticket's particulars: its sub-status, edited in place among one list of every sub-status, each
 * with its icon. Those the lifecycle cannot reach now are disabled and say why. Picking one under another status moves
 * the ticket there, and a sub-status that waits until a time asks for that time first.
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

  return (
    <div className='flex flex-col gap-2'>
      <PropertySelect
        id='ticket-status'
        openOnClick
        aria-label={t('tickets.fields.status')}
        options={selectOptions}
        value={current?.id ?? null}
        disabled={!editable || busy || !options}
        renderValue={() => (
          <span className='flex min-w-0 flex-wrap items-center gap-1.5'>
            <span className='flex min-w-0 items-center gap-1.5'>
              <SubstatusIcon
                status={ticket.status}
                substatusKey={current?.key}
              />
              <span className='truncate'>
                {current
                  ? format.substatusName(current)
                  : t(`tickets.status.${ticket.status}`)}
              </span>
            </span>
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
          else void fire(transition, { substatusId: item.id }, item);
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
      {ticket.status === 'done' &&
      !ticket.mergedIntoId &&
      ticket.reopenUntil ? (
        <p className='text-xs text-muted-foreground'>
          {t('tickets.lifecycle.reopenUntil', {
            time: format.dateTime(ticket.reopenUntil),
          })}
        </p>
      ) : null}
      {scheduling ? (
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
      ) : null}
    </div>
  );
}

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
