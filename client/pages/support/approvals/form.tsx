import { useApiClient, useToaster } from '@nocobase/app-client';
import { useApprovalApi } from '@nocobase/app-plugin-approvals/client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import {
  type FormEvent,
  type ReactElement,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useLocation, useNavigate } from 'react-router';

import { FeedbackForm } from '#components/feedback-form';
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
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#components/ui/select';
import { Input } from '#components/ui/input';
import { Spinner } from '#components/ui/spinner';
import { Tooltip, TooltipContent, TooltipTrigger } from '#components/tooltip';
import { useRouteOverlay } from '#components/use-route-overlay';
import { FIELD_GRID } from '#components/form-grid';
import { useListData } from '#hooks/use-list-data';

import { reasonOf, statusOf } from '../errors.js';
import { AttachFilesField } from '../attachments/attach-files-field.js';
import { DescriptionEditor } from '../attachments/lazy-description-editor.js';
import { sendBlockedReason } from '../attachments/drop.js';
import { inlineFileIds } from '../attachments/inline-files.js';
import { usePendingFiles } from '../attachments/use-pending-files.js';
import { LoadError } from '../load-error.js';
import { personMark } from '../option-marks.js';
import { RemotePicker } from '../remote-picker.js';
import { RequiredMark } from '../required-mark.js';
import { FormSkeleton } from '../skeletons.js';
import { SELECT_CONTENT } from '../tickets/filter-select.js';
import { ticketOption } from '../tasks/ticket-option.js';
import type { Named } from '../types.js';
import { UnknownOutcome } from '../unknown-outcome.js';
import {
  type OriginalAttempt,
  recordedSince,
  usePendingOutcome,
} from '../use-pending-outcome.js';
import { descriptionProblem } from './description-problem.js';
import { useApprovalFormat } from './format.js';
import {
  APPROVAL_ITEMS,
  type ApprovalDetail,
  type ApprovalSummary,
  isApplicantState,
  type ReturnedRun,
  SUPPORT_APPROVAL_KEY,
  ticketRefKey,
} from './types.js';
import { useApprovalFiles } from './use-approval-files.js';
import { readApproval } from './use-approval-save.js';
import { NameCounter, NameLabel } from '../name-input.js';
import { REQUEST_TEXT_MAX } from '../name-width.js';

const FORM_ID = 'approval-form';
const INLINE_FORM_ID = 'approval-inline-form';
const SUBMIT = 'submit';

export type ApprovalFormMode =
  | {
      readonly kind: 'new';
      /** Fixed when the dialog opens over a ticket page. */
      readonly ticket?: {
        readonly id: string;
        readonly number: number;
        readonly title: string;
        readonly owner?: Named | null;
      };
      readonly onCreated: (
        approval: ApprovalDetail,
        close: () => Promise<void>,
      ) => void;
    }
  | {
      readonly kind: 'edit';
      readonly approvalId: string;
      readonly number: number;
      /** Sent back by an approver: what is saved is no longer a draft. */
      readonly returned: boolean;
      readonly onSaved: (
        approval: ApprovalDetail,
        close: () => Promise<void>,
      ) => void;
    };

/** A ticket as the picker shows it: its number before its title. */
type TicketChoice = Named & {
  readonly number?: number;
  /** Its owner, the approval's owner: shown, never chosen. */
  readonly owner?: Named | null;
};

/** `GET /approvalTicketOptions`. */
type TicketOptionRow = Parameters<typeof ticketOption>[0] & {
  readonly number: number;
  readonly owner: Named | null;
};

interface Values {
  readonly ticket: TicketChoice | null;
  readonly item: string | null;
  /** As typed: a number with up to two decimals, or nothing. */
  readonly amount: string;
  readonly description: string;
}

type Errors = Partial<
  Record<'ticket' | 'item' | 'amount' | 'description', string>
>;

/** The definition a document is submitted to, read just before it is sent. */
interface Version {
  readonly versionId: string;
  readonly revision: number;
}
/** What is sent: everything on creating, the changed fields on editing. */
interface CreateInput {
  readonly kind: 'create';
  readonly version: Version;
  readonly refKey: string;
  readonly values: Readonly<Record<string, unknown>>;
  readonly submit: boolean;
}
interface UpdateInput {
  readonly kind: 'update';
  /** A draft's submission names the definition; one returned keeps the one it was submitted to. */
  readonly version?: Version;
  /** The round a returned one came back from: a resubmission names it. */
  readonly returnedRun?: ReturnedRun;
  readonly values: Readonly<Record<string, unknown>>;
  readonly submit: boolean;
}
type FormInput = CreateInput | UpdateInput;

