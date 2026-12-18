import { zodResolver } from '@hookform/resolvers/zod';
import { useApiClient, useToaster } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useLocale, useTranslation } from '@nocobase/i18n/client';
import {
  type ReactElement,
  type Ref,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useLocation, useNavigate, useOutletContext } from 'react-router';
import { z } from 'zod';

import { FeedbackForm } from '#components/feedback-form';
import { RouteDialog } from '#components/route-dialog';
import { SessionExpiredAlert } from '#components/session-expired-alert';
import { Button } from '#components/ui/button';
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
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#components/ui/select';
import { Spinner } from '#components/ui/spinner';
import { Textarea } from '#components/ui/textarea';
import { useRouteOverlay } from '#components/use-route-overlay';
import { FIELD_GRID } from '#components/form-grid';

import { reasonOf, statusOf, violatedFields } from '../errors.js';
import { RegionPicker } from '../region-picker.js';
import { personMark } from '../option-marks.js';
import { RemotePicker } from '../remote-picker.js';
import type { CompanyDraft } from './quick-create.js';
import { RequiredMark } from '../required-mark.js';
import type {
  Company,
  CompanySummary,
  ListOutletContext,
  Named,
} from '../types.js';
import { UnknownOutcome } from '../unknown-outcome.js';
import {
  type OriginalAttempt,
  recordedSince,
  usePendingOutcome,
} from '../use-pending-outcome.js';
import { NameInput, NameLabel } from '../name-input.js';
import {
  COMPANY_INTRO_MAX,
  nameLimit,
  nameMaxLength,
  nameWidth,
  RECORD_NAME_MAX,
  SHORT_NAME_MAX,
} from '../name-width.js';
import { useRegions } from '../use-regions.js';
import { useCompanyDefaults } from './use-company-defaults.js';
import { useSubdivisions } from '../use-subdivisions.js';
import {
  COMPANY_TYPES,
  CURRENCIES,
  EMPLOYEE_RANGES,
  INDUSTRIES,
} from '../values.js';

const FORM_ID = 'company-new-form';

interface NewInput {
  readonly name: string;
  readonly shortName: string | null;
  readonly type: string | null;
  readonly industry: string | null;
  readonly country: string | null;
  readonly state: string | null;
  readonly city: string | null;
  readonly address: string | null;
  readonly website: string | null;
  readonly linkedin: string | null;
  readonly employees: string | null;
  readonly annualRevenue: string | null;
  readonly currency: string | null;
  readonly description: string | null;
  readonly ownerId: string;
}
const NONE = 'none';
const SELECT_CONTENT =
  'w-auto max-w-[min(var(--container-sm),var(--available-width))] min-w-(--anchor-width) [&_[data-slot=select-item]>:first-child]:whitespace-normal';

/** Route `/companies/new` (design I-1): every particular the company's page shows, but its logo, added there once it exists. */
export default function NewCompanyPage(): ReactElement {
  const { t } = useTranslation();
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const handleSubmittingChange = (value: boolean): void => {
    submittingRef.current = value;
    setSubmitting(value);
  };
  return (
    <RouteDialog
      title={t('companies.create.title')}
      // No closing while submitting (guideline T3.5).
      beforeClose={() => !submittingRef.current}
      footer={<Footer submitting={submitting} />}
    >
      <NewCompanyForm onSubmittingChange={handleSubmittingChange} />
    </RouteDialog>
  );
}

function Footer({
  submitting,
}: {
  readonly submitting: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const { close } = useRouteOverlay();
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
      <Button type='submit' form={FORM_ID} disabled={submitting}>
        {submitting ? <Spinner data-icon='inline-start' /> : null}
        {submitting ? t('actions.saving') : t('actions.create')}
      </Button>
    </>
  );
}

