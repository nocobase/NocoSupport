import { useApiClient, useToaster } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useEffect, useRef, useState } from 'react';

import { SessionExpiredAlert } from '#components/session-expired-alert';
import { Alert, AlertDescription } from '#components/ui/alert';
import { Button } from '#components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '#components/ui/card';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '#components/ui/field';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from '#components/ui/input-group';
import { Skeleton } from '#components/ui/skeleton';
import { Spinner } from '#components/ui/spinner';
import { useListData } from '#hooks/use-list-data';

import { usePageLeave } from '../../../routing/route-leave-boundary.js';
import {
  changedRecord,
  isUncertain,
  statusOf,
  violatedFields,
} from '../errors.js';
import { LoadError } from '../load-error.js';
import { wholeNumber } from '../workflows/numbers.js';

// The automatic reminders, the Reminder rules tab of Notifications (`page.tsx`): when the team is reminded, so they
// sit between each colleague's own choices and the record of what was sent rather than among the workflows. They say
// how long ahead and carry no switch: whether a person receives a reminder is that person's choice (My notifications),
// and the SLA reminders, which follow each service's own targets, have nothing to set here. Each other preset is set
// where it acts: auto-assignment on the assignment rules page, waiting for the customer and reopening on the ticket
// workflow's diagram, the priority by impact on the channels page. They all belong to the workflow settings item,
// which the server checks.

const FORM_ID = 'reminder-settings-form';
const PATH = 'supportSettings/reminders';

interface ReminderValues {
  readonly serviceExpiringDays: number;
  readonly taskDueSoonHours: number;
}

interface ReminderRecord {
  readonly key: 'reminders';
  readonly values: ReminderValues;
  readonly version: number;
}

interface Draft {
  readonly serviceExpiringDays: string;
  readonly taskDueSoonHours: string;
}

type Problem =
  'changed' | 'unknown' | 'notSaved' | 'session' | 'forbidden' | 'invalid';

function draftOf(values: ReminderValues): Draft {
  return {
    serviceExpiringDays: String(values.serviceExpiringDays),
    taskDueSoonHours: String(values.taskDueSoonHours),
  };
}

function sameDraft(a: Draft, b: Draft): boolean {
  return (
    wholeNumber(a.serviceExpiringDays) === wholeNumber(b.serviceExpiringDays) &&
    wholeNumber(a.taskDueSoonHours) === wholeNumber(b.taskDueSoonHours)
  );
}

/**
 * The reminder rules, edited where they are read: how many days ahead a service ending is told and how many hours ahead
 * a task due, one app-owned record saved whole with its version. Save is there once something differs; a reader sees
 * the values and no way to change them. Leaving with unsaved input asks first (`usePageLeave`).
 */