type State = 'loading' | 'ready' | 'gone' | 'failed';

/**
 * New approval / Edit approval: a `RouteDialog` at the default width (a picker and four fields).
 * Save draft needs the ticket and the item; Submit also the description. Who decides is the approval definition's to
 * say (`approvals/support-request/`), so nobody is picked. Enter saves the draft; Submit is its
 * own button and never fires from Enter (§12).
 */
export function ApprovalFormDialog({
  mode,
}: {
  readonly mode: ApprovalFormMode;
}): ReactElement {
  const { t } = useTranslation();
  const format = useApprovalFormat();
  const [submitting, setSubmitting] = useState<'draft' | 'submit' | null>(null);
  const [state, setState] = useState<State>(
    mode.kind === 'edit' ? 'loading' : 'ready',
  );
  const [blocked, setBlocked] = useState(false);
  const title =
    mode.kind === 'edit'
      ? t('approvals.form.editTitle', { number: format.number(mode.number) })
      : t('approvals.form.newTitle');
  return (
    // Leaving with changes asks first, by every way out: the dialog's own question, from the form's values.
    <RouteDialog
      title={title}
      footer={
        <Footer
          state={state}
          submitting={submitting}
          blocked={blocked}
          returned={mode.kind === 'edit' && mode.returned}
        />
      }
    >
      <DialogApprovalForm
        mode={mode}
        onState={setState}
        onBlocked={setBlocked}
        onSubmittingChange={setSubmitting}
      />
    </RouteDialog>
  );
}

/**
 * The form inside its dialog, which it leaves by going back to the dialog's parent, as closing it does: a save leaves
 * from within the form's submission, while `close()` does nothing.
 */
function DialogApprovalForm(
  props: Omit<Parameters<typeof ApprovalForm>[0], 'formId' | 'close'>,
): ReactElement {
  const navigate = useNavigate();
  const location = useLocation();
  const leave = useCallback(
    () =>
      Promise.resolve(
        navigate(
          { pathname: '..', search: location.search },
          { replace: true },
        ),
      ),
    [navigate, location.search],
  );
  return <ApprovalForm {...props} formId={FORM_ID} close={leave} />;
}

/**
 * New approval at the head of the approvals list, as a new task is at the head of the tasks list: the same form and
 * checks as the dialog's, its fields named by their placeholders, in rows, with Cancel, Save draft and Submit for
 * approval at the end of the last. The ticket is any the person handles; saving folds it up.
 */
