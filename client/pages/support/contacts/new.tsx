import { zodResolver } from '@hookform/resolvers/zod';
import { useApiClient, useToaster } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useMemo, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useOutletContext } from 'react-router';
import { z } from 'zod';

import { FeedbackForm } from '#components/feedback-form';
import { RouteDialog } from '#components/route-dialog';
import { SessionExpiredAlert } from '#components/session-expired-alert';
import { Button } from '#components/ui/button';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '#components/ui/field';
import { Input } from '#components/ui/input';
import { Spinner } from '#components/ui/spinner';
import { useRouteOverlay } from '#components/use-route-overlay';

import { reasonOf, statusOf, violatedFields } from '../errors.js';
import { RemotePicker } from '../remote-picker.js';
import { RequiredMark } from '../required-mark.js';
import type {
  Contact,
  ContactSummary,
  ContactsOutletContext,
} from '../types.js';
import { UnknownOutcome } from '../unknown-outcome.js';
import {
  type OriginalAttempt,
  recordedSince,
  usePendingOutcome,
} from '../use-pending-outcome.js';

const FORM_ID = 'contact-new-form';

interface NewInput {
  readonly name: string;
  readonly companyId: string;
  readonly phone: string | null;
  readonly email: string | null;
  readonly jobTitle: string | null;
  readonly ownerId?: string;
}
const emailFormat = z.email();
const named = z.object({ id: z.string(), name: z.string() });

/**
 * Route `new` under the contacts list and under a company's Contacts tab (design I-2): a contact of the company the
 * tab shows, or of a company chosen among the active ones. Success stays on the view it opened over.
 */
