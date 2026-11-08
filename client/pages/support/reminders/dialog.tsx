import { useApiClient, useToaster } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useEffect, useRef, useState } from 'react';
import { useOutletContext } from 'react-router';

import { RouteDialog } from '#components/route-dialog';
import { SessionExpiredAlert } from '#components/session-expired-alert';
import { Alert, AlertDescription } from '#components/ui/alert';
import { Button } from '#components/ui/button';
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
import { Spinner } from '#components/ui/spinner';
import { Switch } from '#components/ui/switch';
import { useRouteOverlay } from '#components/use-route-overlay';
import { useListData } from '#hooks/use-list-data';

import {
  changedRecord,
  isUncertain,
  statusOf,
  violatedFields,
} from '../errors.js';
import { LoadError } from '../load-error.js';
import { FormSkeleton } from '../skeletons.js';
import { DiscardDialog } from '../tickets/discard-dialog.js';
import { useDiscardGuard } from '../tickets/use-discard-guard.js';
import { wholeNumber } from '../workflows/numbers.js';

const FORM_ID = 'reminder-settings-form';
const PATH = 'supportSettings/reminders';

interface ReminderValues {
  readonly serviceExpiringDays: number;
  readonly slaRemindersEnabled: boolean;
  readonly taskDueSoonEnabled: boolean;
  readonly taskDueSoonHours: number;
}

interface ReminderRecord {
  readonly key: 'reminders';
  readonly values: ReminderValues;
  readonly version: number;
}

interface Draft {
  readonly serviceExpiringDays: string;
  readonly slaRemindersEnabled: boolean;
  readonly taskDueSoonEnabled: boolean;
  readonly taskDueSoonHours: string;
}

type Problem =
  'changed' | 'unknown' | 'notSaved' | 'session' | 'forbidden' | 'invalid';

function draftOf(values: ReminderValues): Draft {
  return {
    serviceExpiringDays: String(values.serviceExpiringDays),
    slaRemindersEnabled: values.slaRemindersEnabled,
    taskDueSoonEnabled: values.taskDueSoonEnabled,
    taskDueSoonHours: String(values.taskDueSoonHours),
  };
}

function sameDraft(a: Draft, b: Draft): boolean {
  return (
    wholeNumber(a.serviceExpiringDays) === wholeNumber(b.serviceExpiringDays) &&
    a.slaRemindersEnabled === b.slaRemindersEnabled &&
    a.taskDueSoonEnabled === b.taskDueSoonEnabled &&
    wholeNumber(a.taskDueSoonHours) === wholeNumber(b.taskDueSoonHours)
  );
}

/**
 * Route `/settings/notification-logs/reminders`: Edit reminder settings over the Notifications page — the service-ending window, the
 * SLA reminders and the task due reminders, one app-owned record saved whole with its version. While it saves it
 * cannot be closed; readers see the values and a single Close.
 */
export default function ReminderSettingsDialog(): ReactElement {
  const { t } = useTranslation();
  const update = useCan({
    resource: { type: 'settings', id: 'support.workflows' },
    action: 'update',
  });
  const [submitting, setSubmitting] = useState(false);
  // A save refused with 403: the form turns read-only and the footer offers only Close (design §6).
  const [forbidden, setForbidden] = useState(false);
  const submittingRef = useRef(false);
  const dirtyRef = useRef(false);
  const guard = useDiscardGuard(() => !submittingRef.current, dirtyRef);
  return (
    <RouteDialog
      title={t('workflowPresets.reminders.dialogTitle')}
      className='sm:max-w-md'
      beforeClose={guard.beforeClose}
      footer={
        <Footer editable={update.can && !forbidden} submitting={submitting} />
      }
    >
      <ReminderForm
        editable={update.can}
        onForbidden={() => setForbidden(true)}
        onSubmitting={(value) => {
          submittingRef.current = value;
          setSubmitting(value);
        }}
        onDirty={(dirty) => {
          dirtyRef.current = dirty;
        }}
      />
      <DiscardDialog
        {...guard.dialog}
        title={t('supportEdit.discardTitle')}
        description={t('supportEdit.discardDescription')}
      />
    </RouteDialog>
  );
}

