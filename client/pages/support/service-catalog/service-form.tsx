import { zodResolver } from '@hookform/resolvers/zod';
import { useApiClient, useToaster } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useEffect, useMemo, useRef } from 'react';
import { Controller, type FieldPath, useForm, useWatch } from 'react-hook-form';

import { FeedbackForm } from '#components/feedback-form';
import { SessionExpiredAlert } from '#components/session-expired-alert';
import { Button } from '#components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '#components/ui/card';
import { Checkbox } from '#components/ui/checkbox';
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from '#components/ui/combobox';
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSeparator,
  FieldSet,
} from '#components/ui/field';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from '#components/ui/input-group';
import { Input } from '#components/ui/input';
import { RadioGroup, RadioGroupItem } from '#components/ui/radio-group';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#components/ui/select';
import { Switch } from '#components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#components/ui/table';
import { Textarea } from '#components/ui/textarea';

import {
  changedRecord,
  reasonOf,
  statusOf,
  violatedFields,
} from '../errors.js';
import { RequiredMark } from '../required-mark.js';
import type { Service } from '../types.js';
import { UnknownOutcome } from '../unknown-outcome.js';
import {
  type OriginalAttempt,
  recordedSince,
  usePendingOutcome,
} from '../use-pending-outcome.js';
import { PRIORITIES, TARGET_KINDS, WEEKDAYS } from '../values.js';
import {
  DURATION_UNITS,
  formFieldOf,
  serviceBody,
  serviceDefaults,
  type ServiceFormValues,
  serviceSchema,
  timeZones,
} from './form-model.js';
import { useServiceFormat } from './use-service-format.js';

/** The form's id, for the Save button the drawer's footer holds outside it. */

/** What a save sends: the body, with the version it was read at when it edits. */
type ServiceInput = ReturnType<typeof serviceBody> & {
  readonly version?: number;
};
const SELECT_CONTENT =
  'w-auto max-w-[min(var(--container-sm),var(--available-width))] min-w-(--anchor-width) [&_[data-slot=select-item]>:first-child]:whitespace-normal';

/** The server's field reasons, by the message each shows under its field. */
const REASON_FIELDS: Readonly<Record<string, string>> = {
  WORK_DAYS_REQUIRED: 'workDays',
  DAY_START_REQUIRED: 'dayStart',
  DAY_END_REQUIRED: 'dayEnd',
  DAY_END_BEFORE_START: 'dayEnd',
  TIMEZONE_INVALID: 'timezone',
  SERVICE_NAME_TAKEN: 'name',
  DEFAULT_MUST_BE_ENABLED: 'enabled',
};

export interface ServiceFormProps {
  /** The form's element id, unique on the page: its fields' ids and the Save button outside it derive from it. */
  readonly formId: string;
  /** The service just read; omitted for a new one. */
  readonly service: Service | undefined;
  /** Without `update`, every control is disabled and there is no Save (design §2). */
  readonly readOnly: boolean;
  readonly onDirtyChange: (dirty: boolean) => void;
  /** Reports a save in progress, for the buttons outside the form. */
  readonly onSubmittingChange: (submitting: boolean) => void;
  /** "Load the latest version" after a conflict: the catalog reads the service again. */
  readonly onReload: () => void;
  readonly onNotFound: () => void;
  readonly onSaved: (service: Service) => void;
}