function NewCompanyForm({
  onSubmittingChange,
}: {
  readonly onSubmittingChange: (submitting: boolean) => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const navigate = useNavigate();
  const location = useLocation();
  const { session } = useAuthentication();
  const { locale } = useLocale();
  const defaults = useCompanyDefaults();
  const regions = useRegions();
  const { reload } = useOutletContext<ListOutletContext>();
  const outcome = usePendingOutcome<NewInput>(
    `${session?.user.id}:support:${FORM_ID}`,
  );
  // The record a check found: shown as a created one once the operation is released.
  const foundRef = useRef<{ readonly id: string; readonly name: string }>(
    undefined,
  );
  const entryRef = useRef(false);

  const schema = useMemo(
    () =>
      z.object({
        name: z
          .string()
          .trim()
          .min(1, t('companies.form.nameRequired'))
          .refine(
            (value) => nameWidth(value) <= RECORD_NAME_MAX,
            t('support.nameTooLong', nameLimit(RECORD_NAME_MAX)),
          ),
        shortName: z
          .string()
          .trim()
          .refine(
            (value) => nameWidth(value) <= SHORT_NAME_MAX,
            t('support.nameTooLong', nameLimit(SHORT_NAME_MAX)),
          ),
        type: z.string(),
        industry: z.string(),
        employees: z.string(),
        country: z.string(),
        state: z.string(),
        city: z
          .string()
          .trim()
          .max(100, t('support.tooLong', { max: 100 })),
        address: z
          .string()
          .trim()
          .max(255, t('support.tooLong', { max: 255 })),
        linkedin: z
          .string()
          .trim()
          .max(2048, t('support.tooLong', { max: 2048 })),
        // A whole amount, commas allowed while typing.
        annualRevenue: z
          .string()
          .trim()
          .refine(
            (value) => /^\d{0,16}$/u.test(value.replace(/,/gu, '')),
            t('companies.form.revenueInvalid'),
          ),
        currency: z.string(),
        description: z
          .string()
          .refine(
            (value) => nameWidth(value) <= COMPANY_INTRO_MAX,
            t('support.nameTooLong', nameLimit(COMPANY_INTRO_MAX)),
          ),
        website: z
          .string()
          .trim()
          .max(2048, t('support.tooLong', { max: 2048 }))
          .refine(
            (value) => value === '' || /^https?:\/\/\S+$/iu.test(value),
            t('companies.form.websiteInvalid'),
          ),
        owner: z
          .object({ id: z.string(), name: z.string() })
          .nullable()
          .refine((value) => value !== null, t('companies.form.ownerRequired')),
      }),
    [t],
  );

  // The owner starts as the person creating it (design §2).
  const me: Named | null = session?.user
    ? { id: session.user.id, name: session.user.name }
    : null;
  // Opened by More fields on the list's New row: it starts from what was written there.
  const draft = (location.state as { readonly draft?: CompanyDraft } | null)
    ?.draft;
  // A new company's blank form, which leaving compares the form with: what came from the New row is unsaved input.
  const blank = {
    name: '',
    shortName: '',
    type: NONE,
    industry: NONE,
    employees: NONE,
    country: NONE,
    state: NONE,
    city: '',
    address: '',
    website: '',
    linkedin: '',
    annualRevenue: '',
    currency: defaults.currency,
    description: '',
    owner: me,
  };
  const form = useForm({
    shouldFocusError: false,
    resolver: zodResolver(schema),
    defaultValues: {
      ...blank,
      name: draft?.name ?? '',
      shortName: draft?.shortName ?? '',
      type: draft?.type ?? NONE,
      industry: draft?.industry ?? NONE,
      owner: draft ? draft.owner : me,
    },
  });

  // The session may arrive after the dialog opened (a direct link): the owner then starts as that person, unless the
  // user already chose one.
  const meId = me?.id;
  const meName = me?.name;
  useEffect(() => {
    if (!meId || meName === undefined || form.getValues('owner')) return;
    form.resetField('owner', { defaultValue: { id: meId, name: meName } });
  }, [form, meId, meName]);

  const typeItems = [
    { value: NONE, label: t('support.none') },
    ...COMPANY_TYPES.map((value) => ({
      value,
      label: t(`companies.type.${value}`),
    })),
  ];
  const industryItems = [
    { value: NONE, label: t('support.none') },
    ...INDUSTRIES.map((value) => ({
      value,
      label: t(`companies.industry.${value}`),
    })),
  ];

  const employeeItems = [
    { value: NONE, label: t('support.none') },
    ...EMPLOYEE_RANGES.map((value) => ({
      value,
      label: t(`companies.employees.${value}`),
    })),
  ];
  // The provinces of the country chosen, once one is.
  const country = useWatch({ control: form.control, name: 'country' });
  const states = useSubdivisions(country === NONE ? null : country);
  const currencyItems = useMemo(() => {
    let names: Intl.DisplayNames | undefined;
    try {
      names = new Intl.DisplayNames([locale], { type: 'currency' });
    } catch {
      names = undefined;
    }
    return CURRENCIES.map((code) => ({
      value: code,
      label: `${names?.of(code) ?? code} (${code})`,
    }));
  }, [locale]);

  const validatedSubmit = form.handleSubmit(async (values) => {
    const amount = values.annualRevenue.replace(/,/gu, '');
    const chosen = (value: string) => (value === NONE ? null : value);
    await send({
      name: values.name,
      shortName: values.shortName || null,
      type: chosen(values.type),
      industry: chosen(values.industry),
      country: chosen(values.country),
      state: values.country === NONE ? null : chosen(values.state),
      city: values.city || null,
      address: values.address || null,
      website: values.website || null,
      linkedin: values.linkedin || null,
      employees: chosen(values.employees),
      annualRevenue: amount || null,
      currency: amount ? values.currency : null,
      description: values.description.trim() || null,
      ownerId: values.owner?.id ?? '',
    });
  });

  async function send(json: NewInput): Promise<void> {
    let created: Company;
    try {
      const result = await outcome.run(json, (key) =>
        api.request<{ data: Company }>({
          path: 'companies',
          method: 'POST',
          headers: { 'Idempotency-Key': key },
          json,
        }),
      );
      if (!result) return;
      created = result.data;
    } catch (error: unknown) {
      const fields = violatedFields(error);
      if (reasonOf(error) === 'OWNER_INVALID' || fields.includes('ownerId')) {
        form.setError('owner', { message: t('support.ownerInvalid') });
      } else if (fields.includes('website')) {
        form.setError('website', {
          message: t('companies.form.websiteInvalid'),
        });
      } else if (fields.includes('linkedin')) {
        form.setError('linkedin', {
          message: t('companies.form.linkedinInvalid'),
        });
      } else if (fields.includes('country')) {
        form.setError('country', {
          message: t('companies.form.countryInvalid'),
        });
      } else if (fields.includes('state')) {
        form.setError('state', {
          message: t('companies.form.stateInvalid'),
        });
      } else if (fields.includes('annualRevenue')) {
        form.setError('annualRevenue', {
          message: t('companies.form.revenueInvalid'),
        });
      } else if (fields.includes('currency')) {
        form.setError('annualRevenue', {
          message: t('companies.form.currencyRequired'),
        });
      } else if (fields.includes('name')) {
        form.setError('name', {
          message: form.getValues('name').trim()
            ? t('support.nameTooLong', nameLimit(RECORD_NAME_MAX))
            : t('companies.form.nameRequired'),
        });
      } else if (fields.includes('shortName')) {
        form.setError('shortName', {
          message: t('support.nameTooLong', nameLimit(SHORT_NAME_MAX)),
        });
      } else if (statusOf(error) === 401) {
        form.setError('root', { type: 'sessionExpired' });
      } else {
        form.setError('root', {
          type: statusOf(error) === 403 ? 'forbidden' : 'failed',
          message:
            statusOf(error) === 403
              ? t('support.error.forbidden')
              : t('companies.form.createFailed'),
        });
      }
      return;
    }
    opened(created);
  }

  function opened(created: {
    readonly id: string;
    readonly name: string;
  }): void {
    onSubmittingChange(false);
    toaster.show({
      type: 'success',
      title: t('companies.create.success', { name: created.name }),
    });
    reload();
    // Into the new company's page, over the list it was created from; the dialog's history entry is replaced, so
    // Back does not reopen an empty form.
    void navigate(
      {
        pathname: `../${encodeURIComponent(created.id)}`,
        search: location.search,
      },
      { relative: 'route', replace: true },
    );
  }

  /** `input` repeats a create whose result is unknown, exactly as it was sent (same operation key). */
  async function resend(input: NewInput): Promise<void> {
    if (entryRef.current) return;
    entryRef.current = true;
    onSubmittingChange(true);
    form.clearErrors('root');
    try {
      await send(input);
    } finally {
      entryRef.current = false;
      onSubmittingChange(false);
    }
  }

  /** The companies as the server has them: is one matching the attempt there, changed since it started? */
  async function check(
    original: OriginalAttempt<NewInput> | undefined,
  ): Promise<'found' | 'notFound'> {
    reload();
    if (!original) return 'notFound';
    const { input } = original;
    const { data } = await api.request<{ data: CompanySummary[] }>({
      path: 'companies',
      query: { q: input.name },
    });
    const row = data.find(
      (item) =>
        item.name === input.name && recordedSince(item.updatedAt, original),
    );
    if (!row) return 'notFound';
    foundRef.current = row;
    return 'found';
  }

  const onSubmit = async (
    event: React.FormEvent<HTMLFormElement>,
  ): Promise<void> => {
    event.preventDefault();
    if (entryRef.current) return;
    entryRef.current = true;
    onSubmittingChange(true);
    try {
      await validatedSubmit(event);
    } finally {
      entryRef.current = false;
      onSubmittingChange(false);
    }
  };

  // While the result is unknown, the explanation above the form says it instead of the generic failure.
  const rootError =
    outcome.unknown && form.formState.errors.root?.type === 'failed'
      ? undefined
      : form.formState.errors.root;
  return (
    <FeedbackForm
      id={FORM_ID}
      noValidate
      submitting={form.formState.isSubmitting}
      values={form.getValues}
      savedValues={blank}
      validationErrors={form.formState.errors}
      error={rootError}
      errorContent={
        rootError?.type === 'sessionExpired' ? (
          <SessionExpiredAlert inline />
        ) : (
          rootError?.message
        )
      }
      onSubmit={(event) => onSubmit(event)}
    >
      <FieldGroup className={FIELD_GRID}>
        <UnknownOutcome
          outcome={outcome}
          onResend={(input) => void resend(input)}
          check={check}
          onReleased={(result) => {
            const row = foundRef.current;
            foundRef.current = undefined;
            if (result === 'committed' && row) opened(row);
          }}
        />
        <Controller
          control={form.control}
          name='name'
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <NameLabel
                htmlFor={`${FORM_ID}-name`}
                max={RECORD_NAME_MAX}
                value={field.value}
              >
                {t('companies.fields.name')}
                <RequiredMark />
              </NameLabel>
              <NameInput
                {...field}
                id={`${FORM_ID}-name`}
                max={RECORD_NAME_MAX}
                column={255}
                autoComplete='off'
                aria-required='true'
                aria-invalid={fieldState.invalid}
              />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name='shortName'
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <NameLabel
                htmlFor={`${FORM_ID}-short-name`}
                max={SHORT_NAME_MAX}
                value={field.value}
              >
                {t('companies.fields.shortName')}
              </NameLabel>
              <NameInput
                {...field}
                id={`${FORM_ID}-short-name`}
                max={SHORT_NAME_MAX}
                autoComplete='off'
                aria-invalid={fieldState.invalid}
              />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name='type'
          render={({ field }) => (
            <Field>
              <FieldLabel htmlFor={`${FORM_ID}-type`}>
                {t('companies.fields.type')}
              </FieldLabel>
              <ChoiceSelect
                id={`${FORM_ID}-type`}
                items={typeItems}
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                triggerRef={field.ref}
              />
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name='industry'
          render={({ field }) => (
            <Field>
              <FieldLabel htmlFor={`${FORM_ID}-industry`}>
                {t('companies.fields.industry')}
              </FieldLabel>
              <ChoiceSelect
                id={`${FORM_ID}-industry`}
                items={industryItems}
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                triggerRef={field.ref}
              />
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name='owner'
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor={`${FORM_ID}-owner`}>
                {t('companies.fields.owner')}
                <RequiredMark />
              </FieldLabel>
              <RemotePicker
                id={`${FORM_ID}-owner`}
                name='owner'
                path='supportAssignees'
                mark={personMark}
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                invalid={fieldState.invalid}
                placeholder={t('companies.form.ownerPlaceholder')}
              />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name='employees'
          render={({ field }) => (
            <Field>
              <FieldLabel htmlFor={`${FORM_ID}-employees`}>
                {t('companies.fields.employees')}
              </FieldLabel>
              <ChoiceSelect
                id={`${FORM_ID}-employees`}
                items={employeeItems}
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                triggerRef={field.ref}
              />
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name='website'
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor={`${FORM_ID}-website`}>
                {t('companies.fields.website')}
              </FieldLabel>
              <Input
                {...field}
                id={`${FORM_ID}-website`}
                type='url'
                inputMode='url'
                autoComplete='off'
                placeholder='https://'
                aria-invalid={fieldState.invalid}
              />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name='linkedin'
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor={`${FORM_ID}-linkedin`}>
                {t('companies.fields.linkedin')}
              </FieldLabel>
              <Input
                {...field}
                id={`${FORM_ID}-linkedin`}
                autoComplete='off'
                inputMode='url'
                placeholder='https://www.linkedin.com/company/'
                aria-invalid={fieldState.invalid}
              />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name='annualRevenue'
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor={`${FORM_ID}-annual-revenue`}>
                {t('companies.fields.annualRevenue')}
              </FieldLabel>
              {/* The currency, then the amount, as the company's page edits them. */}
              <div className='flex gap-2'>
                <Controller
                  control={form.control}
                  name='currency'
                  render={({ field: currency }) => (
                    <ChoiceSelect
                      id={`${FORM_ID}-currency`}
                      label={t('companies.fields.currency')}
                      items={currencyItems}
                      value={currency.value}
                      onChange={currency.onChange}
                      onBlur={currency.onBlur}
                      triggerRef={currency.ref}
                      className='w-28 shrink-0'
                      valueShown={(value) => value}
                    />
                  )}
                />
                <Input
                  {...field}
                  id={`${FORM_ID}-annual-revenue`}
                  inputMode='numeric'
                  autoComplete='off'
                  className='min-w-0 flex-1'
                  aria-invalid={fieldState.invalid}
                />
              </div>
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name='country'
          render={({ field }) => (
            <Field>
              <FieldLabel htmlFor={`${FORM_ID}-country`}>
                {t('companies.fields.country')}
              </FieldLabel>
              <RegionPicker
                id={`${FORM_ID}-country`}
                options={regions.options}
                value={field.value === NONE ? null : field.value}
                onChange={(value) => {
                  const next = value ?? NONE;
                  // Another country's provinces are not this one's.
                  if (next !== field.value) form.setValue('state', NONE);
                  field.onChange(next);
                }}
                onBlur={field.onBlur}
                inputRef={field.ref}
              />
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name='state'
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor={`${FORM_ID}-state`}>
                {t('companies.fields.state')}
              </FieldLabel>
              {/* Chosen from the country's provinces, once the country is chosen. */}
              <RegionPicker
                id={`${FORM_ID}-state`}
                options={states.options}
                value={field.value === NONE ? null : field.value}
                onChange={(value) => field.onChange(value ?? NONE)}
                onBlur={field.onBlur}
                inputRef={field.ref}
                disabled={states.options.length === 0}
                invalid={fieldState.invalid}
              />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name='city'
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor={`${FORM_ID}-city`}>
                {t('companies.fields.city')}
              </FieldLabel>
              <Input
                {...field}
                id={`${FORM_ID}-city`}
                autoComplete='off'
                aria-invalid={fieldState.invalid}
              />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name='address'
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid} data-wide>
              <FieldLabel htmlFor={`${FORM_ID}-address`}>
                {t('companies.fields.address')}
              </FieldLabel>
              <Input
                {...field}
                id={`${FORM_ID}-address`}
                autoComplete='off'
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
              <NameLabel
                htmlFor={`${FORM_ID}-description`}
                max={COMPANY_INTRO_MAX}
                value={field.value}
              >
                {t('companies.fields.description')}
              </NameLabel>
              <Textarea
                {...field}
                id={`${FORM_ID}-description`}
                rows={3}
                maxLength={nameMaxLength(COMPANY_INTRO_MAX, 4000)}
                aria-describedby={`${FORM_ID}-description-count`}
                aria-invalid={fieldState.invalid}
              />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
      </FieldGroup>
    </FeedbackForm>
  );
}

/** A choice of a fixed list, as a form field. `valueShown` shortens the chosen value, such as a currency's code. */
function ChoiceSelect({
  id,
  label,
  items,
  value,
  onChange,
  onBlur,
  triggerRef,
  className,
  valueShown,
}: {
  readonly id: string;
  /** For a select without its own label, such as the currency beside the amount. */
  readonly label?: string;
  readonly items: readonly { readonly value: string; readonly label: string }[];
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly onBlur: () => void;
  readonly triggerRef: Ref<HTMLButtonElement>;
  readonly className?: string;
  readonly valueShown?: (value: string) => string;
}): ReactElement {
  return (
    <Select
      items={items}
      value={value}
      onValueChange={(next: string | null) => {
        if (next) onChange(next);
      }}
    >
      <SelectTrigger
        ref={triggerRef}
        id={id}
        aria-label={label}
        className={className ?? 'w-full'}
        onBlur={onBlur}
      >
        {valueShown ? (
          <SelectValue>{(chosen: string) => valueShown(chosen)}</SelectValue>
        ) : (
          <SelectValue />
        )}
      </SelectTrigger>
      <SelectContent className={SELECT_CONTENT}>
        <SelectGroup>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}