function Footer({
  editable,
  submitting,
}: {
  readonly editable: boolean;
  readonly submitting: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const { close, isClosing } = useRouteOverlay();
  if (!editable)
    return (
      <Button
        type='button'
        variant='outline'
        disabled={isClosing}
        onClick={() => void close()}
      >
        {t('actions.close')}
      </Button>
    );
  return (
    <>
      <Button
        type='button'
        variant='outline'
        disabled={submitting}
        onClick={() => void close()}
      >
        {t('actions.cancel')}
      </Button>
      <Button
        type='submit'
        form={FORM_ID}
        disabled={submitting}
        focusableWhenDisabled
      >
        {submitting ? <Spinner data-icon='inline-start' /> : null}
        {submitting ? t('actions.saving') : t('actions.save')}
      </Button>
    </>
  );
}

function ReminderForm({
  editable,
  onForbidden,
  onSubmitting,
  onDirty,
}: {
  readonly editable: boolean;
  readonly onForbidden: () => void;
  readonly onSubmitting: (value: boolean) => void;
  readonly onDirty: (dirty: boolean) => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const { close } = useRouteOverlay();
  const context = useOutletContext<{ reload?: () => void } | undefined>();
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

  // The dialog opens on its first field once the values have loaded (design §10); a reader stays on Close.
  const opened = Boolean(base);
  useEffect(() => {
    if (opened && editable) daysRef.current?.focus();
  }, [opened, editable]);
  // A 403 turns the form read-only (the footer becomes Close): focus moves to the alert that says why.
  useEffect(() => {
    if (problem !== 'forbidden') return;
    // After the dialog has settled its own focus (the pressed Save left with the footer).
    const frame = requestAnimationFrame(() => forbiddenRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [problem]);

  if (request.error && !base)
    return <LoadError error={request.error} onRetry={request.reload} />;
  if (!base || !draft) return <FormSkeleton fields={4} />;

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
    // While task reminders are off the hours field is disabled: it is not checked, and an invalid value keeps the
    // saved one (valuesOf).
    const hours = wholeNumber(value.taskDueSoonHours);
    if (
      value.taskDueSoonEnabled &&
      (hours === null || hours < 1 || hours > 168)
    )
      found.taskDueSoonHours = t('workflowPresets.reminders.hoursRange');
    return found;
  }

  function valuesOf(value: Draft): ReminderValues {
    const hours = wholeNumber(value.taskDueSoonHours);
    return {
      serviceExpiringDays: wholeNumber(value.serviceExpiringDays) ?? 0,
      slaRemindersEnabled: value.slaRemindersEnabled,
      taskDueSoonEnabled: value.taskDueSoonEnabled,
      taskDueSoonHours:
        hours !== null && hours >= 1 && hours <= 168
          ? hours
          : (base?.values.taskDueSoonHours ?? 24),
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
    onDirty(false);
    toaster.show({
      type: 'success',
      title: t('workflowPresets.reminders.saved'),
    });
    context?.reload?.();
    void close();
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
      else if (status === 403) {
        setProblem('forbidden');
        onForbidden();
      } else if (isUncertain(failure)) setProblem('unknown');
      else setProblem('unknown');
    } finally {
      onSubmitting(false);
    }
  }

  return (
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
        <Field data-invalid={errors.serviceExpiringDays ? true : undefined}>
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
              <InputGroupText>{t('workflows.params.unit')}</InputGroupText>
            </InputGroupAddon>
          </InputGroup>
          <FieldDescription>
            {t('workflowPresets.reminders.serviceDaysHint')}
          </FieldDescription>
          {errors.serviceExpiringDays ? (
            <FieldError>{errors.serviceExpiringDays}</FieldError>
          ) : null}
        </Field>
        <Field orientation='horizontal'>
          <Switch
            id='reminders-sla'
            checked={draft.slaRemindersEnabled}
            disabled={readOnly}
            aria-describedby='reminders-sla-hint'
            onCheckedChange={(next: boolean) =>
              change({ slaRemindersEnabled: next })
            }
          />
          <div className='flex flex-col gap-0.5'>
            <FieldLabel htmlFor='reminders-sla'>
              {t('workflowPresets.reminders.sla')}
            </FieldLabel>
            <FieldDescription id='reminders-sla-hint'>
              {t('workflowPresets.reminders.slaHint')}
            </FieldDescription>
          </div>
        </Field>
        <Field orientation='horizontal'>
          <Switch
            id='reminders-task'
            checked={draft.taskDueSoonEnabled}
            disabled={readOnly}
            aria-describedby='reminders-task-hint'
            onCheckedChange={(next: boolean) =>
              change({ taskDueSoonEnabled: next })
            }
          />
          <div className='flex flex-col gap-0.5'>
            <FieldLabel htmlFor='reminders-task'>
              {t('workflowPresets.reminders.taskDue')}
            </FieldLabel>
            <FieldDescription id='reminders-task-hint'>
              {t('workflowPresets.reminders.taskDueHint')}
            </FieldDescription>
          </div>
        </Field>
        <Field data-invalid={errors.taskDueSoonHours ? true : undefined}>
          <FieldLabel htmlFor='reminders-task-hours'>
            {t('workflowPresets.reminders.taskHours')}
          </FieldLabel>
          <InputGroup className='sm:w-40'>
            <InputGroupInput
              ref={hoursRef}
              id='reminders-task-hours'
              inputMode='numeric'
              value={draft.taskDueSoonHours}
              disabled={readOnly || !draft.taskDueSoonEnabled}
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
          {errors.taskDueSoonHours ? (
            <FieldError>{errors.taskDueSoonHours}</FieldError>
          ) : null}
        </Field>
        <p className='text-sm text-muted-foreground'>
          {t('workflowPresets.reminders.timing')}
        </p>
      </FieldGroup>
    </form>
  );
}