export function ServiceForm({
  formId: FORM_ID,
  service,
  readOnly,
  onDirtyChange,
  onSubmittingChange,
  onReload,
  onNotFound,
  onSaved,
}: ServiceFormProps): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const format = useServiceFormat();
  const { session } = useAuthentication();
  const outcome = usePendingOutcome<ServiceInput>(
    `${session?.user.id}:support:${FORM_ID}:${service?.id ?? 'new'}`,
  );
  const { submission } = outcome;
  const entryRef = useRef(false);
  // The service a check found saved: handed on as a saved one once the operation is released.
  const foundRef = useRef<Service | undefined>(undefined);
  const zones = useMemo(() => timeZones(), []);

  const schema = useMemo(
    () =>
      serviceSchema({
        nameRequired: t('services.form.nameRequired'),
        nameTooLong: t('support.tooLong', { max: 64 }),
        descriptionTooLong: t('support.tooLong', { max: 255 }),
        sortInvalid: t('services.form.sortInvalid'),
        warnInvalid: t('services.form.warnInvalid'),
        workDaysRequired: t('services.form.workDaysRequired'),
        dayStartRequired: t('services.form.dayStartRequired'),
        dayEndRequired: t('services.form.dayEndRequired'),
        dayEndBeforeStart: t('services.form.dayEndBeforeStart'),
        timezoneInvalid: t('services.form.timezoneInvalid'),
        targetInvalid: t('services.form.targetInvalid'),
        targetTooLong: t('services.form.targetTooLong'),
      }),
    [t],
  );
  const form = useForm({
    shouldFocusError: false,
    resolver: zodResolver(schema),
    defaultValues: serviceDefaults(service),
  });
  const { isDirty } = form.formState;
  useEffect(() => {
    onDirtyChange(isDirty);
  }, [isDirty, onDirtyChange]);

  const hoursMode = useWatch({ control: form.control, name: 'hoursMode' });
  const isDefault = useWatch({ control: form.control, name: 'isDefault' });
  // A service saved as the default stays one until another takes over (design §2).
  const defaultLocked = service?.isDefault === true;

  const fieldMessage = (reason: string): string => {
    switch (reason) {
      case 'WORK_DAYS_REQUIRED':
        return t('services.form.workDaysRequired');
      case 'DAY_START_REQUIRED':
        return t('services.form.dayStartRequired');
      case 'DAY_END_REQUIRED':
        return t('services.form.dayEndRequired');
      case 'DAY_END_BEFORE_START':
        return t('services.form.dayEndBeforeStart');
      case 'TIMEZONE_INVALID':
        return t('services.form.timezoneInvalid');
      case 'SERVICE_NAME_TAKEN':
        return t('services.form.nameTaken');
      case 'DEFAULT_MUST_BE_ENABLED':
        return t('services.defaultMustBeEnabled');
      default:
        return t('services.form.invalid');
    }
  };

  const validatedSubmit = form.handleSubmit(async (values) => {
    const body = serviceBody(values);
    await send(service ? { ...body, version: service.version } : body);
  });

  async function send(json: ServiceInput): Promise<void> {
    let saved: Service;
    try {
      const result = await outcome.run(json, (key) =>
        service
          ? api.request<{ data: Service }>({
              path: `services/${encodeURIComponent(service.id)}`,
              method: 'PATCH',
              headers: { 'Idempotency-Key': key },
              json,
            })
          : api.request<{ data: Service }>({
              path: 'services',
              method: 'POST',
              headers: { 'Idempotency-Key': key },
              json,
            }),
      );
      if (!result) return;
      saved = result.data;
    } catch (error: unknown) {
      const reason = reasonOf(error) ?? '';
      const field = REASON_FIELDS[reason];
      if (changedRecord<Service>(error) || reason === 'RECORD_CHANGED') {
        form.setError('root', { type: 'changed' });
      } else if (field) {
        form.setError(field as FieldPath<ServiceFormValues>, {
          message: fieldMessage(reason),
        });
      } else if (reason === 'DEFAULT_SERVICE_REQUIRED') {
        form.setError('root', {
          message: t('services.form.defaultRequired'),
        });
      } else if (service && statusOf(error) === 404) {
        onNotFound();
      } else if (statusOf(error) === 401) {
        form.setError('root', { type: 'sessionExpired' });
      } else if (violatedFields(error).length > 0) {
        for (const path of violatedFields(error))
          form.setError(formFieldOf(path) as FieldPath<ServiceFormValues>, {
            message: t('services.form.invalid'),
          });
      } else {
        form.setError('root', {
          type: statusOf(error) === 403 ? 'forbidden' : 'failed',
          message:
            statusOf(error) === 403
              ? t('support.saveError.forbidden')
              : t('services.form.saveFailed'),
        });
      }
      return;
    }
    toaster.show({
      type: 'success',
      title: t('services.saved', { name: saved.name }),
    });
    onSaved(saved);
  }

  /** `input` repeats a save whose result is unknown, exactly as it was sent (same operation key). */
  async function resend(input: ServiceInput): Promise<void> {
    if (entryRef.current) return;
    entryRef.current = true;
    form.clearErrors('root');
    try {
      await send(input);
    } finally {
      entryRef.current = false;
    }
  }

  /**
   * The service as the server has it: a new one with this name, or this one at a later version, changed since the
   * attempt started.
   */
  async function check(
    original: OriginalAttempt<ServiceInput> | undefined,
  ): Promise<'found' | 'notFound'> {
    if (!original) {
      if (service) onReload();
      return 'notFound';
    }
    const { input } = original;
    let match: Service | undefined;
    if (service) {
      const { data } = await api.request<{ data: Service }>({
        path: `services/${encodeURIComponent(service.id)}`,
      });
      if (
        input.version !== undefined &&
        data.version > input.version &&
        recordedSince(data.updatedAt, original)
      )
        match = data;
    } else {
      const { data } = await api.request<{ data: Service[] }>({
        path: 'services',
        query: { q: input.name },
      });
      match = data.find(
        (item) =>
          item.name === input.name && recordedSince(item.updatedAt, original),
      );
    }
    if (!match) return 'notFound';
    foundRef.current = match;
    return 'found';
  }

  const onSubmit = async (
    event: React.FormEvent<HTMLFormElement>,
  ): Promise<void> => {
    event.preventDefault();
    if (readOnly || entryRef.current) return;
    entryRef.current = true;
    try {
      await validatedSubmit(event);
    } finally {
      entryRef.current = false;
    }
  };

  const submitting = form.formState.isSubmitting || submission.submitting;
  useEffect(
    () => onSubmittingChange(submitting),
    [onSubmittingChange, submitting],
  );
  // While the result is unknown, the explanation above the form says it instead of the generic failure.
  const rootError =
    outcome.unknown && form.formState.errors.root?.type === 'failed'
      ? undefined
      : form.formState.errors.root;
  const rootContent =
    rootError?.type === 'sessionExpired' ? (
      <SessionExpiredAlert inline />
    ) : rootError?.type === 'changed' ? (
      <>
        <span>{t('services.form.changed')}</span>
        <Button type='button' variant='outline' size='sm' onClick={onReload}>
          {t('services.form.loadLatest')}
        </Button>
      </>
    ) : (
      rootError?.message
    );

  return (
    <FeedbackForm
      id={FORM_ID}
      noValidate
      submitting={submitting}
      validationErrors={form.formState.errors}
      error={rootError}
      errorContent={rootContent}
      onSubmit={(event) => onSubmit(event)}
      className='flex flex-col gap-6'
    >
      <UnknownOutcome
        outcome={outcome}
        onResend={(input) => void resend(input)}
        check={check}
        onReleased={(result) => {
          const found = foundRef.current;
          foundRef.current = undefined;
          if (result === 'committed' && found) onSaved(found);
        }}
      />
      <Card>
        <CardHeader>
          <CardTitle>{t('services.sections.basics')}</CardTitle>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <Controller
              control={form.control}
              name='name'
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor={`${FORM_ID}-name`}>
                    {t('services.fields.name')}
                    <RequiredMark />
                  </FieldLabel>
                  <Input
                    {...field}
                    id={`${FORM_ID}-name`}
                    autoComplete='off'
                    disabled={readOnly}
                    aria-required='true'
                    aria-invalid={fieldState.invalid}
                  />
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
            <Controller
              control={form.control}
              name='description'
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor={`${FORM_ID}-description`}>
                    {t('services.fields.description')}
                  </FieldLabel>
                  <Textarea
                    {...field}
                    id={`${FORM_ID}-description`}
                    rows={2}
                    disabled={readOnly}
                    aria-invalid={fieldState.invalid}
                  />
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
            <Controller
              control={form.control}
              name='sort'
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor={`${FORM_ID}-sort`}>
                    {t('services.fields.sort')}
                    <RequiredMark />
                  </FieldLabel>
                  <Input
                    {...field}
                    id={`${FORM_ID}-sort`}
                    type='number'
                    inputMode='numeric'
                    step={1}
                    className='w-32'
                    disabled={readOnly}
                    aria-required='true'
                    aria-invalid={fieldState.invalid}
                  />
                  <FieldDescription>
                    {t('services.fields.sortHint')}
                  </FieldDescription>
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
            <Controller
              control={form.control}
              name='enabled'
              render={({ field, fieldState }) => (
                <Field
                  orientation='horizontal'
                  data-invalid={fieldState.invalid}
                >
                  <Switch
                    ref={field.ref}
                    id={`${FORM_ID}-enabled`}
                    data-field-path='enabled'
                    // The default service is always enabled (design §3).
                    checked={isDefault ? true : field.value}
                    disabled={readOnly || isDefault}
                    onCheckedChange={(checked: boolean) =>
                      field.onChange(checked)
                    }
                    onBlur={field.onBlur}
                    aria-invalid={fieldState.invalid}
                  />
                  <FieldContent>
                    <FieldLabel htmlFor={`${FORM_ID}-enabled`}>
                      {t('services.fields.enabled')}
                    </FieldLabel>
                    {isDefault ? (
                      <FieldDescription>
                        {t('services.defaultMustBeEnabled')}
                      </FieldDescription>
                    ) : null}
                    <FieldError errors={[fieldState.error]} />
                  </FieldContent>
                </Field>
              )}
            />
            <Controller
              control={form.control}
              name='isDefault'
              render={({ field }) => (
                <Field orientation='horizontal'>
                  <Switch
                    ref={field.ref}
                    id={`${FORM_ID}-default`}
                    checked={field.value}
                    disabled={readOnly || defaultLocked}
                    onCheckedChange={(checked: boolean) =>
                      field.onChange(checked)
                    }
                    onBlur={field.onBlur}
                  />
                  <FieldContent>
                    <FieldLabel htmlFor={`${FORM_ID}-default`}>
                      {t('services.setDefault')}
                    </FieldLabel>
                    <FieldDescription>
                      {t('services.defaultHint')}
                    </FieldDescription>
                  </FieldContent>
                </Field>
              )}
            />
          </FieldGroup>
        </CardContent>
      </Card>

      {/* Everything the SLA clock follows, in one section: when it runs, the targets, and when to warn. */}
      <Card>
        <CardHeader>
          <CardTitle>{t('services.sections.sla')}</CardTitle>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <Controller
              control={form.control}
              name='hoursMode'
              render={({ field }) => (
                <FieldSet>
                  <FieldLegend variant='label'>
                    {t('services.fields.hoursMode')}
                  </FieldLegend>
                  <RadioGroup
                    value={field.value}
                    onValueChange={field.onChange}
                    disabled={readOnly}
                    className='flex flex-wrap gap-6'
                  >
                    <Field orientation='horizontal'>
                      <RadioGroupItem
                        value='always'
                        id={`${FORM_ID}-hours-always`}
                      />
                      <FieldLabel htmlFor={`${FORM_ID}-hours-always`}>
                        {t('services.hours.always')}
                      </FieldLabel>
                    </Field>
                    <Field orientation='horizontal'>
                      <RadioGroupItem
                        value='custom'
                        id={`${FORM_ID}-hours-custom`}
                      />
                      <FieldLabel htmlFor={`${FORM_ID}-hours-custom`}>
                        {t('services.hours.custom')}
                      </FieldLabel>
                    </Field>
                  </RadioGroup>
                </FieldSet>
              )}
            />
            {hoursMode === 'custom' ? (
              <>
                <Controller
                  control={form.control}
                  name='workDays'
                  render={({ field, fieldState }) => (
                    <FieldSet data-invalid={fieldState.invalid}>
                      <FieldLegend variant='label'>
                        {t('services.fields.workDays')}
                        <RequiredMark />
                      </FieldLegend>
                      <FieldGroup
                        data-slot='checkbox-group'
                        className='flex flex-row flex-wrap gap-4'
                      >
                        {WEEKDAYS.map((day, index) => (
                          <Field
                            key={day}
                            orientation='horizontal'
                            data-invalid={fieldState.invalid}
                            className='w-auto'
                          >
                            <Checkbox
                              ref={index === 0 ? field.ref : undefined}
                              id={`${FORM_ID}-day-${day}`}
                              // The group's error is the first day's: the form focuses it and reads the
                              // group's FieldError rather than adding one beside it.
                              data-field-path={
                                index === 0 ? 'workDays' : undefined
                              }
                              aria-describedby={
                                index === 0 && fieldState.error
                                  ? `${FORM_ID}-work-days-error`
                                  : undefined
                              }
                              checked={field.value.includes(day)}
                              disabled={readOnly}
                              aria-invalid={fieldState.invalid}
                              onCheckedChange={(checked: boolean) =>
                                field.onChange(
                                  WEEKDAYS.filter((item) =>
                                    item === day
                                      ? checked
                                      : field.value.includes(item),
                                  ),
                                )
                              }
                            />
                            <FieldLabel htmlFor={`${FORM_ID}-day-${day}`}>
                              {format.weekday(day)}
                            </FieldLabel>
                          </Field>
                        ))}
                      </FieldGroup>
                      <FieldError
                        id={`${FORM_ID}-work-days-error`}
                        errors={[fieldState.error]}
                      />
                    </FieldSet>
                  )}
                />
                <div className='grid gap-4 sm:grid-cols-[8rem_8rem_minmax(0,1fr)]'>
                  <Controller
                    control={form.control}
                    name='dayStart'
                    render={({ field, fieldState }) => (
                      <Field data-invalid={fieldState.invalid}>
                        <FieldLabel htmlFor={`${FORM_ID}-day-start`}>
                          {t('services.fields.dayStart')}
                          <RequiredMark />
                        </FieldLabel>
                        <Input
                          {...field}
                          id={`${FORM_ID}-day-start`}
                          type='time'
                          disabled={readOnly}
                          aria-invalid={fieldState.invalid}
                        />
                        <FieldError errors={[fieldState.error]} />
                      </Field>
                    )}
                  />
                  <Controller
                    control={form.control}
                    name='dayEnd'
                    render={({ field, fieldState }) => (
                      <Field data-invalid={fieldState.invalid}>
                        <FieldLabel htmlFor={`${FORM_ID}-day-end`}>
                          {t('services.fields.dayEnd')}
                          <RequiredMark />
                        </FieldLabel>
                        <Input
                          {...field}
                          id={`${FORM_ID}-day-end`}
                          type='time'
                          disabled={readOnly}
                          aria-invalid={fieldState.invalid}
                        />
                        <FieldError errors={[fieldState.error]} />
                      </Field>
                    )}
                  />
                  <Controller
                    control={form.control}
                    name='timezone'
                    render={({ field, fieldState }) => (
                      <Field data-invalid={fieldState.invalid}>
                        <FieldLabel htmlFor={`${FORM_ID}-timezone`}>
                          {t('services.fields.timezone')}
                          <RequiredMark />
                        </FieldLabel>
                        <Combobox
                          items={zones}
                          value={field.value || null}
                          disabled={readOnly}
                          onValueChange={(zone: string | null) =>
                            field.onChange(zone ?? '')
                          }
                        >
                          <ComboboxInput
                            id={`${FORM_ID}-timezone`}
                            data-field-path='timezone'
                            className='w-full'
                            placeholder={t(
                              'services.fields.timezonePlaceholder',
                            )}
                            aria-invalid={fieldState.invalid || undefined}
                            onBlur={field.onBlur}
                            disabled={readOnly}
                          />
                          <ComboboxContent>
                            <ComboboxEmpty>
                              {t('support.picker.empty')}
                            </ComboboxEmpty>
                            <ComboboxList>
                              {(zone: string) => (
                                <ComboboxItem key={zone} value={zone}>
                                  {zone}
                                </ComboboxItem>
                              )}
                            </ComboboxList>
                          </ComboboxContent>
                        </Combobox>
                        <FieldError errors={[fieldState.error]} />
                      </Field>
                    )}
                  />
                </div>
              </>
            ) : null}
            <FieldSeparator />
            {/* A fieldset is as wide as its content by default; `min-w-0` lets the table scroll inside it instead. */}
            <FieldSet className='min-w-0'>
              <FieldLegend variant='label'>
                {t('services.sections.targets')}
              </FieldLegend>
              <FieldDescription>
                {t('services.fields.targetsHint')}
              </FieldDescription>
              {/* The table scrolls sideways on a narrow screen (design §8). */}
              <Table className='min-w-xl'>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('services.fields.priority')}</TableHead>
                    {TARGET_KINDS.map((kind) => (
                      <TableHead key={kind}>
                        {t(`services.kind.${kind}`)}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {PRIORITIES.map((priority) => (
                    <TableRow key={priority}>
                      <TableCell className='font-medium'>
                        {t(`services.priority.${priority}`)}
                      </TableCell>
                      {TARGET_KINDS.map((kind) => {
                        const names = {
                          priority: t(`services.priority.${priority}`),
                          kind: t(`services.kind.${kind}`),
                        };
                        return (
                          <TableCell key={kind} className='align-top'>
                            <div className='flex items-start gap-1'>
                              <Controller
                                control={form.control}
                                name={`targets.${priority}.${kind}.value`}
                                render={({ field, fieldState }) => (
                                  // A Field of its own, so the form finds this error rather than adding another.
                                  <Field
                                    data-invalid={fieldState.invalid}
                                    className='w-auto gap-1'
                                  >
                                    <Input
                                      {...field}
                                      type='number'
                                      inputMode='numeric'
                                      min={1}
                                      step={1}
                                      className='w-20'
                                      disabled={readOnly}
                                      aria-label={t(
                                        'services.fields.targetValue',
                                        names,
                                      )}
                                      aria-invalid={fieldState.invalid}
                                    />
                                    <FieldError
                                      className='max-w-40 text-xs whitespace-normal'
                                      errors={[fieldState.error]}
                                    />
                                  </Field>
                                )}
                              />
                              <Controller
                                control={form.control}
                                name={`targets.${priority}.${kind}.unit`}
                                render={({ field }) => (
                                  <Select
                                    items={DURATION_UNITS.map((unit) => ({
                                      value: unit,
                                      label: t(`services.unit.${unit}`),
                                    }))}
                                    value={field.value}
                                    disabled={readOnly}
                                    onValueChange={(value: string | null) => {
                                      if (value) field.onChange(value);
                                    }}
                                  >
                                    <SelectTrigger
                                      ref={field.ref}
                                      className='w-24'
                                      aria-label={t(
                                        'services.fields.targetUnit',
                                        names,
                                      )}
                                      onBlur={field.onBlur}
                                    >
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent className={SELECT_CONTENT}>
                                      <SelectGroup>
                                        {DURATION_UNITS.map((unit) => (
                                          <SelectItem key={unit} value={unit}>
                                            {t(`services.unit.${unit}`)}
                                          </SelectItem>
                                        ))}
                                      </SelectGroup>
                                    </SelectContent>
                                  </Select>
                                )}
                              />
                            </div>
                          </TableCell>
                        );
                      })}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </FieldSet>
            <FieldSeparator />
            <Controller
              control={form.control}
              name='warnPercent'
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor={`${FORM_ID}-warn`}>
                    {t('services.fields.warnPercent')}
                    <RequiredMark />
                  </FieldLabel>
                  <InputGroup className='w-32'>
                    <InputGroupInput
                      {...field}
                      id={`${FORM_ID}-warn`}
                      type='number'
                      inputMode='numeric'
                      min={1}
                      max={99}
                      disabled={readOnly}
                      aria-required='true'
                      aria-invalid={fieldState.invalid}
                    />
                    <InputGroupAddon align='inline-end'>
                      <InputGroupText>%</InputGroupText>
                    </InputGroupAddon>
                  </InputGroup>
                  <FieldDescription>
                    {t('services.fields.warnHint')}
                  </FieldDescription>
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
          </FieldGroup>
        </CardContent>
      </Card>
    </FeedbackForm>
  );
}
