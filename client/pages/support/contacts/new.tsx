import { zodResolver } from '@hookform/resolvers/zod';
import { useApiClient, useToaster } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useMemo, useRef, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useLocation, useNavigate, useOutletContext } from 'react-router';
import { RefreshCwIcon } from 'lucide-react';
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
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '#components/ui/input-group';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#components/ui/select';
import { Spinner } from '#components/ui/spinner';
import { Switch } from '#components/ui/switch';
import { useRouteOverlay } from '#components/use-route-overlay';
import { FIELD_GRID } from '#components/form-grid';

import { reasonOf, statusOf, violatedFields } from '../errors.js';
import { companyMark, personMark } from '../option-marks.js';
import { RemotePicker } from '../remote-picker.js';
import type { ContactDraft } from './quick-create.js';
import { RequiredMark } from '../required-mark.js';
import type {
  Contact,
  ContactSummary,
  ContactsOutletContext,
  Named,
} from '../types.js';
import { UnknownOutcome } from '../unknown-outcome.js';
import { NameInput, NameLabel } from '../name-input.js';
import { nameLimit, nameWidth, RECORD_NAME_MAX } from '../name-width.js';
import { GENDERS } from '../values.js';
import {
  type OriginalAttempt,
  recordedSince,
  usePendingOutcome,
} from '../use-pending-outcome.js';
import { type IssuedPassword, IssuedPasswordDialog } from './portal-access.js';
import { generatePortalPassword } from './portal-password.js';

const FORM_ID = 'contact-new-form';

interface NewInput {
  readonly name: string;
  readonly companyId: string;
  readonly phone: string | null;
  readonly email: string | null;
  readonly jobTitle: string | null;
  readonly gender: (typeof GENDERS)[number];
  readonly primary: boolean;
  readonly ownerId?: string;
  readonly portalAccess: boolean;
  readonly portalPassword?: string;
}
/** The created contact, with the portal password the server answers once when access was turned on. */
type Created = Contact & {
  readonly portal?: Contact['portal'] & { readonly initialPassword?: string };
};
const emailFormat = z.email();
const named = z.object({ id: z.string(), name: z.string() });

/**
 * Route `new` under the contacts list and under a company's Contacts tab (design I-2): a contact of the company the
 * tab shows, or of a company chosen among the active ones. Success stays on the view it opened over.
 */
