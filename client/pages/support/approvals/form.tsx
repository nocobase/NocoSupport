import { useApiClient, useToaster } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import {
  type FormEvent,
  type ReactElement,
  useEffect,
  useRef,
  useState,
} from 'react';

import { RouteDialog } from '#components/route-dialog';
import { SessionExpiredAlert } from '#components/session-expired-alert';
import { Alert, AlertAction, AlertDescription } from '#components/ui/alert';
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
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '#components/ui/tooltip';
import { useRouteOverlay } from '#components/use-route-overlay';
import { FIELD_GRID } from '#components/form-grid';
import { useListData } from '#hooks/use-list-data';

import {
  changedRecord,
  reasonOf,
  statusOf,
  unattachableFiles,
  violatedFields,
} from '../errors.js';
import { AttachFilesField } from '../attachments/attach-files-field.js';
import { DescriptionEditor } from '../attachments/description-editor.js';
import { sendBlockedReason } from '../attachments/drop.js';
import { EntryFiles } from '../attachments/entry-files.js';
import {
  filesOutsideText,
  inlineFileIds,
} from '../attachments/inline-files.js';
import { usePendingFiles } from '../attachments/use-pending-files.js';
import { LoadError } from '../load-error.js';
import { personMark } from '../option-marks.js';
import { RemotePicker } from '../remote-picker.js';
import { RequiredMark } from '../required-mark.js';
import { FormSkeleton } from '../skeletons.js';
import { DiscardDialog } from '../tickets/discard-dialog.js';
import { SELECT_CONTENT } from '../tickets/filter-select.js';
import { ticketOption } from '../tasks/ticket-option.js';
import { useDiscardGuard } from '../tickets/use-discard-guard.js';
import type { Named } from '../types.js';
import { UnknownOutcome } from '../unknown-outcome.js';
import {
  type OriginalAttempt,
  recordedSince,
  usePendingOutcome,
} from '../use-pending-outcome.js';
import { amountInput, parseAmount, useApprovalFormat } from './format.js';
import {
  type ApprovalDetail,
  type ApprovalItem,
  type ApprovalSummary,
  type ApproverChoices,
  soleApprover,
} from './types.js';
import { NameLabel } from '../name-input.js';
import { nameLimit, nameWidth, REQUEST_TEXT_MAX } from '../name-width.js';

const FORM_ID = 'approval-form';
const SUBMIT = 'submit';

export type ApprovalFormMode =
  | {
      readonly kind: 'new';
      /** Fixed when the dialog opens over a ticket page (design §3.5). */
      readonly ticket?: {
        readonly id: string;
        readonly number: number;
        readonly title: string;
        readonly owner?: Named | null;
      };
      /** What an agent made of the customer's request, for the person to check before submitting. */
      readonly prefill?: {
        readonly itemKey: string;
        readonly amount: number | null;
        readonly description: string;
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
      readonly onSaved: (
        approval: ApprovalDetail,
        close: () => Promise<void>,
      ) => void;
    }
  | {
      readonly kind: 'copy';
      readonly source: ApprovalDetail;
      readonly onCreated: (
        approval: ApprovalDetail,
        close: () => Promise<void>,
      ) => void;
    };

/** The approver field: who, and whether the rules or the applicant chose (design §3.5). */
interface ApproverChoice {
  readonly person: Named | null;
  readonly source: 'rule' | 'manual' | null;
}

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
  readonly itemId: string | null;
  readonly amount: string;
  readonly description: string;
  readonly approver: ApproverChoice;
}

type Errors = Partial<
  Record<'ticket' | 'item' | 'amount' | 'description' | 'approver', string>
>;

/** What a create sends; an edit sends the changed fields with the version. */
interface CreateInput {
  readonly ticketId: string;
  readonly itemId: string;
  readonly amount: string | null;
  readonly description: string | null;
  readonly approverId?: string;
  readonly submit: boolean;
  /** New uploads (attachments design §3.7). */
  readonly fileIds?: readonly string[];
  /** Copy as new approval: the source's files are copied onto the new draft as its own. */
  readonly copyFilesFrom?: string;
}
interface UpdateInput {
  readonly version: number;
  readonly itemId?: string;
  readonly amount?: string | null;
  readonly description?: string | null;
  readonly approverId?: string | null;
  readonly submit: boolean;
  /** The draft's whole set of files, when it changed. */
  readonly fileIds?: readonly string[];
}
type FormInput = CreateInput | UpdateInput;