export function RemindersSection(): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const update = useCan({
    resource: { type: 'settings', id: 'support.workflows' },
    action: 'update',
  });
  const editable = update.can;
  const [submitting, setSubmitting] = useState(false);
  const [dirty, setDirty] = useState(false);
  const leave = usePageLeave(dirty, submitting);
  const onDirty = setDirty;
  const onSubmitting = setSubmitting;
  const request = useListData<{ data: ReminderRecord }>(PATH);
  const [base, setBase] = useState<ReminderRecord>();
  const [draft, setDraft] = useState<Draft>();
  const [errors, setErrors] = useState<Partial<Record<keyof Draft, string>>>(
    {},
  );
  const [problem, setProblem] = useState<Problem>();
  const [latest, setLatest] = useState<ReminderRecord>();
  const daysRef = useRef<HTMLInputElement>(null);
  const hoursRef = useRef<HTMLInputElement>(null);
  const forbiddenRef = useRef<HTMLDivElement>(null);

  const loaded = request.data?.data;
  if (loaded && !base) {
    setBase(loaded);
    setDraft(draftOf(loaded.values));
  }

  // A 403 turns the form read-only and takes Save away: focus moves to the alert that says why.
  useEffect(() => {
    if (problem !== 'forbidden') return;
    const frame = requestAnimationFrame(() => forbiddenRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [problem]);

  if (request.error && !base)
    return <LoadError error={request.error} onRetry={request.reload} />;
  if (!base || !draft) return <Skeleton className='h-64 w-full rounded-xl' />;

  const readOnly = !editable || problem === 'forbidden';

  function change(next: Partial<Draft>): void {
    if (!draft || !base) return;
    const updated = { ...draft, ...next };
    setDraft(updated);
    onDirty(!sameDraft(updated, draftOf(base.values)));
    if (Object.keys(errors).length > 0) setErrors(validate(updated));
  }

  function validate(value: Draft): Partial<Record<keyof Draft, string>> {
    const found: Partial<Record<keyof Draft, string>> = {};
    const days = wholeNumber(value.serviceExpiringDays);
    if (days === null || days < 1 || days > 180)
      found.serviceExpiringDays = t('workflowPresets.reminders.daysRange');
    const hours = wholeNumber(value.taskDueSoonHours);
    if (hours === null || hours < 1 || hours > 168)
      found.taskDueSoonHours = t('workflowPresets.reminders.hoursRange');
    return found;
  }

  function valuesOf(value: Draft): ReminderValues {
    return {
      serviceExpiringDays: wholeNumber(value.serviceExpiringDays) ?? 0,
      taskDueSoonHours: wholeNumber(value.taskDueSoonHours) ?? 0,
    };
  }

  async function check(): Promise<void> {
    if (!draft) return;
    try {
      const { data } = await api.request<{ data: ReminderRecord }>({
        path: PATH,
      });
      if (sameDraft(draftOf(data.values), draft)) {
        saved(data);
        return;
      }
      setBase(data);
      setProblem('notSaved');
    } catch {
      setProblem('unknown');
    }
  }

  function saved(record: ReminderRecord): void {
    setBase(record);
    setDraft(draftOf(record.values));
    setErrors({});
    onDirty(false);
    toaster.show({
      type: 'success',
      title: t('workflowPresets.reminders.saved'),
    });
  }

  async function submit(): Promise<void> {
    if (!draft || !base || readOnly) return;
    const found = validate(draft);
    setErrors(found);
    if (found.serviceExpiringDays) {
      daysRef.current?.focus();
      return;
    }
    if (found.taskDueSoonHours) {
      hoursRef.current?.focus();
      return;
    }
    setProblem(undefined);
    onSubmitting(true);
    try {
      const { data } = await api.request<{ data: ReminderRecord }>({
        path: PATH,
        method: 'PUT',
        json: { version: base.version, values: valuesOf(draft) },
      });
      saved(data);
    } catch (failure: unknown) {
      const record = changedRecord<ReminderRecord>(failure);
      const status = statusOf(failure);
      if (record) {
        setLatest(record);
        setProblem('changed');
      } else if (status === 400) {
        const fields = violatedFields(failure);
        const named = fields.some(
          (field) =>
            field.includes('serviceExpiringDays') ||
            field.includes('taskDueSoonHours'),
        );
        // Nothing the form can point at: say so above the fields.
        if (!named) setProblem('invalid');
        setErrors({
          ...(fields.some((field) => field.includes('serviceExpiringDays'))
            ? { serviceExpiringDays: t('workflowPresets.reminders.daysRange') }
            : {}),
          ...(fields.some((field) => field.includes('taskDueSoonHours'))
            ? { taskDueSoonHours: t('workflowPresets.reminders.hoursRange') }
            : {}),
        });
      } else if (status === 401) setProblem('session');
      else if (status === 403) setProblem('forbidden');
      else if (isUncertain(failure)) setProblem('unknown');
      else setProblem('unknown');
    } finally {
      onSubmitting(false);
    }
  }

  return (
    <>
      {readOnly && problem !== 'forbidden' ? (
        <p className='text-sm text-muted-foreground'>
          {t('workflowPresets.readOnly')}
        </p>
      ) : null}
      <Card data-preset='reminders'>
        <CardHeader>
          <CardTitle>
            <h2>{t('workflowPresets.reminders.title')}</h2>
          </CardTitle>
          <CardDescription>
            {t('workflowPresets.reminders.description')}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            id={FORM_ID}
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <FieldGroup>
              {problem === 'session' ? <SessionExpiredAlert /> : null}
              {problem === 'forbidden' ? (
                <Alert
                  ref={forbiddenRef}
                  tabIndex={-1}
                  variant='destructive'
                  className='outline-none'
                >
                  <AlertDescription>
                    {t('workflowPresets.forbidden')}
                  </AlertDescription>
                </Alert>
              ) : null}
              {problem === 'invalid' ? (
                <Alert variant='destructive'>
                  <AlertDescription>
                    {t('workflows.params.invalidValues')}
                  </AlertDescription>
                </Alert>
              ) : null}
              {problem === 'changed' ? (
                <Alert variant='destructive'>
                  <AlertDescription className='flex flex-col items-start gap-2'>
                    <span>{t('workflowPresets.reminders.changed')}</span>
                    <Button
                      type='button'
                      variant='outline'
                      size='sm'
                      onClick={() => {
                        if (!latest) return;
                        setBase(latest);
                        setDraft(draftOf(latest.values));
                        setProblem(undefined);
                        onDirty(false);
                        daysRef.current?.focus();
                      }}
                    >
                      {t('workflows.params.loadLatest')}
                    </Button>
                  </AlertDescription>
                </Alert>
              ) : null}
              {problem === 'unknown' || problem === 'notSaved' ? (
                <Alert variant='destructive'>
                  <AlertDescription className='flex flex-col items-start gap-2'>
                    <span>
                      {problem === 'unknown'
                        ? t('workflowPresets.reminders.unknown')
                        : t('workflowPresets.reminders.notSavedYet')}
                    </span>
                    {problem === 'unknown' ? (
                      <Button
                        type='button'
                        variant='outline'
                        size='sm'
                        onClick={() => void check()}
                      >
                        {t('workflowPresets.reminders.check')}
                      </Button>
                    ) : null}
                  </AlertDescription>
                </Alert>
              ) : null}
              <Field
                data-invalid={errors.serviceExpiringDays ? true : undefined}
              >
                <FieldLabel htmlFor='reminders-service-days'>
                  {t('workflowPresets.reminders.serviceDays')}
                </FieldLabel>
                <InputGroup className='sm:w-40'>
                  <InputGroupInput
                    ref={daysRef}
                    id='reminders-service-days'
                    inputMode='numeric'
                    value={draft.serviceExpiringDays}
                    disabled={readOnly}
                    aria-invalid={errors.serviceExpiringDays ? true : undefined}
                    onChange={(event) =>
                      change({ serviceExpiringDays: event.target.value })
                    }
                    onBlur={(event) => {
                      const number = wholeNumber(event.target.value);
                      if (number !== null)
                        change({ serviceExpiringDays: String(number) });
                    }}
                  />
                  <InputGroupAddon align='inline-end'>
                    <InputGroupText>
                      {t('workflows.params.unit')}
                    </InputGroupText>
                  </InputGroupAddon>
                </InputGroup>
                <FieldDescription>
                  {t('workflowPresets.reminders.serviceDaysHint')}
                </FieldDescription>
                {errors.serviceExpiringDays ? (
                  <FieldError>{errors.serviceExpiringDays}</FieldError>
                ) : null}
              </Field>
              <Field data-invalid={errors.taskDueSoonHours ? true : undefined}>
                <FieldLabel htmlFor='reminders-task-hours'>
                  {t('workflowPresets.reminders.taskDue')}
                </FieldLabel>
                <InputGroup className='sm:w-40'>
                  <InputGroupInput
                    ref={hoursRef}
                    id='reminders-task-hours'
                    inputMode='numeric'
                    value={draft.taskDueSoonHours}
                    disabled={readOnly}
                    aria-invalid={errors.taskDueSoonHours ? true : undefined}
                    onChange={(event) =>
                      change({ taskDueSoonHours: event.target.value })
                    }
                    onBlur={(event) => {
                      const number = wholeNumber(event.target.value);
                      if (number !== null)
                        change({ taskDueSoonHours: String(number) });
                    }}
                  />
                  <InputGroupAddon align='inline-end'>
                    <InputGroupText>
                      {t('workflowPresets.reminders.hours')}
                    </InputGroupText>
                  </InputGroupAddon>
                </InputGroup>
                <FieldDescription>
                  {t('workflowPresets.reminders.taskDueHint')}
                </FieldDescription>
                {errors.taskDueSoonHours ? (
                  <FieldError>{errors.taskDueSoonHours}</FieldError>
                ) : null}
              </Field>
            </FieldGroup>
          </form>
        </CardContent>
        <CardFooter className='flex-wrap gap-x-3 gap-y-2'>
          {readOnly ? null : (
            <>
              <Button
                type='submit'
                size='sm'
                form={FORM_ID}
                disabled={submitting || !dirty}
                focusableWhenDisabled
              >
                {submitting ? <Spinner data-icon='inline-start' /> : null}
                {submitting ? t('actions.saving') : t('actions.save')}
              </Button>
              {dirty && !submitting ? (
                <Button
                  type='button'
                  variant='ghost'
                  size='sm'
                  onClick={() => {
                    setDraft(draftOf(base.values));
                    setErrors({});
                    setProblem(undefined);
                    onDirty(false);
                  }}
                >
                  {t('actions.cancel')}
                </Button>
              ) : null}
            </>
          )}
          <p className='text-sm text-muted-foreground'>
            {t('workflowPresets.reminders.timing')}
          </p>
        </CardFooter>
      </Card>
      {leave.dialog}
    </>
  );
}
