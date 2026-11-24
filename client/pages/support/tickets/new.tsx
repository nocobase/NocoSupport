import { zodResolver } from '@hookform/resolvers/zod';
import { useApiClient, useToaster } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useEffect, useMemo, useRef, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Link, useLocation, useNavigate, useOutletContext } from 'react-router';
import { z } from 'zod';

import { FeedbackForm } from '#components/feedback-form';
import { PropertyMultiSelect } from '#components/property-fields';
import { RouteDialog } from '#components/route-dialog';
import { SessionExpiredAlert } from '#components/session-expired-alert';
import { Button } from '#components/ui/button';
import { DescriptionEditor } from '../attachments/description-editor.js';
import {
  Field,
  FieldDescription,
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
import { SentenceGap } from '#components/sentence-gap';

import { AttachFilesField } from '../attachments/attach-files-field.js';
import { sendBlockedReason } from '../attachments/drop.js';
import { inlineFileIds } from '../attachments/inline-files.js';
import { usePendingFiles } from '../attachments/use-pending-files.js';
import {
  reasonOf,
  statusOf,
  unattachableFiles,
  violatedFields,
} from '../errors.js';
import { PriorityMark, TagBadge } from '../badges.js';
import { companyMark, personMark } from '../option-marks.js';
import { RemotePicker } from '../remote-picker.js';
import { NameCounter } from '../name-input.js';
import {
  nameLimit,
  nameMaxLength,
  nameWidth,
  REQUEST_TEXT_MAX,
  TICKET_TITLE_MAX,
} from '../name-width.js';
import { RequiredMark } from '../required-mark.js';
import { UnknownOutcome } from '../unknown-outcome.js';
import {
  type OriginalAttempt,
  recordedSince,
  usePendingOutcome,
} from '../use-pending-outcome.js';
import { usePropertyLabels } from '../use-property-labels.js';
import { PRIORITIES, type Priority } from '../values.js';
import { DiscardDialog } from './discard-dialog.js';
import { useDiscardGuard } from './use-discard-guard.js';
import { SELECT_CONTENT } from './filter-select.js';
import { useTicketFormat } from './format.js';
import { useTicketOptions } from './options.js';
import type {
  TicketDetail,
  TicketSummary,
  TicketsOutletContext,
} from './types.js';

const FORM_ID = 'ticket-new-form';
const named = z.object({ id: z.string(), name: z.string() });
const NOBODY = '__nobody__';

interface NewTicketInput {
  readonly title: string;
  readonly description: string | null;
  readonly companyId: string;
  readonly contactId: string;
  readonly priority: Priority;
  readonly tagIds: string[];
  readonly ownerId: string | null;
  /** The description's files (attachments design §3.4). */
  readonly fileIds?: readonly string[];
}

/**
 * Route `new` under a tickets view and under a company's Tickets tab (design §3.3): a ticket entered by staff for a
 * customer. Success opens the new ticket over the same view.
 */
export default function NewTicketPage(): ReactElement {
  const { t } = useTranslation();
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const dirtyRef = useRef(false);
  const guard = useDiscardGuard(() => !submittingRef.current, dirtyRef);
  const handleSubmittingChange = (value: boolean): void => {
    submittingRef.current = value;
    setSubmitting(value);
  };
  return (
    <RouteDialog
      title={t('tickets.create.title')}
      beforeClose={guard.beforeClose}
      footer={<Footer submitting={submitting} />}
    >
      <NewTicketForm
        onSubmittingChange={handleSubmittingChange}
        onDirtyChange={(dirty) => {
          dirtyRef.current = dirty;
        }}
      />
      <DiscardDialog
        {...guard.dialog}
        title={t('tickets.create.discardTitle')}
        description={t('tickets.create.discardDescription')}
      />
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

function NewTicketForm({
  onSubmittingChange,
  onDirtyChange,
}: {
  readonly onSubmittingChange: (submitting: boolean) => void;
  readonly onDirtyChange: (dirty: boolean) => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const navigate = useNavigate();
  const location = useLocation();
  const format = useTicketFormat();
  const labels = usePropertyLabels();
  const { session } = useAuthentication();
  const { reload, fixedCompany, fixedContact } =
    useOutletContext<TicketsOutletContext>();
  const assign = useCan({
    resource: { type: 'composite', id: 'support.tickets' },
    action: 'assign',
  });
  // Who may change the service catalog is pointed at it when a ticket is refused for an empty catalog.
  const manageServices = useCan({
    resource: { type: 'settings', id: 'support.services' },
    action: 'update',
  });
  const ticketOptions = useTicketOptions();
  const outcome = usePendingOutcome<NewTicketInput>(
    `${session?.user.id}:support:${FORM_ID}`,
  );
  // The ticket a check found: opened as a created one once the operation is released.
  const foundRef = useRef<{ readonly id: string; readonly number: number }>(
    undefined,
  );
  const entryRef = useRef(false);
  const pending = usePendingFiles({
    kind: 'staff',
    onSessionExpired: () => form.setError('root', { type: 'sessionExpired' }),
  });
  const { setLocked } = pending;
  useEffect(() => {
    setLocked(outcome.unknown);
  }, [outcome.unknown, setLocked]);
  // A dialog closed without creating drops its uploads (best effort; the server's cleanup collects the rest).
  const createdRef = useRef(false);
  const discardRef = useRef(pending.discard);
  discardRef.current = pending.discard;
  useEffect(
    () => () => {
      if (!createdRef.current) discardRef.current();
    },
    [],
  );
  const me = useMemo<{ id: string; name: string } | null>(
    () =>
      session ? { id: session.user.id, name: session.user.name ?? '' } : null,
    [session],
  );

  const schema = useMemo(
    () =>
      z.object({
        company: named
          .nullable()
          .refine((value) => value !== null, t('tickets.form.companyRequired')),
        contact: named
          .nullable()
          .refine((value) => value !== null, t('tickets.form.contactRequired')),
        // Held by width, as the portal's and the web form's are: the same in every language.
        title: z
          .string()
          .trim()
          .min(1, t('tickets.form.titleRequired'))
          .refine(
            (value) => nameWidth(value) <= TICKET_TITLE_MAX,
            t('support.nameTooLong', nameLimit(TICKET_TITLE_MAX)),
          ),
        description: z
          .string()
          .refine(
            (value) => nameWidth(value.trim()) <= REQUEST_TEXT_MAX,
            t('support.nameTooLong', nameLimit(REQUEST_TEXT_MAX)),
          ),
        priority: z.enum(PRIORITIES),
        tagIds: z.array(z.string()),
        owner: named.nullable(),
      }),
    [t],
  );

  const form = useForm({
    shouldFocusError: false,
    resolver: zodResolver(schema),
    defaultValues: {
      company: fixedCompany ?? null,
      contact: fixedContact ?? null,
      title: '',
      description: '',
      priority: 'normal' as Priority,
      tagIds: [] as string[],
      // Everyone starts as the owner of what they enter (design §3.3).
      owner: me,
    },
  });
  // Opened by its URL, the dialog can mount before the session has answered: the owner becomes "me" once it has,
  // unless someone already picked one.
  useEffect(() => {
    if (me && !form.getFieldState('owner').isDirty && !form.getValues('owner'))
      form.setValue('owner', me);
  }, [me, form]);
  const company = useWatch({ control: form.control, name: 'company' });
  const watched = useWatch({
    control: form.control,
    name: ['title', 'description', 'contact'],
  });
  onDirtyChange(
    watched[0].trim() !== '' ||
      watched[1].trim() !== '' ||
      (!fixedContact && watched[2] !== null) ||
      (!fixedCompany && company !== null) ||
      pending.items.length > 0,
  );

  const validatedSubmit = form.handleSubmit(async (values) => {
    // The files the text holds: one taken out of it does not go with the ticket.
    const inline = inlineFileIds(values.description);
    const fileIds = pending.ids.filter((id) => inline.has(id));
    await send({
      title: values.title,
      description: values.description.trim() ? values.description : null,
      companyId: values.company?.id ?? '',
      contactId: values.contact?.id ?? '',
      priority: values.priority,
      tagIds: values.tagIds,
      ownerId: values.owner?.id ?? null,
      ...(fileIds.length > 0 ? { fileIds } : {}),
    });
  });

  async function send(json: NewTicketInput): Promise<void> {
    let created: TicketDetail;
    try {
      const result = await outcome.run(json, (key) =>
        api.request<{ data: TicketDetail }>({
          path: 'tickets',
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
      if (reason === 'FILE_NOT_ATTACHABLE') {
        pending.markNotAttachable(unattachableFiles(error));
      } else if (reason === 'TOO_MANY_ATTACHMENTS') {
        form.setError('root', {
          type: 'files',
          message: t('attachments.tooManyOnSend', {
            max: pending.policy?.maxFiles ?? pending.items.length,
          }),
        });
      } else if (reason === 'DEFAULT_SERVICE_REQUIRED') {
        // The catalog is empty: retrying cannot help, so the message says what to set up (and where, below).
        form.setError('root', { type: 'noService' });
      } else if (reason === 'COMPANY_INACTIVE') {
        form.setError('company', {
          message: t('tickets.form.companyInactive'),
        });
      } else if (reason === 'COMPANY_INVALID' || fields.includes('companyId')) {
        form.setError('company', { message: t('tickets.form.companyInvalid') });
      } else if (reason === 'CONTACT_INVALID' || fields.includes('contactId')) {
        form.setError('contact', { message: t('tickets.form.contactInvalid') });
      } else if (reason === 'OWNER_INVALID' || fields.includes('ownerId')) {
        form.setError('owner', { message: t('support.ownerInvalid') });
      } else if (reason === 'TAG_INVALID' || fields.includes('tagIds')) {
        form.setError('tagIds', { message: t('tickets.form.tagInvalid') });
      } else if (fields.includes('title')) {
        form.setError('title', { message: t('tickets.form.titleRequired') });
      } else if (statusOf(error) === 401) {
        form.setError('root', { type: 'sessionExpired' });
      } else {
        form.setError('root', {
          type: statusOf(error) === 403 ? 'forbidden' : 'failed',
          message:
            statusOf(error) === 403
              ? t('support.error.forbidden')
              : t('tickets.form.failed'),
        });
      }
      return;
    }
    opened(created);
  }

  function opened(created: {
    readonly id: string;
    readonly number: number;
  }): void {
    createdRef.current = true;
    onSubmittingChange(false);
    onDirtyChange(false);
    toaster.show({
      type: 'success',
      title: t('tickets.create.created', {
        number: format.number(created.number),
      }),
    });
    reload();
    // The new ticket opens over the same view, in place of this dialog; its title takes the focus (design I-3).
    void navigate(
      {
        // Opened over a ticket, this route is a level further down than over a list.
        pathname: `${location.pathname.endsWith('/new-ticket') ? '../../' : '../'}${encodeURIComponent(created.id)}`,
        search: location.search,
      },
      { relative: 'path', replace: true, state: { focusTitle: true } },
    );
  }

  /** `input` repeats a create whose result is unknown, exactly as it was sent (same operation key). */
  async function resend(input: NewTicketInput): Promise<void> {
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

  /** The tickets as the server has them: one of this company and contact, with this title, made since the attempt? */
  async function check(
    original: OriginalAttempt<NewTicketInput> | undefined,
  ): Promise<'found' | 'notFound'> {
    reload();
    if (!original) return 'notFound';
    const { input } = original;
    const { data } = await api.request<{ data: TicketSummary[] }>({
      path: 'tickets',
      query: {
        view: 'all',
        q: input.title,
        companyId: input.companyId,
        sort: 'createdAt',
        order: 'desc',
      },
    });
    const row = data.find(
      (item) =>
        item.title === input.title &&
        item.contact?.id === input.contactId &&
        recordedSince(item.createdAt, original),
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
    // Files still uploading or failed hold Create; the line under Attachments says why (I7).
    if (pending.blocking) return;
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
  const priorityItems = PRIORITIES.map((value) => ({
    value,
    label: t(`services.priority.${value}`),
  }));
  const ownerItems = [
    ...(me ? [{ value: me.id, label: t('tickets.create.ownerMe') }] : []),
    { value: NOBODY, label: t('tickets.unassigned') },
  ];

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
        ) : rootError?.type === 'noService' ? (
          manageServices.can ? (
            <>
              {t('tickets.form.noService')}
              <SentenceGap />
              <Link
                to='/settings/services'
                className='font-medium hover:text-primary'
              >
                {t('tickets.form.noServiceOpenCatalog')}
              </Link>
            </>
          ) : (
            t('tickets.form.noServiceAskAdmin')
          )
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
          name='company'
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor={`${FORM_ID}-company`}>
                {t('tickets.fields.company')}
                <RequiredMark />
              </FieldLabel>
              {fixedCompany ? (
                // Opened from a record that fixes the company: shown as a locked picker.
                <RemotePicker
                  id={`${FORM_ID}-company`}
                  name='company'
                  path='ticketOptions/companies'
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
                  path='ticketOptions/companies'
                  mark={companyMark}
                  value={field.value}
                  onChange={(value) => {
                    field.onChange(value);
                    form.setValue('contact', null);
                    // The contact belongs to the company: choose it next.
                    if (value)
                      requestAnimationFrame(() =>
                        document.getElementById(`${FORM_ID}-contact`)?.focus(),
                      );
                  }}
                  onBlur={field.onBlur}
                  invalid={fieldState.invalid}
                  placeholder={t('tickets.create.companyPlaceholder')}
                />
              )}
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name='contact'
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor={`${FORM_ID}-contact`}>
                {t('tickets.fields.contact')}
                <RequiredMark />
              </FieldLabel>
              {fixedContact ? (
                // Opened from a record that fixes the contact: shown as a locked picker.
                <RemotePicker
                  id={`${FORM_ID}-contact`}
                  name='contact'
                  path='ticketOptions/contacts'
                  mark={personMark}
                  value={fixedContact}
                  onChange={() => undefined}
                  placeholder=''
                  disabled
                />
              ) : (
                <RemotePicker
                  key={company?.id ?? 'none'}
                  id={`${FORM_ID}-contact`}
                  name='contact'
                  path='ticketOptions/contacts'
                  mark={personMark}
                  query={company ? { companyId: company.id } : undefined}
                  disabled={!company}
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  invalid={fieldState.invalid}
                  placeholder={
                    company
                      ? t('tickets.create.contactPlaceholder')
                      : t('tickets.create.contactNeedsCompany')
                  }
                />
              )}
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name='title'
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid} data-wide>
              <div className='flex items-center justify-between gap-3'>
                <FieldLabel htmlFor={`${FORM_ID}-title`}>
                  {t('tickets.fields.title')}
                  <RequiredMark />
                </FieldLabel>
                <NameCounter max={TICKET_TITLE_MAX} value={field.value} />
              </div>
              <Input
                {...field}
                id={`${FORM_ID}-title`}
                maxLength={nameMaxLength(TICKET_TITLE_MAX, 255)}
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
          name='description'
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <div className='flex items-center justify-between gap-3'>
                <FieldLabel htmlFor={`${FORM_ID}-description`}>
                  {t('tickets.fields.description')}
                </FieldLabel>
                <NameCounter max={REQUEST_TEXT_MAX} value={field.value} />
              </div>
              <DescriptionEditor
                ref={field.ref}
                id={`${FORM_ID}-description`}
                label={t('tickets.fields.description')}
                placeholder={t('tickets.create.descriptionPlaceholder')}
                value={field.value}
                onChange={field.onChange}
                pending={pending}
                invalid={fieldState.invalid}
              />
              <AttachFilesField pending={pending} hideButton hideDone />
              {sendBlockedReason(pending, t) ? (
                <FieldDescription>
                  {sendBlockedReason(pending, t)}
                </FieldDescription>
              ) : null}
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
        <div className='grid gap-4 sm:grid-cols-2'>
          <Controller
            control={form.control}
            name='priority'
            render={({ field }) => (
              <Field>
                <FieldLabel htmlFor={`${FORM_ID}-priority`}>
                  {t('tickets.fields.priority')}
                </FieldLabel>
                <Select
                  items={priorityItems}
                  value={field.value}
                  onValueChange={(value: string | null) => {
                    if (value) field.onChange(value);
                  }}
                >
                  <SelectTrigger id={`${FORM_ID}-priority`} className='w-full'>
                    <SelectValue>
                      {(value: Priority) => (
                        <span className='flex min-w-0 items-center gap-2'>
                          <PriorityMark priority={value} />
                          {t(`services.priority.${value}`)}
                        </span>
                      )}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent className={SELECT_CONTENT}>
                    <SelectGroup>
                      {priorityItems.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          <span className='flex min-w-0 items-center gap-2'>
                            <PriorityMark priority={item.value} />
                            {item.label}
                          </span>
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
            name='tagIds'
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor={`${FORM_ID}-tags`}>
                  {t('tickets.fields.tags')}
                </FieldLabel>
                <PropertyMultiSelect
                  id={`${FORM_ID}-tags`}
                  labels={labels}
                  options={(ticketOptions.options?.tags ?? []).map((tag) => ({
                    value: tag.id,
                    label: tag.name,
                    render: <TagBadge tag={tag} />,
                  }))}
                  value={field.value}
                  onChange={field.onChange}
                  aria-label={t('tickets.fields.tags')}
                />
                {ticketOptions.error ? (
                  <div className='flex flex-wrap items-center gap-2 text-sm text-destructive'>
                    <span>{t('tickets.options.failed')}</span>
                    <Button
                      type='button'
                      variant='outline'
                      size='sm'
                      onClick={ticketOptions.reload}
                    >
                      {t('status.retry')}
                    </Button>
                  </div>
                ) : null}
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
        </div>
        <Controller
          control={form.control}
          name='owner'
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor={`${FORM_ID}-owner`}>
                {t('tickets.fields.owner')}
              </FieldLabel>
              {assign.can ? (
                <RemotePicker
                  id={`${FORM_ID}-owner`}
                  name='owner'
                  path='supportAssignees'
                  mark={personMark}
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  invalid={fieldState.invalid}
                  placeholder={t('tickets.unassigned')}
                />
              ) : (
                <Select
                  items={ownerItems}
                  value={field.value?.id ?? NOBODY}
                  onValueChange={(value: string | null) =>
                    field.onChange(value && value !== NOBODY ? me : null)
                  }
                >
                  <SelectTrigger
                    id={`${FORM_ID}-owner`}
                    data-field-path='owner'
                    className='w-full'
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className={SELECT_CONTENT}>
                    <SelectGroup>
                      {ownerItems.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              )}
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
      </FieldGroup>
    </FeedbackForm>
  );
}