type State = 'loading' | 'ready' | 'gone' | 'failed';

/**
 * New approval / Edit approval / Copy as new approval (design §3.5, §3.6): a `RouteDialog` at the default width (a picker and five fields).
 * Save draft needs the ticket and the item; Submit also the description and an approver. Enter saves the draft; Submit is its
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
  const submittingRef = useRef(false);
  const dirtyRef = useRef(false);
  const savedRef = useRef(false);
  const guard = useDiscardGuard(() => !submittingRef.current, dirtyRef);
  const title =
    mode.kind === 'edit'
      ? t('approvals.form.editTitle', { number: format.number(mode.number) })
      : mode.kind === 'copy'
        ? t('approvals.form.copyTitle')
        : t('approvals.form.newTitle');
  return (
    <RouteDialog
      title={title}
      beforeClose={guard.beforeClose}
      footer={
        <Footer state={state} submitting={submitting} blocked={blocked} />
      }
    >
      <ApprovalForm
        mode={mode}
        onState={setState}
        onBlocked={setBlocked}
        onSubmittingChange={(value) => {
          submittingRef.current = value !== null;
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
      <DiscardDialog
        {...guard.dialog}
        title={
          mode.kind === 'edit'
            ? t('approvals.form.discardEditTitle', {
                number: format.number(mode.number),
              })
            : t('approvals.form.discardTitle')
        }
        description={t('approvals.form.discardDescription')}
      />
    </RouteDialog>
  );
}

function Footer({
  state,
  submitting,
  blocked,
}: {
  readonly state: State;
  readonly submitting: 'draft' | 'submit' | null;
  /** The items did not load, or a conflict waits for Load latest: saving would fail (I7: the reason shows above). */
  readonly blocked: boolean;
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
        {t('approvals.actions.saveDraft')}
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
  onState,
  onBlocked,
  onSubmittingChange,
  onDirtyChange,
  onDone,
}: {
  readonly mode: ApprovalFormMode;
  readonly onState: (state: State) => void;
  readonly onBlocked: (blocked: boolean) => void;
  readonly onSubmittingChange: (value: 'draft' | 'submit' | null) => void;
  readonly onDirtyChange: (dirty: boolean) => void;
  readonly onDone: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const format = useApprovalFormat();
  const { close } = useRouteOverlay();
  const { session } = useAuthentication();
  const userId = session?.user.id;
  const editing = mode.kind === 'edit';
  const outcome = usePendingOutcome<FormInput>(
    editing
      ? `${userId}:support:${FORM_ID}:${mode.approvalId}`
      : `${userId}:support:${FORM_ID}:new`,
  );

  // The latest approval for an edit (T3.8).
  const request = useListData<{ data: ApprovalDetail }>(
    editing ? `approvals/${encodeURIComponent(mode.approvalId)}` : '',
    { active: editing },
  );
  // The items a new approval may take; an edit also shows its own disabled item (design §3.5).
  const itemsRequest = useListData<{ data: ApprovalItem[] }>(
    'approvalItems?enabled=true',
  );
  const items = itemsRequest.data?.data;

  const [base, setBase] = useState<ApprovalDetail>();
  const [values, setValues] = useState<Values>(() => initialValues(mode));
  const [errors, setErrors] = useState<Errors>({});
  const [checking, setChecking] = useState(false);
  const [failure, setFailure] = useState<
    'failed' | 'session' | 'ticketDenied' | 'forbidden' | undefined
  >();
  const [changed, setChanged] = useState<ApprovalDetail>();
  const [goneOnSave, setGoneOnSave] = useState(false);
  const foundRef = useRef<ApprovalDetail | undefined>(undefined);
  // The draft's files (attachments design §3.7): saved ones are kept chips, removed only when the draft is saved.
  // A copy lists the source's files read-only: the server copies all of them onto the new draft (`copyFilesFrom`),
  // and any not wanted are removed afterwards in Edit.
  const pending = usePendingFiles({
    kind: 'staff',
    keptInitial: true,
    onSessionExpired: () => setFailure('session'),
  });
  const [filesError, setFilesError] = useState<string>();
  const { setLocked, reset: resetFiles } = pending;
  useEffect(() => {
    setLocked(outcome.unknown);
  }, [outcome.unknown, setLocked]);
  // Closed without saving: new uploads go (best effort); saved and copied files are kept.
  const savedFilesRef = useRef(false);
  const discardRef = useRef(pending.discard);
  useEffect(() => {
    discardRef.current = pending.discard;
  });
  useEffect(
    () => () => {
      if (!savedFilesRef.current) discardRef.current();
    },
    [],
  );
  const copiedIds = new Set(
    mode.kind === 'copy'
      ? (mode.source.files ?? []).map((file) => file.id)
      : [],
  );

  // Filled once from the approval as the server has it now, during render rather than in an effect.
  const loaded = request.data?.data;
  if (editing && loaded && !base) {
    setBase(loaded);
    setValues(valuesOf(loaded));
    resetFiles(loaded.files ?? [], true);
  }
  const notFound = goneOnSave || (editing && statusOf(request.error) === 404);
  // The dialogs open by URL, so the record's own abilities decide (design §2.4): an edit only of a draft the viewer
  // may edit, a copy only of a rejected or withdrawn approval the viewer may copy. Otherwise it says so, with Close.
  const denied =
    mode.kind === 'copy'
      ? mode.source.can.copy
        ? undefined
        : t('approvals.form.copyForbidden')
      : editing && base && !base.can.edit
        ? base.status === 'draft'
          ? t('approvals.form.editForbidden')
          : t('approvals.form.notDraft')
        : undefined;
  useEffect(() => {
    onState(
      denied
        ? 'gone'
        : !editing
          ? 'ready'
          : notFound
            ? 'gone'
            : request.error && !base
              ? 'failed'
              : base
                ? 'ready'
                : 'loading',
    );
  }, [denied, editing, notFound, request.error, base, onState]);
  // A copy does not take a disabled item: cleared once, with the reason under the field (design §3.6).
  const [copyChecked, setCopyChecked] = useState(false);
  if (mode.kind === 'copy' && items && !copyChecked) {
    setCopyChecked(true);
    if (values.itemId && !items.some((item) => item.id === values.itemId)) {
      setValues({ ...values, itemId: null });
      setErrors({ item: t('approvals.form.sourceItemDisabled') });
    }
  }
  // An agent's request names its item by key: chosen once the enabled items are known, if it is one of them.
  const [prefillChecked, setPrefillChecked] = useState(false);
  if (mode.kind === 'new' && mode.prefill && items && !prefillChecked) {
    setPrefillChecked(true);
    const item = items.find((entry) => entry.key === mode.prefill?.itemKey);
    if (item && !values.itemId) setValues({ ...values, itemId: item.id });
  }
  const itemsBlocked = !items;
  useEffect(() => {
    onBlocked(itemsBlocked || changed !== undefined);
  }, [itemsBlocked, changed, onBlocked]);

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
  onDirtyChange(
    values.itemId !== start.itemId ||
      values.amount !== start.amount ||
      values.description !== start.description ||
      values.ticket?.id !== start.ticket?.id ||
      values.approver.person?.id !== start.approver.person?.id ||
      filesChanged,
  );

  // Whom the item's approvers setting offers, 300 ms after the item settles (design §3.5).
  const previewQuery = values.itemId
    ? `approvals/approverPreview?itemId=${encodeURIComponent(values.itemId)}`
    : '';
  const [previewPath, setPreviewPath] = useState('');
  useEffect(() => {
    const timer = window.setTimeout(() => setPreviewPath(previewQuery), 300);
    return () => window.clearTimeout(timer);
  }, [previewQuery]);
  const preview = useListData<{ data: ApproverChoices }>(previewPath, {
    active: previewPath !== '',
  });
  const choices = previewPath ? preview.data?.data : undefined;
  const suggestedPerson = soleApprover(choices);
  // Several approvers set: the applicant picks one of them, so the picker lists only them.
  const offered = (choices?.approvers.length ?? 0) > 1 ? choices : undefined;
  // A setting-filled (or empty) approver follows the setting; a hand-picked one stays.
  const followsRules = values.approver.source !== 'manual';
  const shownApprover: Named | null = followsRules
    ? previewPath && !preview.loading
      ? suggestedPerson
      : values.approver.person
    : values.approver.person;

  function set<K extends keyof Values>(key: K, value: Values[K]): void {
    const next = { ...values, [key]: value };
    setValues(next);
    // After a failed attempt each field is checked again as it changes (T3.3); a new edit clears a stale failure.
    if (checking) setErrors(problems(next, intentRef.current));
    if (failure === 'failed') setFailure(undefined);
  }

  function problems(next: Values, submit: boolean): Errors {
    const amount = parseAmount(next.amount);
    const approver =
      next.approver.source === 'manual' ? next.approver.person : shownApprover;
    return {
      ticket: next.ticket ? undefined : t('approvals.form.ticketRequired'),
      item: !next.itemId
        ? t('approvals.form.itemRequired')
        : submit && items && !items.some((item) => item.id === next.itemId)
          ? t('approvals.form.itemDisabled')
          : undefined,
      amount:
        amount === undefined ? t('approvals.form.amountInvalid') : undefined,
      description:
        // Held as a ticket's description is, by width.
        nameWidth(next.description) > REQUEST_TEXT_MAX
          ? t('support.nameTooLong', nameLimit(REQUEST_TEXT_MAX))
          : submit && !next.description.trim()
            ? t('approvals.form.descriptionRequired')
            : undefined,
      approver:
        next.approver.person?.id === userId && next.approver.source === 'manual'
          ? t('approvals.form.approverSelf')
          : submit && !approver
            ? t('approvals.form.approverRequired')
            : undefined,
    };
  }
  const intentRef = useRef(false);

  const order = [
    'ticket',
    'item',
    'amount',
    'description',
    'approver',
  ] as const;
  const fieldId = (name: (typeof order)[number]) => `${FORM_ID}-${name}`;
  function focusFirst(found: Errors): void {
    const first = order.find((name) => found[name]);
    if (first)
      requestAnimationFrame(() =>
        document.getElementById(fieldId(first))?.focus(),
      );
  }

  function inputOf(submit: boolean): FormInput {
    const amount = parseAmount(values.amount) ?? null;
    const description = values.description.trim() ? values.description : null;
    const manual =
      values.approver.source === 'manual' ? values.approver.person : null;
    if (mode.kind === 'edit' && base)
      return {
        version: base.version,
        // The whole set, only when it changed: kept files stay, new uploads are attached, the rest let go.
        ...(filesChanged ? { fileIds: [...pending.ids] } : {}),
        ...(values.itemId && values.itemId !== base.item?.id
          ? { itemId: values.itemId }
          : {}),
        ...(amount !==
        (base.amount === null ? null : String(Number(base.amount)))
          ? { amount }
          : {}),
        ...(description !== base.description ? { description } : {}),
        // Null goes back to the rules; a hand-picked person is sent as picked.
        ...((manual?.id ?? null) !==
        (base.approverSource === 'manual' ? (base.approver?.id ?? null) : null)
          ? { approverId: manual?.id ?? null }
          : {}),
        submit,
      };
    return {
      ticketId: values.ticket?.id ?? '',
      itemId: values.itemId ?? '',
      amount,
      description,
      ...(manual ? { approverId: manual.id } : {}),
      submit,
      ...(pending.ids.length > 0 ? { fileIds: [...pending.ids] } : {}),
      ...(mode.kind === 'copy' && copiedIds.size > 0
        ? { copyFilesFrom: mode.source.id }
        : {}),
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
    await send(inputOf(asSubmit));
  }

  /** Sends a create or an edit; `again` repeats one whose result is unknown, exactly as it was. */
  async function send(input: FormInput): Promise<void> {
    onSubmittingChange(input.submit ? 'submit' : 'draft');
    setFailure(undefined);
    try {
      const result = await outcome.run(input, (key) =>
        'version' in input
          ? api.request<{ data: ApprovalDetail }>({
              path: `approvals/${encodeURIComponent(mode.kind === 'edit' ? mode.approvalId : '')}`,
              method: 'PATCH',
              json: input,
            })
          : api.request<{ data: ApprovalDetail }>({
              path: 'approvals',
              method: 'POST',
              headers: { 'Idempotency-Key': key },
              json: input,
            }),
      );
      if (!result) return;
      done(result.data, input.submit);
    } catch (error: unknown) {
      const latest = changedRecord<ApprovalDetail>(error);
      // A PATCH has no key: after an unknown outcome a retry answers 409 with the approval as our write left it.
      if (latest && 'version' in input && matches(latest, input)) {
        outcome.release('committed');
        done(latest, input.submit);
        return;
      }
      if (latest) {
        setChanged(latest);
        return;
      }
      fail(error);
    } finally {
      onSubmittingChange(null);
    }
  }

  function fail(error: unknown): void {
    const status = statusOf(error);
    const reason = reasonOf(error) ?? '';
    const byReason: Partial<Record<string, Errors>> = {
      TICKET_INVALID: { ticket: t('approvals.form.ticketRequired') },
      ITEM_INVALID: { item: t('approvals.form.itemDisabled') },
      ITEM_DISABLED: { item: t('approvals.form.itemDisabled') },
      DESCRIPTION_REQUIRED: {
        description: t('approvals.form.descriptionRequired'),
      },
      APPROVER_REQUIRED: { approver: t('approvals.form.approverRequired') },
      APPROVER_IS_APPLICANT: { approver: t('approvals.form.approverSelf') },
      APPROVER_INVALID: { approver: t('approvals.form.approverInvalid') },
      APPROVER_NOT_CONFIGURED: {
        approver: t('approvals.form.approverNotConfigured'),
      },
    };
    const mapped = byReason[reason];
    if (reason === 'FILE_NOT_ATTACHABLE')
      pending.markNotAttachable(unattachableFiles(error));
    else if (reason === 'TOO_MANY_ATTACHMENTS')
      setFilesError(
        t('attachments.tooManyOnSend', {
          max: pending.policy?.maxFiles ?? pending.items.length,
        }),
      );
    else if (status === 400 && mapped) {
      setChecking(true);
      setErrors(mapped);
      focusFirst(mapped);
    } else if (status === 400 && violatedFields(error).includes('amount')) {
      const amountError = { amount: t('approvals.form.amountInvalid') };
      setChecking(true);
      setErrors(amountError);
      focusFirst(amountError);
    } else if (reason === 'TICKET_HANDLE_DENIED') setFailure('ticketDenied');
    else if (status === 404 && editing) setGoneOnSave(true);
    else if (status === 401) setFailure('session');
    // A refusal a retry cannot change (APPROVAL_APPLICANT_ONLY and the like): said without "try again" (S4).
    else if (status === 403) setFailure('forbidden');
    else setFailure('failed');
  }

  function done(saved: ApprovalDetail, submitted: boolean): void {
    savedFilesRef.current = true;
    onDone();
    const number = format.number(saved.number);
    toaster.show({
      type: 'success',
      title: submitted
        ? saved.approver
          ? t('approvals.toast.submitted', {
              number,
              name: saved.approver.name,
            })
          : t('approvals.toast.submittedNoName', { number })
        : t('approvals.toast.saved', { number }),
    });
    if (mode.kind === 'edit') mode.onSaved(saved, close);
    else mode.onCreated(saved, close);
  }

  /** The approval as the server has it: is the attempt there (design §3.12)? */
  async function check(
    original: OriginalAttempt<FormInput> | undefined,
  ): Promise<'found' | 'notFound' | 'unclear'> {
    if (!original) return 'unclear';
    const { input } = original;
    if ('version' in input && mode.kind === 'edit') {
      const { data } = await api.request<{ data: ApprovalDetail }>({
        path: `approvals/${encodeURIComponent(mode.approvalId)}`,
      });
      if (matches(data, input)) {
        foundRef.current = data;
        return 'found';
      }
      return 'notFound';
    }
    if ('version' in input) return 'unclear';
    const { data } = await api.request<{ data: ApprovalSummary[] }>({
      path: 'approvals',
      query: {
        view: 'mine',
        ticketId: input.ticketId,
        sort: 'updatedAt',
        order: 'desc',
      },
    });
    const row = data.find(
      (item) =>
        item.item?.id === input.itemId &&
        (item.amount === null ? null : Number(item.amount)) ===
          (input.amount === null ? null : Number(input.amount)) &&
        item.status === (input.submit ? 'pending' : 'draft') &&
        recordedSince(item.createdAt, original),
    );
    if (!row) return 'notFound';
    const detail = await api.request<{ data: ApprovalDetail }>({
      path: `approvals/${encodeURIComponent(row.id)}`,
    });
    foundRef.current = detail.data;
    return 'found';
  }

  if (editing && (notFound || (request.error && !base)))
    return (
      <LoadError
        error={notFound ? undefined : request.error}
        notFound={notFound}
        notFoundMessage={t('approvals.error.notFound')}
        onRetry={request.reload}
      />
    );
  if (editing && !base) return <FormSkeleton fields={5} />;
  if (denied)
    return (
      <Alert>
        <AlertDescription>{denied}</AlertDescription>
      </Alert>
    );

  const itemOptions = [
    ...(items ?? []).map((item) => ({
      value: item.id,
      label: format.itemName(item),
    })),
    // An edited draft keeps its disabled item, shown as such and not offered to others (design §3.5).
    ...(base?.item && items && !items.some((item) => item.id === base.item?.id)
      ? [
          {
            value: base.item.id,
            label: t('approvals.form.itemDisabledSuffix', {
              name: format.itemName(base.item),
            }),
          },
        ]
      : []),
  ];
  // An approval keeps its ticket: started from a ticket's page, once saved, or copied for the same one.
  const ticketLocked = mode.kind !== 'new' || Boolean(mode.ticket);

  // "Pick an approver" no longer applies once the rules give one: the preview answers after the field changed, so
  // the check on change (T3.3) cannot see it.
  const approverError =
    errors.approver === t('approvals.form.approverRequired') &&
    followsRules &&
    shownApprover
      ? undefined
      : errors.approver;

  let hint: ReactElement | null;
  if (!values.itemId) hint = null;
  else if (followsRules && (preview.loading || previewPath !== previewQuery))
    hint = (
      <span className='inline-flex items-center gap-2'>
        <Spinner />
        {t('approvals.approverHint.matching')}
      </span>
    );
  else if (followsRules && preview.error)
    hint = (
      <span className='inline-flex flex-wrap items-center gap-2'>
        {t('approvals.approverHint.ruleFailed')}
        <Button
          type='button'
          variant='link'
          size='sm'
          className='h-auto p-0'
          onClick={preview.reload}
        >
          {t('status.retry')}
        </Button>
      </span>
    );
  else if (followsRules && suggestedPerson)
    hint = <span>{t('approvals.approverHint.ruleInForm')}</span>;
  else if (offered)
    hint = (
      <span>
        {t('approvals.approverHint.choose', {
          count: offered.approvers.length,
        })}
      </span>
    );
  else if (followsRules)
    hint = <span>{t('approvals.approverHint.noRule')}</span>;
  else
    hint = (
      <span className='inline-flex flex-wrap items-center gap-2'>
        {t('approvals.approverHint.manual')}
        {suggestedPerson &&
        suggestedPerson.id !== values.approver.person?.id ? (
          <Button
            type='button'
            variant='link'
            size='sm'
            className='h-auto p-0'
            onClick={() =>
              set('approver', { person: suggestedPerson, source: 'rule' })
            }
          >
            {t('approvals.approverHint.useRule', {
              name: suggestedPerson.name,
            })}
          </Button>
        ) : null}
      </span>
    );

  return (
    <form id={FORM_ID} noValidate onSubmit={(event) => void submit(event)}>
      <FieldGroup className={FIELD_GRID}>
        <UnknownOutcome
          outcome={outcome}
          onResend={(input) => void send(input)}
          check={check}
          onReleased={(result) => {
            const found = foundRef.current;
            foundRef.current = undefined;
            if (result === 'committed' && found)
              done(found, found.status !== 'draft');
          }}
        />
        {changed ? (
          <Alert variant='destructive'>
            <AlertDescription>
              {changed.status === 'draft'
                ? t('supportEdit.changed')
                : t('approvals.form.notDraft')}
            </AlertDescription>
            {changed.status === 'draft' ? (
              <AlertAction>
                <Button
                  type='button'
                  variant='outline'
                  size='sm'
                  onClick={() => {
                    setBase(changed);
                    setValues(valuesOf(changed));
                    setChanged(undefined);
                    setErrors({});
                  }}
                >
                  {t('supportEdit.loadLatest')}
                </Button>
              </AlertAction>
            ) : null}
          </Alert>
        ) : failure === 'session' ? (
          <SessionExpiredAlert inline />
        ) : failure === 'forbidden' ? (
          <Alert variant='destructive'>
            <AlertDescription>{t('approvals.form.forbidden')}</AlertDescription>
          </Alert>
        ) : failure === 'ticketDenied' ? (
          <Alert variant='destructive'>
            <AlertDescription>
              {t('approvals.form.ticketDenied')}
            </AlertDescription>
          </Alert>
        ) : failure === 'failed' && !outcome.unknown ? (
          <Alert variant='destructive'>
            <AlertDescription>{t('approvals.form.failed')}</AlertDescription>
          </Alert>
        ) : null}
        {/* A row of its own: a ticket's title is long, and the item and the amount then share the next one. */}
        <Field data-wide data-invalid={errors.ticket ? true : undefined}>
          <FieldLabel htmlFor={fieldId('ticket')}>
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
        <Field data-invalid={errors.item ? true : undefined}>
          <FieldLabel htmlFor={fieldId('item')}>
            {t('approvals.fields.item')}
            <RequiredMark />
          </FieldLabel>
          <Select
            items={itemOptions}
            value={values.itemId}
            disabled={!items}
            onValueChange={(value: string | null) => set('itemId', value)}
          >
            <SelectTrigger
              id={fieldId('item')}
              className='w-full'
              aria-invalid={errors.item ? true : undefined}
            >
              <SelectValue>
                {(value: string | null) =>
                  !items ? (
                    <span className='text-muted-foreground'>
                      {t('approvals.form.itemsLoading')}
                    </span>
                  ) : value ? (
                    itemOptions.find((option) => option.value === value)?.label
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
          {itemsRequest.error && !items ? (
            <span className='inline-flex flex-wrap items-center gap-2 text-sm text-destructive'>
              {t('approvals.form.itemsFailed')}
              <Button
                type='button'
                variant='link'
                size='sm'
                className='h-auto p-0'
                onClick={itemsRequest.reload}
              >
                {t('status.retry')}
              </Button>
            </span>
          ) : null}
          {errors.item ? <FieldError>{errors.item}</FieldError> : null}
        </Field>
        <Field data-invalid={errors.amount ? true : undefined}>
          <FieldLabel htmlFor={fieldId('amount')}>
            {t('approvals.fields.amount')}
          </FieldLabel>
          <Input
            id={fieldId('amount')}
            inputMode='decimal'
            autoComplete='off'
            value={values.amount}
            aria-invalid={errors.amount ? true : undefined}
            onChange={(event) => set('amount', event.target.value)}
          />
          {errors.amount ? <FieldError>{errors.amount}</FieldError> : null}
        </Field>
        <Field data-invalid={errors.description ? true : undefined}>
          <NameLabel
            htmlFor={fieldId('description')}
            max={REQUEST_TEXT_MAX}
            value={values.description}
          >
            {t('approvals.fields.description')}
            <RequiredMark />
          </NameLabel>
          {/* Rich text, as a ticket's or a task's: a file pasted, dropped or added from its toolbar goes where it is
              written about, and is one of the approval's files. */}
          <DescriptionEditor
            id={fieldId('description')}
            label={t('approvals.fields.description')}
            value={values.description}
            pending={pending}
            invalid={Boolean(errors.description)}
            onChange={(next) => set('description', next)}
          />
          {/* No field of its own for files: the editor adds them. Under it, what the text does not show: a copy's files
              from the approval it copies, and one taken out of the text (or saved before files went in the text),
              still the approval's until removed. */}
          {mode.kind === 'copy' && copiedIds.size > 0 ? (
            <>
              <EntryFiles
                files={filesOutsideText(
                  mode.source.files,
                  mode.source.description ?? '',
                )}
              />
              <FieldDescription>
                {t('approvals.files.copyNote')}
              </FieldDescription>
            </>
          ) : null}
          <AttachFilesField
            pending={pending}
            hideButton
            shownElsewhere={inlineFileIds(values.description)}
          />
          {sendBlockedReason(pending, t) ? (
            <FieldDescription>{sendBlockedReason(pending, t)}</FieldDescription>
          ) : null}
          {filesError ? <FieldError>{filesError}</FieldError> : null}
          {errors.description ? (
            <FieldError>{errors.description}</FieldError>
          ) : null}
        </Field>
        <Field data-invalid={approverError ? true : undefined}>
          <FieldLabel htmlFor={fieldId('approver')}>
            {t('approvals.fields.approver')}
            <RequiredMark />
          </FieldLabel>
          <RemotePicker
            id={fieldId('approver')}
            name='approver'
            path='approvalApprovers'
            query={
              offered && values.itemId ? { itemId: values.itemId } : undefined
            }
            mark={personMark}
            value={shownApprover}
            onChange={(person) =>
              set(
                'approver',
                person
                  ? { person, source: 'manual' }
                  : { person: null, source: null },
              )
            }
            invalid={Boolean(approverError)}
            placeholder={t('approvals.form.approverPlaceholder')}
          />
          {hint ? (
            <div className='flex flex-col gap-1 text-sm text-muted-foreground'>
              {hint}
            </div>
          ) : null}
          {approverError ? <FieldError>{approverError}</FieldError> : null}
        </Field>
        {/* The approval's owner is its ticket's: shown beside the approver, never chosen here. */}
        <Field>
          <FieldLabel htmlFor={`${FORM_ID}-owner`}>
            {t('approvals.fields.owner')}
          </FieldLabel>
          {/* Locked, so the pointer is told why: a disabled field takes no hover of its own. */}
          <Tooltip>
            <TooltipTrigger render={<div />}>
              <RemotePicker
                id={`${FORM_ID}-owner`}
                name='owner'
                path='approvalApprovers'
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
      </FieldGroup>
    </form>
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

function initialValues(mode: ApprovalFormMode): Values {
  if (mode.kind === 'copy') {
    const source = mode.source;
    return {
      ticket: source.ticket ? ticketChoice(source.ticket) : null,
      // A disabled item is cleared by the dialog once the enabled items are known (design §3.6).
      itemId: source.item?.id ?? null,
      amount: amountInput(source.amount),
      description: source.description ?? '',
      approver:
        source.approverSource === 'manual' && source.approver
          ? { person: source.approver, source: 'manual' }
          : { person: null, source: null },
    };
  }
  if (mode.kind === 'new')
    return {
      ticket: mode.ticket ? ticketChoice(mode.ticket) : null,
      itemId: null,
      amount:
        mode.prefill?.amount === null || mode.prefill?.amount === undefined
          ? ''
          : amountInput(String(mode.prefill.amount)),
      description: mode.prefill?.description ?? '',
      approver: { person: null, source: null },
    };
  return {
    ticket: null,
    itemId: null,
    amount: '',
    description: '',
    approver: { person: null, source: null },
  };
}

function valuesOf(approval: ApprovalDetail): Values {
  return {
    ticket: approval.ticket ? ticketChoice(approval.ticket) : null,
    itemId: approval.item?.id ?? null,
    amount: amountInput(approval.amount),
    description: approval.description ?? '',
    approver:
      approval.approverSource === 'manual' && approval.approver
        ? { person: approval.approver, source: 'manual' }
        : {
            person: approval.approver,
            source: approval.approver ? 'rule' : null,
          },
  };
}

/** Whether the approval as the server has it carries what an edit sent: our write went through. */
function matches(latest: ApprovalDetail, input: UpdateInput): boolean {
  if (latest.version <= input.version) return false;
  if (input.submit) return latest.status === 'pending';
  if (input.itemId !== undefined && latest.item?.id !== input.itemId)
    return false;
  if (
    input.amount !== undefined &&
    (latest.amount === null ? null : Number(latest.amount)) !==
      (input.amount === null ? null : Number(input.amount))
  )
    return false;
  if (
    input.description !== undefined &&
    (latest.description ?? null) !== input.description
  )
    return false;
  return true;
}
