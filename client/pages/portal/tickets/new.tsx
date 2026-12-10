import { useApiClient, useToaster } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import {
  type ReactElement,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react';
import { DescriptionEditor } from '../../support/attachments/description-editor.js';
import { NameCounter } from '../../support/name-input.js';
import {
  nameLimit,
  nameMaxLength,
  nameWidth,
  REQUEST_TEXT_MAX,
  TICKET_TITLE_MAX,
} from '../../support/name-width.js';
import {
  useLocation,
  useNavigate,
  useOutletContext,
  useParams,
} from 'react-router';

import { RouteDialog } from '#components/route-dialog';
import { SessionExpiredAlert } from '#components/session-expired-alert';
import { Alert, AlertDescription } from '#components/ui/alert';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '#components/ui/alert-dialog';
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
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#components/ui/select';
import { Spinner } from '#components/ui/spinner';
import { useRouteOverlay } from '#components/use-route-overlay';

import { isAccessDenied, usePortal } from '../../../layouts/portal-me.js';
import { AttachFilesField } from '../../support/attachments/attach-files-field.js';
import { sendBlockedReason } from '../../support/attachments/drop.js';
import { inlineFileIds } from '../../support/attachments/inline-files.js';
import { usePendingFiles } from '../../support/attachments/use-pending-files.js';
import {
  reasonOf,
  statusOf,
  unattachableFiles,
  violatedFields,
} from '../../support/errors.js';
import { RequiredMark } from '../../support/required-mark.js';
import { TICKET_IMPACTS } from '../../support/values.js';
import { useTicketFormat } from '../../support/tickets/format.js';
import { OwnDiscardQuestion } from '#components/discard-guard';
import { useDiscardGuard } from '../../support/tickets/use-discard-guard.js';
import { UnknownOutcome } from '../../support/unknown-outcome.js';
import {
  type OriginalAttempt,
  recordedSince,
  usePendingOutcome,
} from '../../support/use-pending-outcome.js';
import type {
  PortalListContext,
  PortalTicket,
  PortalTicketSummary,
} from '../types.js';

const FORM_ID = 'portal-new-form';

/** The form's value when the customer does not say how far it reaches: nothing is sent. */
const IMPACT_NONE = 'none';

interface NewTicketInput {
  readonly title: string;
  readonly description: string;
  /** Sent with the ticket (attachments design §3.4). */
  readonly fileIds?: readonly string[];
  /** How far the problem reaches; the administrators decide the priority it means. */
  readonly impact?: string;
}

/**
 * Route `new` over the list and over a ticket page (portal design §3.3): a customer's new ticket, title and what
 * happened. Success opens the new ticket over the list, with its title focused.
 */
export default function PortalNewTicketPage(): ReactElement {
  const { t } = useTranslation();
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const dirtyRef = useRef(false);
  const savedRef = useRef(false);
  const guard = useDiscardGuard(() => !submittingRef.current, dirtyRef);
  return (
    // The default width: the form now holds a list of files (I1; attachments design §3.4). Full width on a phone.
    <RouteDialog
      title={t('portal.new.title')}
      beforeClose={guard.beforeClose}
      footer={<Footer submitting={submitting} />}
    >
      <NewTicketForm
        onSubmittingChange={(value) => {
          submittingRef.current = value;
          setSubmitting(value);
        }}
        onDirtyChange={(dirty) => {
          dirtyRef.current = dirty && !savedRef.current;
        }}
        onDone={() => {
          savedRef.current = true;
          dirtyRef.current = false;
        }}
      />
      {/* This form asks its own question and navigates once saved: the overlay leaves the question to it. */}
      <OwnDiscardQuestion />
      <AlertDialog
        open={guard.dialog.open}
        onOpenChange={(next) => {
          if (!next) guard.dialog.onAnswer(false);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('portal.new.discardTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('portal.new.discardDescription')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('portal.new.keepEditing')}</AlertDialogCancel>
            <AlertDialogAction
              variant='destructive'
              onClick={() => guard.dialog.onAnswer(true)}
            >
              {t('portal.new.discard')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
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
      <Button
        type='submit'
        form={FORM_ID}
        disabled={submitting}
        focusableWhenDisabled
      >
        {submitting ? <Spinner data-icon='inline-start' /> : null}
        {submitting ? t('portal.new.creating') : t('portal.new.create')}
      </Button>
    </>
  );
}

interface Errors {
  readonly title?: string;
  readonly description?: string;
}

function NewTicketForm({
  onSubmittingChange,
  onDirtyChange,
  onDone,
}: {
  readonly onSubmittingChange: (submitting: boolean) => void;
  readonly onDirtyChange: (dirty: boolean) => void;
  readonly onDone: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const navigate = useNavigate();
  const location = useLocation();
  const format = useTicketFormat();
  const { scope = 'mine' } = useParams();
  const { session } = useAuthentication();
  const { accessEnded } = usePortal();
  const context = useOutletContext<Partial<PortalListContext> | undefined>();
  const outcome = usePendingOutcome<NewTicketInput>(
    `${session?.user.id}:portal:${FORM_ID}`,
  );
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [impact, setImpact] = useState(IMPACT_NONE);
  const [errors, setErrors] = useState<Errors>({});
  // Set by a failed submit: from then on each field is checked again as it changes (guideline T3.3).
  const [checking, setChecking] = useState(false);
  const [failure, setFailure] = useState<
    'failed' | 'sessionExpired' | 'noService'
  >();
  const entryRef = useRef(false);
  // The ticket a check found: opened as a created one once the operation is released.
  const foundRef = useRef<PortalTicketSummary | undefined>(undefined);
  const pending = usePendingFiles({
    kind: 'portal',
    onSessionExpired: () => setFailure('sessionExpired'),
  });
  const { setLocked } = pending;
  useEffect(() => {
    setLocked(outcome.unknown);
  }, [outcome.unknown, setLocked]);
  // Closed without submitting: the uploads go (best effort; the server's cleanup collects the rest).
  const createdRef = useRef(false);
  const discardRef = useRef(pending.discard);
  useEffect(() => {
    discardRef.current = pending.discard;
  });
  useEffect(
    () => () => {
      if (!createdRef.current) discardRef.current();
    },
    [],
  );
  const [filesError, setFilesError] = useState<string>();

  onDirtyChange(
    title.trim() !== '' ||
      description.trim() !== '' ||
      impact !== IMPACT_NONE ||
      pending.items.length > 0,
  );

  const impactItems = [
    { value: IMPACT_NONE, label: t('portal.new.impactNone') },
    ...TICKET_IMPACTS.map((value) => ({
      value,
      label: t(`tickets.impact.${value}`),
    })),
  ];

  const titleError = (value: string): string | undefined =>
    !value.trim()
      ? t('portal.new.titleRequired')
      : nameWidth(value) > TICKET_TITLE_MAX
        ? t('support.nameTooLong', nameLimit(TICKET_TITLE_MAX))
        : undefined;
  const descriptionError = (value: string): string | undefined =>
    !value.trim()
      ? t('portal.new.descriptionRequired')
      : nameWidth(value) > REQUEST_TEXT_MAX
        ? t('support.nameTooLong', nameLimit(REQUEST_TEXT_MAX))
        : undefined;

  /** `again` repeats a create whose result is unknown, exactly as it was sent (same operation key). */
  async function submit(again?: NewTicketInput): Promise<void> {
    if (entryRef.current) return;
    if (!again && pending.blocking) return;
    const found: Errors = again
      ? {}
      : {
          title: titleError(title),
          description: descriptionError(description),
        };
    if (found.title || found.description) {
      setErrors(found);
      setChecking(true);
      document
        .getElementById(
          found.title ? `${FORM_ID}-title` : `${FORM_ID}-description`,
        )
        ?.focus();
      return;
    }
    setFilesError(undefined);
    // The files the text holds: one taken out of it does not go with the ticket.
    const inline = inlineFileIds(description);
    const fileIds = pending.ids.filter((id) => inline.has(id));
    const json: NewTicketInput = again ?? {
      title: title.trim(),
      description,
      ...(fileIds.length > 0 ? { fileIds } : {}),
      ...(impact === IMPACT_NONE ? {} : { impact }),
    };
    entryRef.current = true;
    onSubmittingChange(true);
    setFailure(undefined);
    let created: PortalTicket;
    try {
      const result = await outcome.run(json, (key) =>
        api.request<{ data: PortalTicket }>({
          path: 'portal/tickets',
          method: 'POST',
          headers: { 'Idempotency-Key': key },
          json,
        }),
      );
      if (!result) return;
      created = result.data;
    } catch (error: unknown) {
      const fields = violatedFields(error);
      if (isAccessDenied(error)) accessEnded();
      else if (reasonOf(error) === 'FILE_NOT_ATTACHABLE')
        pending.markNotAttachable(unattachableFiles(error));
      else if (reasonOf(error) === 'TOO_MANY_ATTACHMENTS')
        setFilesError(
          t('attachments.tooManyOnSend', {
            max: pending.policy?.maxFiles ?? pending.items.length,
          }),
        );
      else if (
        (fields.includes('title') && titleError(title)) ||
        (fields.includes('description') && descriptionError(description))
      ) {
        // A field the server refused that also fails here: its own message under it, and the focus.
        const refused: Errors = {
          ...(fields.includes('title') ? { title: titleError(title) } : {}),
          ...(fields.includes('description')
            ? { description: descriptionError(description) }
            : {}),
        };
        setChecking(true);
        setErrors(refused);
        document
          .getElementById(
            refused.title ? `${FORM_ID}-title` : `${FORM_ID}-description`,
          )
          ?.focus();
      } else if (statusOf(error) === 401) setFailure('sessionExpired');
      // The provider has no service set up yet: nothing the customer can fix or retry, so say whom to ask.
      else if (reasonOf(error) === 'DEFAULT_SERVICE_REQUIRED')
        setFailure('noService');
      else setFailure('failed');
      return;
    } finally {
      entryRef.current = false;
      onSubmittingChange(false);
    }
    opened(created);
  }

  function opened(created: {
    readonly id: string;
    readonly number: number;
  }): void {
    createdRef.current = true;
    onDone();
    toaster.show({
      type: 'success',
      title: t('portal.new.created', { number: format.number(created.number) }),
    });
    context?.reload?.();
    // The new ticket opens over the list, also when created from a ticket page; its title takes the focus.
    void navigate(
      {
        pathname: `/portal/tickets/${encodeURIComponent(scope)}/${encodeURIComponent(created.id)}`,
        search: location.search,
      },
      { replace: true, state: { focusTitle: true } },
    );
  }

  /** The customer's tickets as the server has them: is one with this title, made since the attempt, there? */
  async function check(
    original: OriginalAttempt<NewTicketInput> | undefined,
  ): Promise<'found' | 'notFound'> {
    context?.reload?.();
    if (!original) return 'notFound';
    const { data } = await api.request<{ data: PortalTicketSummary[] }>({
      path: 'portal/tickets',
      query: { scope: 'mine', status: 'all', q: original.input.title },
    });
    const row = data.find(
      (item) =>
        item.title === original.input.title &&
        recordedSince(item.createdAt, original),
    );
    if (!row) return 'notFound';
    foundRef.current = row;
    return 'found';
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
        <UnknownOutcome
          outcome={outcome}
          onResend={(input) => void submit(input)}
          check={check}
          onReleased={(result) => {
            const row = foundRef.current;
            foundRef.current = undefined;
            if (result === 'committed' && row) opened(row);
          }}
        />
        {failure === 'sessionExpired' ? (
          <SessionExpiredAlert inline />
        ) : failure && !(failure === 'failed' && outcome.unknown) ? (
          <Alert variant='destructive'>
            <AlertDescription>
              {failure === 'noService'
                ? t('portal.new.noService')
                : t('portal.new.failed')}
            </AlertDescription>
          </Alert>
        ) : null}
        <Field data-invalid={errors.title ? true : undefined}>
          <LabelWithCounter>
            <FieldLabel htmlFor={`${FORM_ID}-title`}>
              {t('portal.new.fieldTitle')}
              <RequiredMark />
            </FieldLabel>
            <NameCounter max={TICKET_TITLE_MAX} value={title} />
          </LabelWithCounter>
          <Input
            id={`${FORM_ID}-title`}
            value={title}
            maxLength={nameMaxLength(TICKET_TITLE_MAX, 255)}
            autoComplete='off'
            aria-required='true'
            aria-invalid={errors.title ? true : undefined}
            onChange={(event) => {
              const next = event.target.value;
              setTitle(next);
              if (checking)
                setErrors((current) => ({
                  ...current,
                  title: titleError(next),
                }));
            }}
          />
          {errors.title ? <FieldError>{errors.title}</FieldError> : null}
        </Field>
        <Field data-invalid={errors.description ? true : undefined}>
          <LabelWithCounter>
            <FieldLabel htmlFor={`${FORM_ID}-description`}>
              {t('portal.new.fieldDescription')}
              <RequiredMark />
            </FieldLabel>
            <NameCounter max={REQUEST_TEXT_MAX} value={description} />
          </LabelWithCounter>
          <DescriptionEditor
            id={`${FORM_ID}-description`}
            label={t('portal.new.fieldDescription')}
            value={description}
            pending={pending}
            invalid={Boolean(errors.description)}
            onChange={(next) => {
              setDescription(next);
              if (checking)
                setErrors((current) => ({
                  ...current,
                  description: descriptionError(next),
                }));
            }}
          />
          <AttachFilesField pending={pending} hideButton hideDone />
          {sendBlockedReason(pending, t) ? (
            <FieldDescription>{sendBlockedReason(pending, t)}</FieldDescription>
          ) : null}
          {filesError ? <FieldError>{filesError}</FieldError> : null}
          {errors.description ? (
            <FieldError>{errors.description}</FieldError>
          ) : null}
        </Field>
        <Field>
          <FieldLabel htmlFor={`${FORM_ID}-impact`}>
            {t('portal.new.fieldImpact')}
          </FieldLabel>
          <Select
            items={impactItems}
            value={impact}
            onValueChange={(value: string | null) => {
              if (value) setImpact(value);
            }}
          >
            <SelectTrigger id={`${FORM_ID}-impact`} className='w-full'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {impactItems.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          <FieldDescription>{t('portal.new.impactHint')}</FieldDescription>
        </Field>
      </FieldGroup>
    </form>
  );
}

/** A field's label with how much it says on the right, above the field. */
function LabelWithCounter({
  children,
}: {
  readonly children: ReactNode;
}): ReactElement {
  return (
    <div className='flex items-center justify-between gap-3'>{children}</div>
  );
}
