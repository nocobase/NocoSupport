import { zodResolver } from '@hookform/resolvers/zod';
import { useApiClient, useToaster } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useEffect, useMemo, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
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
import { useRouteOverlay } from '#components/use-route-overlay';
import { FIELD_GRID } from '#components/form-grid';

import { reasonOf, statusOf, violatedFields } from '../errors.js';
import { RemotePicker } from '../remote-picker.js';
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
import { NameInput } from '../name-input.js';
import {
  nameLimit,
  nameWidth,
  RECORD_NAME_MAX,
  SHORT_NAME_MAX,
} from '../name-width.js';
import { COMPANY_TYPES, INDUSTRIES } from '../values.js';

const FORM_ID = 'company-new-form';

interface NewInput {
  readonly name: string;
  readonly shortName: string | null;
  readonly type: string | null;
  readonly industry: string | null;
  readonly website: string | null;
  readonly ownerId: string;
}
const NONE = 'none';
const SELECT_CONTENT =
  'w-auto max-w-[min(var(--container-sm),var(--available-width))] min-w-(--anchor-width) [&_[data-slot=select-item]>:first-child]:whitespace-normal';

/** Route `/companies/new` (design I-1): the five most used fields; the rest are edited on the company's page. */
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
  const form = useForm({
    shouldFocusError: false,
    resolver: zodResolver(schema),
    defaultValues: {
      name: '',
      shortName: '',
      type: NONE,
      industry: NONE,
      website: '',
      owner: me,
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

  const validatedSubmit = form.handleSubmit(async (values) => {
    await send({
      name: values.name,
      shortName: values.shortName || null,
      type: values.type === NONE ? null : values.type,
      industry: values.industry === NONE ? null : values.industry,
      website: values.website || null,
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
      } else if (fields.includes('name')) {
        form.setError('name', { message: t('companies.form.nameRequired') });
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
              <FieldLabel htmlFor={`${FORM_ID}-name`}>
                {t('companies.fields.name')}
                <RequiredMark />
              </FieldLabel>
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
              <FieldLabel htmlFor={`${FORM_ID}-short-name`}>
                {t('companies.fields.shortName')}
              </FieldLabel>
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
              <Select
                items={typeItems}
                value={field.value}
                onValueChange={(value: string | null) => {
                  if (value) field.onChange(value);
                }}
              >
                <SelectTrigger
                  ref={field.ref}
                  id={`${FORM_ID}-type`}
                  className='w-full'
                  onBlur={field.onBlur}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className={SELECT_CONTENT}>
                  <SelectGroup>
                    {typeItems.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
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
              <Select
                items={industryItems}
                value={field.value}
                onValueChange={(value: string | null) => {
                  if (value) field.onChange(value);
                }}
              >
                <SelectTrigger
                  ref={field.ref}
                  id={`${FORM_ID}-industry`}
                  className='w-full'
                  onBlur={field.onBlur}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className={SELECT_CONTENT}>
                  <SelectGroup>
                    {industryItems.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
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
      </FieldGroup>
    </FeedbackForm>
  );
}