/** A company option's owner: `/companyOptions` answers each company with it. */
function ownerOf(company: Named | null): Named | null {
  if (!company || !('owner' in company)) return null;
  return (company as { readonly owner: Named | null }).owner;
}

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
  const navigate = useNavigate();
  const { session } = useAuthentication();
  const { reload, fixedCompany } = useOutletContext<ContactsOutletContext>();
  // Opened by More fields on the list's New row: it starts from what was written there.
  const location = useLocation();
  const draft = (location.state as { readonly draft?: ContactDraft } | null)
    ?.draft;
  const company = fixedCompany ?? draft?.company ?? null;
  const outcome = usePendingOutcome<NewInput>(
    `${session?.user.id}:support:${FORM_ID}`,
  );
  // The record a check found: shown as a created one once the operation is released.
  const foundRef = useRef<{ readonly id: string; readonly name: string }>(
    undefined,
  );
  const entryRef = useRef(false);
  const [issued, setIssued] = useState<
    | (IssuedPassword & {
        readonly created: { readonly id: string; readonly name: string };
      })
    | null
  >(null);

  const schema = useMemo(
    () =>
      z
        .object({
          name: z
            .string()
            .trim()
            .min(1, t('contacts.form.nameRequired'))
            .refine(
              (value) => nameWidth(value) <= RECORD_NAME_MAX,
              t('support.nameTooLong', nameLimit(RECORD_NAME_MAX)),
            ),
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
          gender: z.enum(GENDERS),
          primary: z.boolean(),
          owner: named.nullable(),
          portalAccess: z.boolean(),
          portalPassword: z.string(),
        })
        // Checked only while it is sent: with portal access on.
        .refine(
          (value) =>
            !value.portalAccess ||
            value.email.trim() === '' ||
            (value.portalPassword.length >= 8 &&
              value.portalPassword.length <= 128),
          {
            path: ['portalPassword'],
            message: t('contacts.form.portalPasswordLength'),
          },
        ),
    [t],
  );

  // A new contact's blank form, which leaving compares the form with: what came from the New row is unsaved input.
  // oxlint-disable-next-line react/hook-use-state -- Keep the initial value for this mount.
  const [blank] = useState(() => ({
    name: '',
    company: (fixedCompany ?? null) as Named | null,
    phone: '',
    email: '',
    jobTitle: '',
    gender: 'unknown' as (typeof GENDERS)[number],
    primary: false,
    owner: fixedCompany ? (fixedCompany.owner ?? null) : null,
    portalAccess: false,
    // Generated up front so it can be read or changed before Create.
    portalPassword: generatePortalPassword(),
  }));
  // Once created, what was created: the dialog stays open on the issued password, and closes without asking after it.
  const [saved, setSaved] = useState(blank);
  const form = useForm({
    shouldFocusError: false,
    resolver: zodResolver(schema),
    defaultValues: {
      ...blank,
      name: draft?.name ?? '',
      company,
      phone: draft?.phone ?? '',
      email: draft?.email ?? '',
      jobTitle: draft?.jobTitle ?? '',
      // The company's owner, as the server would choose; another can be picked.
      owner: fixedCompany ? (fixedCompany.owner ?? null) : ownerOf(company),
    },
  });

  const validatedSubmit = form.handleSubmit(async (values) => {
    await send({
      name: values.name,
      companyId: values.company?.id ?? '',
      phone: values.phone || null,
      email: values.email || null,
      jobTitle: values.jobTitle || null,
      gender: values.gender,
      primary: values.primary,
      // Signing in needs an email: the switch is off without one.
      portalAccess: values.portalAccess && values.email !== '',
      ...(values.portalAccess && values.email !== ''
        ? { portalPassword: values.portalPassword }
        : {}),
      // Left empty, the server takes the company's owner (design §2).
      ...(values.owner ? { ownerId: values.owner.id } : {}),
    });
  });

  async function send(json: NewInput): Promise<void> {
    let created: Created;
    try {
      const result = await outcome.run(json, (key) =>
        api.request<{ data: Created }>({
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
      } else if (reason === 'PORTAL_EMAIL_TAKEN') {
        form.setError('email', { message: t('contacts.portal.emailTaken') });
      } else if (fields.includes('portalPassword')) {
        form.setError('portalPassword', {
          message: t('contacts.form.portalPasswordLength'),
        });
      } else if (reason === 'PORTAL_EMAIL_REQUIRED') {
        form.setError('portalAccess', {
          message: t('contacts.portal.needsEmail'),
        });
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
    const password = created.portal?.initialPassword;
    // The password is shown once, before the dialog closes; Done then finishes as any create does.
    if (password) {
      setSaved(form.getValues());
      setIssued({
        kind: 'created',
        name: created.name,
        email: created.email,
        password,
        created,
      });
    } else opened(created);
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
    // By navigating, as closing does: `close()` does nothing while the form's save runs, which this is part of unless
    // the issued password was shown first.
    void navigate(
      { pathname: '..', search: location.search },
      { replace: true },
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
  const hasEmail =
    useWatch({ control: form.control, name: 'email' }).trim() !== '';
  const portalOn =
    useWatch({ control: form.control, name: 'portalAccess' }) && hasEmail;
  const genderItems = GENDERS.map((value) => ({
    value,
    label: t(`contacts.gender.${value}`),
  }));
  // Primary reads Yes or No from a list, as on the contact's page.
  const yesNoItems = [
    { value: 'true', label: t('support.yes') },
    { value: 'false', label: t('support.no') },
  ];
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
          {/* The name is held to a width, and shows how much of it is used beside its label. */}
          {name === 'name' ? (
            <NameLabel
              htmlFor={`${FORM_ID}-${name}`}
              max={RECORD_NAME_MAX}
              value={String(field.value ?? '')}
            >
              {label}
              {options.required ? <RequiredMark /> : null}
            </NameLabel>
          ) : (
            <FieldLabel htmlFor={`${FORM_ID}-${name}`}>
              {label}
              {options.required ? <RequiredMark /> : null}
            </FieldLabel>
          )}
          {name === 'name' ? (
            <NameInput
              {...field}
              id={`${FORM_ID}-${name}`}
              max={RECORD_NAME_MAX}
              column={255}
              autoComplete='off'
              aria-required='true'
              aria-invalid={fieldState.invalid}
            />
          ) : (
            <Input
              {...field}
              id={`${FORM_ID}-${name}`}
              type={options.type ?? 'text'}
              autoComplete='off'
              aria-required={options.required ? 'true' : undefined}
              aria-invalid={fieldState.invalid}
            />
          )}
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
      values={form.getValues}
      savedValues={saved}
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
                // Opened from a company's tab: the contact belongs to that company, shown as a locked picker.
                <RemotePicker
                  id={`${FORM_ID}-company`}
                  name='company'
                  path='companyOptions'
                  mark={companyMark}
                  value={fixedCompany}
                  onChange={() => undefined}
                  placeholder=''
                  disabled
                />
              ) : (
                <RemotePicker
                  id={`${FORM_ID}-company`}
                  name='company'
                  path='companyOptions'
                  mark={companyMark}
                  value={field.value}
                  onChange={(company) => {
                    field.onChange(company);
                    // The owner follows the company until someone picks one.
                    if (!form.getFieldState('owner').isDirty)
                      form.setValue('owner', ownerOf(company));
                  }}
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
          name='gender'
          render={({ field }) => (
            <Field>
              <FieldLabel htmlFor={`${FORM_ID}-gender`}>
                {t('contacts.fields.gender')}
              </FieldLabel>
              <Select
                items={genderItems}
                value={field.value}
                onValueChange={(value: string | null) => {
                  if (value) field.onChange(value);
                }}
              >
                <SelectTrigger
                  ref={field.ref}
                  id={`${FORM_ID}-gender`}
                  className='w-full'
                  onBlur={field.onBlur}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {genderItems.map((item) => (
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
          name='primary'
          render={({ field }) => (
            <Field>
              <FieldLabel htmlFor={`${FORM_ID}-primary`}>
                {t('contacts.form.primary')}
              </FieldLabel>
              <Select
                items={yesNoItems}
                value={String(field.value)}
                onValueChange={(value: string | null) => {
                  if (value) field.onChange(value === 'true');
                }}
              >
                <SelectTrigger
                  ref={field.ref}
                  id={`${FORM_ID}-primary`}
                  className='w-full'
                  onBlur={field.onBlur}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {yesNoItems.map((item) => (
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
                mark={personMark}
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                invalid={fieldState.invalid}
                placeholder={t('contacts.form.ownerPlaceholder')}
              />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name='portalAccess'
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor={`${FORM_ID}-portalAccess`}>
                {t('contacts.fields.portalAccess')}
              </FieldLabel>
              {/* The hint sits after the switch, on its line. */}
              <div className='flex h-9 items-center gap-3'>
                <Switch
                  ref={field.ref}
                  id={`${FORM_ID}-portalAccess`}
                  // Signing in needs an email: off and disabled until one is entered.
                  checked={field.value && hasEmail}
                  disabled={!hasEmail}
                  aria-describedby={`${FORM_ID}-portalAccess-hint`}
                  onCheckedChange={(checked: boolean) =>
                    field.onChange(checked)
                  }
                />
                <FieldDescription id={`${FORM_ID}-portalAccess-hint`}>
                  {hasEmail
                    ? t('contacts.portal.signInWithEmail')
                    : t('contacts.portal.needsEmail')}
                </FieldDescription>
              </div>
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
        {portalOn ? (
          <Controller
            control={form.control}
            name='portalPassword'
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor={`${FORM_ID}-portalPassword`}>
                  {t('contacts.portal.password')}
                </FieldLabel>
                <InputGroup>
                  <InputGroupInput
                    {...field}
                    id={`${FORM_ID}-portalPassword`}
                    // Shown, not masked: staff pass it on to the customer.
                    type='text'
                    autoComplete='off'
                    spellCheck={false}
                    className='font-mono'
                    aria-invalid={fieldState.invalid}
                  />
                  <InputGroupAddon align='inline-end'>
                    <InputGroupButton
                      size='icon-xs'
                      aria-label={t('contacts.form.regeneratePassword')}
                      title={t('contacts.form.regeneratePassword')}
                      onClick={() =>
                        form.setValue(
                          'portalPassword',
                          generatePortalPassword(),
                          {
                            shouldDirty: true,
                            shouldValidate: fieldState.invalid,
                          },
                        )
                      }
                    >
                      <RefreshCwIcon />
                    </InputGroupButton>
                  </InputGroupAddon>
                </InputGroup>
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
        ) : null}
      </FieldGroup>
      <IssuedPasswordDialog
        issued={issued}
        onClose={() => {
          const created = issued?.created;
          setIssued(null);
          if (created) opened(created);
        }}
      />
    </FeedbackForm>
  );
}