export default function NewContactPage(): ReactElement {
  const { t } = useTranslation();
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const handleSubmittingChange = (value: boolean): void => {
    submittingRef.current = value;
    setSubmitting(value);
  };
  return (
    <RouteDialog
      title={t('contacts.create.title')}
      beforeClose={() => !submittingRef.current}
      footer={<Footer submitting={submitting} />}
    >
      <NewContactForm onSubmittingChange={handleSubmittingChange} />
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

function NewContactForm({
  onSubmittingChange,
}: {
  readonly onSubmittingChange: (submitting: boolean) => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const { close } = useRouteOverlay();
  const { session } = useAuthentication();
  const { reload, fixedCompany } = useOutletContext<ContactsOutletContext>();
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
          .min(1, t('contacts.form.nameRequired'))
          .max(255, t('support.tooLong', { max: 255 })),
        company: named
          .nullable()
          .refine(
            (value) => value !== null,
            t('contacts.form.companyRequired'),
          ),
        phone: z
          .string()
          .trim()
          .max(64, t('support.tooLong', { max: 64 })),
        email: z
          .string()
          .trim()
          .max(320, t('support.tooLong', { max: 320 }))
          .refine(
            (value) => value === '' || emailFormat.safeParse(value).success,
            t('contacts.form.emailInvalid'),
          ),
        jobTitle: z
          .string()
          .trim()
          .max(255, t('support.tooLong', { max: 255 })),
        owner: named.nullable(),
      }),
    [t],
  );

  const form = useForm({
    shouldFocusError: false,
    resolver: zodResolver(schema),
    defaultValues: {
      name: '',
      company: fixedCompany ?? null,
      phone: '',
      email: '',
      jobTitle: '',
      owner: null,
    },
  });

  const validatedSubmit = form.handleSubmit(async (values) => {
    await send({
      name: values.name,
      companyId: values.company?.id ?? '',
      phone: values.phone || null,
      email: values.email || null,
      jobTitle: values.jobTitle || null,
      // Left empty, the server takes the company's owner (design §2).
      ...(values.owner ? { ownerId: values.owner.id } : {}),
    });
  });

  async function send(json: NewInput): Promise<void> {
    let created: Contact;
    try {
      const result = await outcome.run(json, (key) =>
        api.request<{ data: Contact }>({
          path: 'contacts',
          method: 'POST',
          headers: { 'Idempotency-Key': key },
          json,
        }),
      );
      if (!result) return;
      created = result.data;
    } catch (error: unknown) {
      const reason = reasonOf(error);
      const fields = violatedFields(error);
      if (reason === 'COMPANY_INACTIVE') {
        form.setError('company', {
          message: t('contacts.form.companyInactive'),
        });
      } else if (reason === 'COMPANY_NOT_FOUND') {
        form.setError('company', {
          message: t('contacts.form.companyNotFound'),
        });
      } else if (reason === 'EMAIL_TAKEN') {
        form.setError('email', { message: t('contacts.form.emailTaken') });
      } else if (reason === 'PHONE_INVALID' || fields.includes('phone')) {
        form.setError('phone', { message: t('contacts.form.phoneInvalid') });
      } else if (reason === 'OWNER_INVALID' || fields.includes('ownerId')) {
        form.setError('owner', { message: t('support.ownerInvalid') });
      } else if (fields.includes('email')) {
        form.setError('email', { message: t('contacts.form.emailInvalid') });
      } else if (fields.includes('name')) {
        form.setError('name', { message: t('contacts.form.nameRequired') });
      } else if (statusOf(error) === 401) {
        form.setError('root', { type: 'sessionExpired' });
      } else {
        form.setError('root', {
          type: statusOf(error) === 403 ? 'forbidden' : 'failed',
          message:
            statusOf(error) === 403
              ? t('support.error.forbidden')
              : t('contacts.form.createFailed'),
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
      title: t('contacts.create.success', { name: created.name }),
    });
    // The list behind, and a company's contact count, change (design I-2).
    reload();
    void close();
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

  /** The contacts as the server has them: is one matching the attempt there, changed since it started? */
  async function check(
    original: OriginalAttempt<NewInput> | undefined,
  ): Promise<'found' | 'notFound'> {
    reload();
    if (!original) return 'notFound';
    const { input } = original;
    const { data } = await api.request<{ data: ContactSummary[] }>({
      path: 'contacts',
      query: { q: input.name, companyId: input.companyId },
    });
    const row = data.find(
      (item) =>
        item.name === input.name &&
        item.companyId === input.companyId &&
        recordedSince(item.updatedAt, original),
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
  const text = (
    name: 'name' | 'phone' | 'email' | 'jobTitle',
    label: string,
    options: { readonly required?: boolean; readonly type?: string } = {},
  ) => (
    <Controller
      control={form.control}
      name={name}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={`${FORM_ID}-${name}`}>
            {label}
            {options.required ? <RequiredMark /> : null}
          </FieldLabel>
          <Input
            {...field}
            id={`${FORM_ID}-${name}`}
            type={options.type ?? 'text'}
            autoComplete='off'
            aria-required={options.required ? 'true' : undefined}
            aria-invalid={fieldState.invalid}
          />
          <FieldError errors={[fieldState.error]} />
        </Field>
      )}
    />
  );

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
      <FieldGroup>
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
        {text('name', t('contacts.fields.name'), { required: true })}
        <Controller
          control={form.control}
          name='company'
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor={`${FORM_ID}-company`}>
                {t('contacts.fields.company')}
                <RequiredMark />
              </FieldLabel>
              {fixedCompany ? (
                // Opened from a company's tab: the contact belongs to that company.
                <p
                  id={`${FORM_ID}-company`}
                  // The company's field error (an inactive company) still belongs to this field.
                  data-field-path='company'
                  tabIndex={-1}
                  className='text-sm break-words'
                >
                  {fixedCompany.name}
                </p>
              ) : (
                <RemotePicker
                  id={`${FORM_ID}-company`}
                  name='company'
                  path='companyOptions'
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  invalid={fieldState.invalid}
                  placeholder={t('contacts.form.companyPlaceholder')}
                />
              )}
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
        {text('phone', t('contacts.fields.phone'), { type: 'tel' })}
        {text('email', t('contacts.fields.email'), { type: 'email' })}
        {text('jobTitle', t('contacts.fields.jobTitle'))}
        <Controller
          control={form.control}
          name='owner'
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor={`${FORM_ID}-owner`}>
                {t('contacts.fields.owner')}
              </FieldLabel>
              <RemotePicker
                id={`${FORM_ID}-owner`}
                name='owner'
                path='supportAssignees'
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                invalid={fieldState.invalid}
                placeholder={t('contacts.form.ownerPlaceholder')}
              />
              <FieldDescription>
                {t('contacts.form.ownerHint')}
              </FieldDescription>
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
      </FieldGroup>
    </FeedbackForm>
  );
}