export function ApprovalInlineForm({
  onCreated,
  onClose,
}: {
  readonly onCreated: (approval: ApprovalDetail) => void;
  readonly onClose: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const [submitting, setSubmitting] = useState<'draft' | 'submit' | null>(null);
  const [blocked, setBlocked] = useState(false);
  const close = async () => onClose();
  const disabled = submitting !== null || blocked;
  return (
    <div
      role='group'
      aria-label={t('approvals.new')}
      className='-mx-4 sm:-mx-6 flex flex-col gap-2 border-b bg-tint px-4 sm:px-6 py-3 md:-mx-8 md:px-8 [&_[data-slot=input-group]]:bg-background [&_[data-slot=rich-text-editor]]:bg-background [&_[data-slot=select-trigger]]:bg-background [&_input[data-slot=input]]:bg-background'
    >
      <ApprovalForm
        mode={{
          kind: 'new',
          onCreated: (approval, leave) => {
            onCreated(approval);
            void leave();
          },
        }}
        formId={INLINE_FORM_ID}
        close={close}
        compact
        onState={() => undefined}
        onBlocked={setBlocked}
        onSubmittingChange={setSubmitting}
        actions={
          <>
            <Button
              type='button'
              variant='ghost'
              disabled={submitting !== null}
              onClick={onClose}
            >
              {t('actions.cancel')}
            </Button>
            {/* First in tree order: Enter in a field saves the draft, as in the dialog. */}
            <Button
              type='submit'
              form={INLINE_FORM_ID}
              variant='outline'
              className='bg-background'
              disabled={disabled}
              focusableWhenDisabled
            >
              {submitting === 'draft' ? (
                <Spinner data-icon='inline-start' />
              ) : null}
              {t('approvals.actions.saveDraft')}
            </Button>
            <Button
              type='submit'
              form={INLINE_FORM_ID}
              value={SUBMIT}
              disabled={disabled}
              focusableWhenDisabled
            >
              {submitting === 'submit' ? (
                <Spinner data-icon='inline-start' />
              ) : null}
              {t('approvals.actions.submit')}
            </Button>
          </>
        }
      />
    </div>
  );
}

function Footer({
  state,
  submitting,
  blocked,
  returned,
}: {
  readonly state: State;
  readonly submitting: 'draft' | 'submit' | null;
  /** The items did not load, or a conflict waits for Load latest: saving would fail (I7: the reason shows above). */
  readonly blocked: boolean;
  readonly returned: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const { close, isClosing } = useRouteOverlay();
  if (state === 'gone')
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
  const disabled = state !== 'ready' || submitting !== null || blocked;
  return (
    <>
      <Button
        type='button'
        variant='outline'
        disabled={submitting !== null}
        onClick={() => void close()}
      >
        {t('actions.cancel')}
      </Button>
      {/* First in tree order: Enter in a field submits as Save draft (the form's default button). */}
      <Button
        type='submit'
        form={FORM_ID}
        variant='outline'
        disabled={disabled}
        focusableWhenDisabled
      >
        {submitting === 'draft' ? <Spinner data-icon='inline-start' /> : null}
        {t(returned ? 'actions.save' : 'approvals.actions.saveDraft')}
      </Button>
      <Button
        type='submit'
        form={FORM_ID}
        value={SUBMIT}
        disabled={disabled}
        focusableWhenDisabled
      >
        {submitting === 'submit' ? <Spinner data-icon='inline-start' /> : null}
        {t('approvals.actions.submit')}
      </Button>
    </>
  );
}

function ApprovalForm({
  mode,
  formId,
  close,
  compact = false,
  actions,
  onState,
  onBlocked,
  onSubmittingChange,
}: {
  readonly mode: ApprovalFormMode;
  /** The form's id, which its buttons and fields are named by. */
  readonly formId: string;
  /** Leaves the form: the dialog closes, the list's row folds up. */
  readonly close: () => Promise<void>;
  /** The list's inline form: fields named by their placeholders, in rows, the owner left to the approval's page. */
  readonly compact?: boolean;
  /** The inline form's buttons, at the end of its last row. */
  readonly actions?: ReactNode;
  readonly onState: (state: State) => void;
  readonly onBlocked: (blocked: boolean) => void;
  readonly onSubmittingChange: (value: 'draft' | 'submit' | null) => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const approvals = useApprovalApi();
  const toaster = useToaster();
  const format = useApprovalFormat();
  const { session } = useAuthentication();
  const userId = session?.user.id;
  const editing = mode.kind === 'edit';
  const outcome = usePendingOutcome<FormInput>(
    editing
      ? `${userId}:support:${FORM_ID}:${mode.approvalId}`
      : `${userId}:support:${FORM_ID}:new`,
  );

  // The latest approval for an edit.
  const request = useListData<{ data: ApprovalDetail }>(
    editing ? `approvals/${encodeURIComponent(mode.approvalId)}` : '',
    { active: editing },
  );
  const [base, setBase] = useState<ApprovalDetail>();
  const [values, setValues] = useState<Values>(() => initialValues(mode));
  const [errors, setErrors] = useState<Errors>({});
  const [checking, setChecking] = useState(false);
  const [failure, setFailure] = useState<
    | 'failed'
    | 'session'
    | 'ticketDenied'
    | 'forbidden'
    | 'notDraft'
    | 'disabled'
    | 'noApprover'
    | undefined
  >();
  const [goneOnSave, setGoneOnSave] = useState(false);
  const foundRef = useRef<ApprovalDetail | undefined>(undefined);
  // The draft's files, uploaded to the approvals plugin: saved ones are kept chips, removed only when the draft is saved.
  const uploadOne = useApprovalFiles(editing ? mode.approvalId : undefined);
  const pending = usePendingFiles({
    kind: 'staff',
    keptInitial: true,
    uploadOne,
    onSessionExpired: () => setFailure('session'),
  });
  const { setLocked, reset: resetFiles } = pending;
  useEffect(() => {
    setLocked(outcome.unknown);
  }, [outcome.unknown, setLocked]);
  // Saved: its files are kept and nothing is unsaved. Closed without saving: new uploads go (best effort).
  const savedRef = useRef(false);
  const discardRef = useRef(pending.discard);
  useEffect(() => {
    discardRef.current = pending.discard;
  });
  useEffect(
    () => () => {
      if (!savedRef.current) discardRef.current();
    },
    [],
  );

  // Filled once from the approval as the server has it now, during render rather than in an effect.
  const loaded = request.data?.data;
  if (editing && loaded && !base) {
    setBase(loaded);
    setValues(valuesOf(loaded));
    resetFiles(loaded.files ?? [], true);
  }
  const notFound = goneOnSave || (editing && statusOf(request.error) === 404);
  // The dialogs open by URL, so the record's own abilities decide: an edit only of a draft the viewer
  // may edit. Otherwise it says so, with Close.
  const denied =
    editing && base && !base.can.edit
      ? isApplicantState(base.status)
        ? t('approvals.form.editForbidden')
        : t('approvals.form.notDraft')
      : undefined;
  useEffect(() => {
    if (denied || (editing && notFound)) onState('gone');
    else if (!editing || base) onState('ready');
    else onState(request.error ? 'failed' : 'loading');
  }, [denied, editing, notFound, request.error, base, onState]);
  const notDraft = failure === 'notDraft';
  useEffect(() => {
    onBlocked(notDraft);
  }, [notDraft, onBlocked]);

  function initialFields() {
    const start = editing
      ? base
        ? valuesOf(base)
        : values
      : initialValues(mode);
    const startFiles = (editing ? (base?.files ?? []) : []).map(
      (file) => file.id,
    );
    const filesChanged =
      pending.items.length !== startFiles.length ||
      pending.items.some(
        (item) => !item.record || !startFiles.includes(item.record.id),
      );

    const startValues = {
      item: start.item,
      amount: start.amount,
      description: start.description,
      ticketId: start.ticket?.id,
      filesChanged: false,
    };

    return { startValues, filesChanged };
  }
  const { startValues, filesChanged } = initialFields();
  // For the dialog's own question: the values and what they started from; once saved, nothing is unsaved.
  const formValues = () =>
    savedRef.current
      ? startValues
      : {
          item: values.item,
          amount: values.amount,
          description: values.description,
          ticketId: values.ticket?.id,
          filesChanged,
        };

  function set<K extends keyof Values>(key: K, value: Values[K]): void {
    const next = { ...values, [key]: value };
    setValues(next);
    // After a failed attempt each field is checked again as it changes (T3.3); a new edit clears a stale failure.
    if (checking) setErrors(problems(next, intentRef.current));
    if (failure === 'failed') setFailure(undefined);
  }

  function problems(next: Values, submit: boolean): Errors {
    return {
      ticket: next.ticket ? undefined : t('approvals.form.ticketRequired'),
      item: next.item ? undefined : t('approvals.form.itemRequired'),
      amount:
        next.amount.trim() &&
        !/^\d{1,15}(\.\d{1,2})?$/u.test(next.amount.trim())
          ? t('approvals.form.amountInvalid')
          : undefined,
      description:
        descriptionProblem(next.description, t) ??
        (submit && !next.description.trim()
          ? t('approvals.form.descriptionRequired')
          : undefined),
    };
  }
  const intentRef = useRef(false);

  const order = ['ticket', 'item', 'amount', 'description'] as const;
  const fieldId = (name: (typeof order)[number]) => `${formId}-${name}`;
  function focusFirst(found: Errors): void {
    const first = order.find((name) => found[name]);
    if (first)
      requestAnimationFrame(() =>
        document.getElementById(fieldId(first))?.focus(),
      );
  }

  /** The fields as the approval keeps them; on editing, those that changed. */
  function valuesToSend(): Record<string, unknown> {
    const description = values.description.trim() ? values.description : null;
    const amount = values.amount.trim() || null;
    const attachments = pending.items.flatMap(({ record }) =>
      record
        ? [
            {
              fileId: record.id,
              filename: record.filename,
              mimeType: record.mimeType,
              size: record.size,
            },
          ]
        : [],
    );
    if (!base)
      return {
        item: values.item,
        ...(amount ? { amount } : {}),
        ...(description ? { description } : {}),
        ...(attachments.length ? { attachments } : {}),
      };
    return {
      ...(values.item !== base.item ? { item: values.item } : {}),
      ...(values.amount.trim() !== startValues.amount ? { amount } : {}),
      ...(description !== base.description ? { description } : {}),
      ...(filesChanged ? { attachments } : {}),
    };
  }

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent)
      .submitter as HTMLButtonElement | null;
    const asSubmit = submitter?.value === SUBMIT;
    intentRef.current = asSubmit;
    // Files still uploading or failed hold the save; the line under Attachments says why (I7).
    if (pending.blocking) return;
    const found = problems(values, asSubmit);
    if (Object.values(found).some(Boolean)) {
      setErrors(found);
      setChecking(true);
      focusFirst(found);
      return;
    }
    setErrors({});
    // The definition in force now, sent with the document so that it is never submitted to one the page has not seen.
    const needsVersion = !base || (asSubmit && base.status === 'draft');
    let version: Version | undefined;
    if (needsVersion) {
      onSubmittingChange(asSubmit ? 'submit' : 'draft');
      try {
        const form = await approvals.startForm(SUPPORT_APPROVAL_KEY);
        version = { versionId: form.versionId, revision: form.revision };
      } catch (error: unknown) {
        onSubmittingChange(null);
        fail(error);
        return;
      }
    }
    if (base)
      await send({
        kind: 'update',
        ...(version ? { version } : {}),
        ...(!version && base.returnedRun
          ? { returnedRun: base.returnedRun }
          : {}),
        values: valuesToSend(),
        submit: asSubmit,
      });
    else if (version && values.ticket?.number !== undefined)
      await send({
        kind: 'create',
        version,
        refKey: ticketRefKey(values.ticket.number),
        values: valuesToSend(),
        submit: asSubmit,
      });
  }

  /** Sends a create or an edit; `again` repeats one whose result is unknown, exactly as it was. */
  async function send(input: FormInput): Promise<void> {
    onSubmittingChange(input.submit ? 'submit' : 'draft');
    setFailure(undefined);
    try {
      // Read back within the attempt: a reply lost at either step is sent again with the same key, which repeats nothing.
      const saved = await outcome.run(input, async (requestId) =>
        readApproval(api, await write(input, requestId)),
      );
      if (saved) done(saved, input.submit);
    } catch (error: unknown) {
      fail(error);
    } finally {
      onSubmittingChange(null);
    }
  }

  /** Writes it through the approvals plugin; answers the approval's id. */
  async function write(input: FormInput, requestId: string): Promise<string> {
    if (input.kind === 'create') {
      const body = {
        ...input.version,
        values: input.values,
        submit: input.submit,
        refKey: input.refKey,
        requestId,
      };
      return (await approvals.createDocument(SUPPORT_APPROVAL_KEY, body)).id;
    }
    const id = mode.kind === 'edit' ? mode.approvalId : '';
    if (input.submit)
      await approvals.documentAction(
        id,
        input.version ? 'submit' : 'resubmit',
        {
          ...(input.version ?? input.returnedRun),
          values: input.values,
          requestId,
        },
      );
    else if (Object.keys(input.values).length)
      await approvals.updateDocument(id, input.values);
    return id;
  }

  function fail(error: unknown): void {
    const status = statusOf(error);
    const reason = reasonOf(error) ?? '';
    if (status === 401) setFailure('session');
    else if (
      reason === 'TICKET_HANDLE_DENIED' ||
      reason === 'TICKET_NOT_FOUND' ||
      reason === 'TICKET_MERGED'
    )
      setFailure('ticketDenied');
    else if (
      reason === 'INVALID_DOCUMENT_STATE' ||
      // Returned again, or taken back, since this form read it: only the approval as it is now can be sent.
      (reason === 'DOCUMENT_CHANGED' && base?.status === 'returned')
    )
      setFailure('notDraft');
    else if (reason === 'NO_ASSIGNEE' || reason === 'ASSIGNEE_UNAVAILABLE')
      setFailure('noApprover');
    else if (
      reason === 'APPROVAL_DISABLED' ||
      reason === 'APPROVAL_FLOW_NOT_FOUND'
    )
      setFailure('disabled');
    else if (status === 404 && editing) setGoneOnSave(true);
    // A refusal a retry cannot change: said without "try again".
    else if (status === 403) setFailure('forbidden');
    else setFailure('failed');
  }

  function done(saved: ApprovalDetail, submitted: boolean): void {
    savedRef.current = true;
    const number = format.number(saved.number);
    toaster.show({
      type: 'success',
      title: submitted
        ? saved.status === 'running' && saved.approvers.length
          ? t('approvals.toast.submitted', {
              number,
              name: format.names(saved.approvers.map((person) => person.name)),
            })
          : t('approvals.toast.submittedNoName', { number })
        : t('approvals.toast.saved', { number }),
    });
    if (mode.kind === 'edit') mode.onSaved(saved, close);
    else mode.onCreated(saved, close);
  }

  /** The approval as the server has it: is the attempt there? */
  async function check(
    original: OriginalAttempt<FormInput> | undefined,
  ): Promise<'found' | 'notFound' | 'unclear'> {
    if (!original) return 'unclear';
    const { input } = original;
    if (mode.kind === 'edit') {
      const latest = await readApproval(api, mode.approvalId);
      const there = input.submit
        ? !isApplicantState(latest.status)
        : recordedSince(latest.updatedAt, original) && holds(latest, input);
      if (!there) return 'notFound';
      foundRef.current = latest;
      return 'found';
    }
    const { data } = await api.request<{ data: ApprovalSummary[] }>({
      path: 'approvals',
      query: { view: 'mine', sort: 'number', order: 'desc' },
    });
    const row = data.find(
      (candidate) =>
        candidate.item === input.values.item &&
        candidate.ticket?.id === values.ticket?.id &&
        isApplicantState(candidate.status) !== input.submit &&
        recordedSince(candidate.createdAt, original),
    );
    if (!row) return 'notFound';
    foundRef.current = await readApproval(api, row.id);
    return 'found';
  }

  function renderUnavailable() {
    if (editing && (notFound || (request.error && !base)))
      return (
        <LoadError
          error={notFound ? undefined : request.error}
          notFound={notFound}
          notFoundMessage={t('approvals.error.notFound')}
          onRetry={request.reload}
        />
      );
    if (editing && !base) return <FormSkeleton fields={4} />;
    if (denied)
      return (
        <Alert>
          <AlertDescription>{denied}</AlertDescription>
        </Alert>
      );

    return null;
  }
  const unavailable = renderUnavailable();
  if (unavailable) return unavailable;
  function renderFailure() {
    if (failure === 'session') return <SessionExpiredAlert inline />;
    const words =
      failure === 'forbidden' || failure === 'ticketDenied'
        ? t(`approvals.form.${failure}`)
        : failure === 'notDraft'
          ? t('approvals.form.notDraft')
          : failure === 'noApprover' || failure === 'disabled'
            ? t(`approvals.submitConfirm.${failure}`)
            : undefined;
    if (words)
      return (
        <Alert variant='destructive'>
          <AlertDescription>{words}</AlertDescription>
        </Alert>
      );
    if (failure === 'failed' && !outcome.unknown)
      return (
        <Alert variant='destructive'>
          <AlertDescription>{t('approvals.form.failed')}</AlertDescription>
        </Alert>
      );
    return null;
  }

  function renderTicket() {
    // An approval keeps its ticket: started from a ticket's page, once saved, or copied for the same one.
    const ticketLocked = mode.kind !== 'new' || Boolean(mode.ticket);

    return (
      <Field
        data-wide
        data-invalid={errors.ticket ? true : undefined}
        className={
          compact ? 'order-3 w-full sm:w-auto sm:min-w-56 sm:flex-1' : undefined
        }
      >
        <FieldLabel
          htmlFor={fieldId('ticket')}
          className={compact ? 'sr-only' : undefined}
        >
          {t('approvals.fields.ticket')}
          <RequiredMark />
        </FieldLabel>
        {/* As a new task's linked tickets are picked: the number before the title, and fixed when opened from one. */}
        <RemotePicker
          id={fieldId('ticket')}
          name='ticket'
          path='approvalTicketOptions'
          value={values.ticket}
          onChange={(ticket) => set('ticket', ticket)}
          invalid={Boolean(errors.ticket)}
          disabled={ticketLocked}
          placeholder={t('approvals.form.ticketPlaceholder')}
          mark={(option) => {
            const { number } = option as TicketChoice;
            return number === undefined ? null : (
              <span className='shrink-0 text-muted-foreground tabular-nums'>
                {format.ticketNumber(number)}
              </span>
            );
          }}
          // With its status after the title, as a new task's ticket options.
          toOption={(row: TicketOptionRow) => ({
            ...ticketOption(row, { number: format.ticketNumber }),
            number: row.number,
            owner: row.owner,
          })}
        />
        {errors.ticket ? <FieldError>{errors.ticket}</FieldError> : null}
      </Field>
    );
  }

  function renderItem() {
    const itemOptions = APPROVAL_ITEMS.map((key) => ({
      value: key,
      label: format.itemName(key),
    }));
    return (
      <Field
        data-invalid={errors.item ? true : undefined}
        className={compact ? 'order-4 w-full sm:w-48' : undefined}
      >
        <FieldLabel
          htmlFor={fieldId('item')}
          className={compact ? 'sr-only' : undefined}
        >
          {t('approvals.fields.item')}
          <RequiredMark />
        </FieldLabel>
        <Select
          items={itemOptions}
          value={values.item}
          onValueChange={(value: string | null) => set('item', value)}
        >
          <SelectTrigger
            id={fieldId('item')}
            className='w-full'
            aria-invalid={errors.item ? true : undefined}
          >
            <SelectValue>
              {(value: string | null) =>
                value ? (
                  format.itemName(value)
                ) : (
                  <span className='text-muted-foreground'>
                    {t('approvals.form.itemPlaceholder')}
                  </span>
                )
              }
            </SelectValue>
          </SelectTrigger>
          <SelectContent className={SELECT_CONTENT}>
            <SelectGroup>
              {itemOptions.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
        {errors.item ? <FieldError>{errors.item}</FieldError> : null}
      </Field>
    );
  }

  function renderAmount() {
    return (
      <Field
        data-invalid={errors.amount ? true : undefined}
        className={compact ? 'order-5 w-full sm:w-40' : undefined}
      >
        <FieldLabel
          htmlFor={fieldId('amount')}
          className={compact ? 'sr-only' : undefined}
        >
          {t('approvals.fields.amount')}
        </FieldLabel>
        <Input
          id={fieldId('amount')}
          inputMode='decimal'
          autoComplete='off'
          value={values.amount}
          placeholder={compact ? t('approvals.form.amountInline') : '0.00'}
          aria-invalid={errors.amount ? true : undefined}
          onChange={(event) => set('amount', event.target.value)}
        />
        {errors.amount ? <FieldError>{errors.amount}</FieldError> : null}
      </Field>
    );
  }

  function renderDescription() {
    return (
      <Field
        data-wide
        data-invalid={errors.description ? true : undefined}
        className={compact ? 'order-1 basis-full' : undefined}
      >
        {/* Named by its placeholder in the inline form, for screen readers still by its label. */}
        <div className={compact ? 'sr-only' : 'contents'}>
          <NameLabel
            htmlFor={fieldId('description')}
            max={REQUEST_TEXT_MAX}
            value={values.description}
          >
            {t('approvals.fields.description')}
            <RequiredMark />
          </NameLabel>
        </div>
        {/* Rich text, as a ticket's or a task's: a file pasted, dropped or added from its toolbar goes where it is
              written about, and is one of the approval's files. */}
        <DescriptionEditor
          id={fieldId('description')}
          label={t('approvals.fields.description')}
          placeholder={
            compact ? t('approvals.form.descriptionPlaceholder') : undefined
          }
          value={values.description}
          pending={pending}
          invalid={Boolean(errors.description)}
          onChange={(next) => set('description', next)}
        />
        {/* The inline form hides the label and its counter: how much of the limit is used shows under the editor
              instead, once past it (read out by the label's own). */}
        {compact ? (
          <div aria-hidden='true' className='flex justify-end'>
            <NameCounter max={REQUEST_TEXT_MAX} value={values.description} />
          </div>
        ) : null}
        {/* No field of its own for files: the editor adds them. Under it, what the text does not show: one taken out
              of the text (or saved before files went in the text), still the approval's until removed. */}
        <AttachFilesField
          pending={pending}
          hideButton
          shownElsewhere={inlineFileIds(values.description)}
        />
        {sendBlockedReason(pending, t) ? (
          <FieldDescription>{sendBlockedReason(pending, t)}</FieldDescription>
        ) : null}
        {errors.description ? (
          <FieldError>{errors.description}</FieldError>
        ) : null}
      </Field>
    );
  }

  return (
    <FeedbackForm
      id={formId}
      noValidate
      values={formValues}
      savedValues={startValues}
      onSubmit={(event) => submit(event)}
    >
      <FieldGroup
        className={
          compact
            ? // In rows as the tasks list's inline form: what is not a field, or its buttons, takes a row of its own.
              'flex-row flex-wrap items-start gap-2 [&>:not([data-slot=field]):not([data-actions])]:basis-full'
            : FIELD_GRID
        }
      >
        <UnknownOutcome
          outcome={outcome}
          onResend={(input) => void send(input)}
          check={check}
          onReleased={(result) => {
            const found = foundRef.current;
            foundRef.current = undefined;
            if (result === 'committed' && found)
              done(found, !isApplicantState(found.status));
          }}
        />

        {renderFailure()}
        {/* A row of its own: a ticket's title is long. */}
        {renderTicket()}
        {renderItem()}
        {renderAmount()}
        {renderDescription()}
        {compact ? null : (
          <>
            {/* The approval's owner is its ticket's: shown, never chosen here. */}
            <Field>
              <FieldLabel htmlFor={`${formId}-owner`}>
                {t('approvals.fields.owner')}
              </FieldLabel>
              {/* Locked, so the pointer is told why: a disabled field takes no hover of its own. */}
              <Tooltip>
                <TooltipTrigger render={<div />}>
                  <RemotePicker
                    id={`${formId}-owner`}
                    name='owner'
                    path='approvalTicketOptions'
                    value={values.ticket?.owner ?? null}
                    onChange={() => undefined}
                    disabled
                    mark={personMark}
                    placeholder={
                      values.ticket
                        ? t('approvals.form.noOwner')
                        : t('approvals.form.ownerFromTicket')
                    }
                  />
                </TooltipTrigger>
                <TooltipContent className='max-w-64'>
                  {t('approvals.form.ownerLocked')}
                </TooltipContent>
              </Tooltip>
            </Field>
          </>
        )}
        {actions ? (
          <div
            data-actions
            className='order-6 ml-auto flex shrink-0 items-center gap-2 self-start'
          >
            {actions}
          </div>
        ) : null}
      </FieldGroup>
    </FeedbackForm>
  );
}

function ticketChoice(ticket: {
  readonly id: string;
  readonly number: number;
  readonly title: string;
  readonly owner?: Named | null;
}): TicketChoice {
  return {
    id: ticket.id,
    name: ticket.title,
    number: ticket.number,
    owner: ticket.owner ?? null,
  };
}

/** The values a new approval starts from; an edit's are filled in once it has loaded. */
function initialValues(mode: ApprovalFormMode): Values {
  return {
    ticket:
      mode.kind === 'new' && mode.ticket ? ticketChoice(mode.ticket) : null,
    item: null,
    amount: '',
    description: '',
  };
}

function valuesOf(approval: ApprovalDetail): Values {
  return {
    ticket: approval.ticket ? ticketChoice(approval.ticket) : null,
    item: approval.item,
    amount: approval.amount ?? '',
    description: approval.description ?? '',
  };
}

/** Whether the approval as the server has it carries what an edit sent: our write went through. */
function holds(latest: ApprovalDetail, { values }: FormInput): boolean {
  if ('item' in values && latest.item !== values.item) return false;
  if (
    'amount' in values &&
    Number(latest.amount ?? NaN) !== Number(values.amount ?? NaN) &&
    (latest.amount !== null || values.amount !== null)
  )
    return false;
  if ('description' in values && latest.description !== values.description)
    return false;
  if (!Array.isArray(values.attachments)) return true;
  const sent = values.attachments as readonly { readonly fileId: string }[];
  return (
    sent.length === latest.files.length &&
    sent.every(({ fileId }) => latest.files.some((file) => file.id === fileId))
  );
}
