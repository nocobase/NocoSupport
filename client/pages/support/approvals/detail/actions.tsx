import { useApiClient } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import { CheckIcon, Undo2Icon, XIcon } from 'lucide-react';
import {
  type KeyboardEvent,
  type ReactElement,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';

import { SessionExpiredAlert } from '#components/session-expired-alert';
import { Alert, AlertDescription } from '#components/ui/alert';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '#components/ui/alert-dialog';
import { Button } from '#components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#components/ui/dialog';
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '#components/ui/field';
import { Spinner } from '#components/ui/spinner';
import { Textarea } from '#components/ui/textarea';

import { RequiredMark } from '../../required-mark.js';
import { personMark } from '../../option-marks.js';
import { RemotePicker } from '../../remote-picker.js';
import type { Named } from '../../types.js';
import { reasonOf, statusOf } from '../../errors.js';
import { UnknownOutcome } from '../../unknown-outcome.js';
import { usePendingOutcome } from '../../use-pending-outcome.js';
import { useApprovalFormat } from '../format.js';
import {
  soleApprover,
  type ApprovalDetail,
  type ApprovalTransition,
  MAX_COMMENT,
  isApplicantState,
} from '../types.js';

/** Where each transition leaves the approval: a check after an unknown outcome looks for it (design §3.12). */
const TARGET: Record<ApprovalTransition, ApprovalDetail['status']> = {
  submit: 'pending',
  approve: 'approved',
  reject: 'rejected',
  withdraw: 'withdrawn',
};
/** The submit refusals a draft's own data explains (design §3.4); they say what is missing instead of "changed". */
const SUBMIT_GAPS = new Set([
  'APPROVER_REQUIRED',
  'APPROVER_IS_APPLICANT',
  'APPROVER_INVALID',
  'APPROVER_NOT_CONFIGURED',
  'DESCRIPTION_REQUIRED',
  'ITEM_DISABLED',
  'ITEM_INVALID',
]);

interface FireInput {
  readonly transition: ApprovalTransition;
  readonly comment?: string;
  /** The version to expect when it is not the one the page read: the approver was just saved. */
  readonly version?: number;
}

export interface TransitionHandlers {
  /** The transition went through (or was found done): the page reloads, says so and focuses the status. */
  readonly onDone: (transition: ApprovalTransition) => void;
  /** Someone else moved it on (409, or a precondition): the page reloads and says so. */
  readonly onChanged: () => void;
  readonly onNotFound: () => void;
  /** Refused (403): the page reads the approval again, so its header shows only what the person may still do. */
  readonly onForbidden: () => void;
  /** Opens the edit dialog (a draft the confirmation found incomplete). */
  readonly onEdit: () => void;
}

/**
 * Fires one lifecycle transition through `POST /lifecycles/approvals/:id/fire`, through the API client rather than
 * the lifecycle client, so the submission controller sees the API's own error statuses: its operation key is the
 * transition's `requestId`, so Send again after an unknown outcome is a replay, never a second decision (design §3.12).
 */
function useFire(approval: ApprovalDetail, version = approval.version) {
  const api = useApiClient();
  const { session } = useAuthentication();
  const outcome = usePendingOutcome<FireInput>(
    `${session?.user.id}:support:approval-fire:${approval.id}`,
  );
  const fire = (input: FireInput) =>
    outcome.run(input, (key) =>
      api.request({
        path: `lifecycles/approvals/${encodeURIComponent(approval.id)}/fire`,
        method: 'POST',
        json: {
          transition: input.transition,
          input: input.comment === undefined ? {} : { comment: input.comment },
          requestId: key,
          expectVersion: input.version ?? version,
        },
      }),
    );
  /** Reads the approval as it is: is it where the transition leads? */
  const check = async (original: { input: FireInput } | undefined) => {
    if (!original) return 'unclear' as const;
    const { data } = await api.request<{ data: ApprovalDetail }>({
      path: `approvals/${encodeURIComponent(approval.id)}`,
    });
    return data.status === TARGET[original.input.transition]
      ? ('found' as const)
      : ('notFound' as const);
  };
  return { outcome, fire, check };
}

/**
 * Submit: the approver confirmed, read fresh when it opens (design §3.4), whether or not one is set: the one picked by
 * hand or the setting's sole one is offered, and another may be picked. A change is saved on the draft first, then it is
 * submitted. Mount it to open it.
 */
export function SubmitConfirm({
  approval,
  onClose,
  handlers,
}: {
  readonly approval: ApprovalDetail;
  readonly onClose: () => void;
  readonly handlers: TransitionHandlers;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const format = useApprovalFormat();
  const [fresh, setFresh] = useState<ApprovalDetail>();
  // The version the confirmation read, so a page a little behind does not turn the submission into a conflict.
  const { outcome, fire, check } = useFire(approval, fresh?.version);
  const [readState, setReadState] = useState<'loading' | 'failed' | 'ready'>(
    'loading',
  );
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<string>();
  const [failure, setFailure] = useState<'failed' | 'forbidden' | 'session'>();

  // Mounted when it opens, so it starts loading; Retry sets loading again before asking anew. The handlers are read
  // when the answer arrives.
  const handlersRef = useRef(handlers);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    handlersRef.current = handlers;
    onCloseRef.current = onClose;
  });
  useEffect(() => {
    const controller = new AbortController();
    api
      .request<{ data: ApprovalDetail }>({
        path: `approvals/${encodeURIComponent(approval.id)}`,
        signal: controller.signal,
      })
      .then(
        ({ data }) => {
          if (controller.signal.aborted) return;
          if (!isApplicantState(data.status)) {
            onCloseRef.current();
            handlersRef.current.onChanged();
            return;
          }
          setFresh(data);
          setReadState('ready');
        },
        (error: unknown) => {
          if (controller.signal.aborted) return;
          if (statusOf(error) === 404) {
            onCloseRef.current();
            handlersRef.current.onNotFound();
          } else setReadState('failed');
        },
      );
    return () => controller.abort();
  }, [attempt, api, approval.id]);

  // Who decides once it is submitted: a hand-picked approver stays; otherwise the setting's one approver (§3.4).
  const manual =
    fresh?.approverSource === 'manual' && fresh.approver
      ? fresh.approver
      : null;
  const suggested = soleApprover(fresh?.approverChoices);
  const current = manual ?? suggested ?? null;
  const configured = fresh?.approverChoices?.approvers;
  // An earlier attempt may have saved a manual choice outside the approval's original list.
  const offered =
    manual && configured?.length && !configured.some((p) => p.id === manual.id)
      ? suggested
      : current;
  // The approver to submit to: offered from what is set, until another is picked.
  const [picked, setPicked] = useState<{ value: Named | null }>();
  const chosen = picked ? picked.value : offered;
  const missingDescription = fresh !== undefined && !fresh.description?.trim();
  const approverId = useId();

  async function submit(): Promise<void> {
    if (busy || !fresh || !chosen) return;
    setBusy(true);
    setRefusal(undefined);
    setFailure(undefined);
    try {
      // Another approver than the one set: saved on the draft first, so the submission is decided on it.
      let version: number | undefined;
      if (chosen.id !== current?.id) {
        try {
          const saved = await api.request<{ data: ApprovalDetail }>({
            path: `approvals/${encodeURIComponent(fresh.id)}`,
            method: 'PATCH',
            json: { version: fresh.version, approverId: chosen.id },
          });
          setFresh(saved.data);
          setPicked(undefined);
          version = saved.data.version;
        } catch (error: unknown) {
          handleFireError(error);
          return;
        }
      }
      const result = await fire({ transition: 'submit', version });
      if (result === undefined) return;
      onClose();
      handlers.onDone('submit');
    } catch (error: unknown) {
      handleFireError(error);
    } finally {
      setBusy(false);
    }
  }
  function handleFireError(error: unknown): void {
    const status = statusOf(error);
    const reason = reasonOf(error) ?? '';
    if (status === 400 && SUBMIT_GAPS.has(reason))
      setRefusal(
        reason === 'DESCRIPTION_REQUIRED'
          ? t('approvals.submitConfirm.noDescription')
          : reason.startsWith('ITEM')
            ? t('approvals.form.itemDisabled')
            : reason === 'APPROVER_REQUIRED'
              ? t('approvals.submitConfirm.noApprover')
              : reason === 'APPROVER_NOT_CONFIGURED'
                ? t('approvals.form.approverNotConfigured')
                : t('approvals.form.approverInvalid'),
      );
    else if (status === 404) {
      onClose();
      handlers.onNotFound();
    } else if (status === 409 || (status === 400 && reason)) {
      onClose();
      handlers.onChanged();
    } else if (status === 401) setFailure('session');
    else if (status === 403) {
      setFailure('forbidden');
      handlers.onForbidden();
    } else if (status !== undefined && status < 500) setFailure('failed');
    // A 5xx or a lost response: the unknown-outcome panel explains it.
  }

  const blocked =
    readState !== 'ready' || missingDescription || !chosen || !!refusal;
  let explanation: ReactElement;
  if (readState === 'loading')
    explanation = <Spinner aria-label={t('status.loading')} />;
  else if (readState === 'failed')
    explanation = <span>{t('approvals.submitConfirm.loadFailed')}</span>;
  else if (refusal) explanation = <span>{refusal}</span>;
  else if (missingDescription)
    explanation = <span>{t('approvals.submitConfirm.noDescription')}</span>;
  else
    explanation = (
      <span className='flex flex-col gap-2'>
        <span>{t('approvals.submitConfirm.description')}</span>
        {(fresh ?? approval).files?.length ? (
          // Submitting freezes the files too (attachments design §3.7).
          <span>{t('approvals.files.submitNote')}</span>
        ) : null}
      </span>
    );
  const needsEdit = readState === 'ready' && (missingDescription || !!refusal);
  // Whom it goes to, confirmed here: the item's approvers when its setting names them, else anyone who may decide.
  const approverField =
    readState === 'ready' && fresh && !missingDescription ? (
      <Field data-invalid={refusal ? true : undefined}>
        <FieldLabel htmlFor={approverId}>
          {t('approvals.fields.approver')}
          <RequiredMark />
        </FieldLabel>
        <RemotePicker
          id={approverId}
          name='approver'
          path='approvalApprovers'
          options={configured?.length ? configured : undefined}
          mark={personMark}
          value={chosen}
          onChange={(person) => {
            setPicked({ value: person });
            setRefusal(undefined);
          }}
          disabled={busy}
          placeholder={t('approvals.form.approverInline')}
        />
      </Field>
    ) : null;

  return (
    <AlertDialog
      open
      onOpenChange={(next) => {
        if (!next && !busy) onClose();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {t('approvals.submitConfirm.title', {
              number: titleOf(approval, format),
            })}
          </AlertDialogTitle>
          <AlertDialogDescription render={<div />}>
            {explanation}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {approverField}
        <UnknownOutcome
          outcome={outcome}
          onResend={(input) => {
            setBusy(true);
            void fire(input)
              .then((result) => {
                if (result === undefined) return;
                onClose();
                handlers.onDone('submit');
              }, handleFireError)
              .finally(() => setBusy(false));
          }}
          check={check}
          onReleased={(result) => {
            if (result === 'committed') {
              onClose();
              handlers.onDone('submit');
            }
          }}
        />
        <TransitionFailure failure={failure} />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>
            {t('actions.cancel')}
          </AlertDialogCancel>
          {readState === 'failed' ? (
            <Button
              variant='outline'
              onClick={() => {
                setReadState('loading');
                setAttempt((n) => n + 1);
              }}
            >
              {t('status.retry')}
            </Button>
          ) : null}
          {needsEdit ? (
            <Button
              variant='outline'
              onClick={() => {
                onClose();
                handlers.onEdit();
              }}
            >
              {t('approvals.submitConfirm.edit')}
            </Button>
          ) : (
            <Button
              disabled={blocked || busy}
              focusableWhenDisabled
              onClick={() => void submit()}
            >
              {busy ? <Spinner data-icon='inline-start' /> : null}
              {t('approvals.submitConfirm.confirm')}
            </Button>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Withdraw: a destructive confirmation (design §3.4). */
export function WithdrawConfirm({
  approval,
  open,
  onClose,
  handlers,
}: {
  readonly approval: ApprovalDetail;
  readonly open: boolean;
  readonly onClose: () => void;
  readonly handlers: TransitionHandlers;
}): ReactElement {
  const { t } = useTranslation();
  const format = useApprovalFormat();
  const { outcome, fire, check } = useFire(approval);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<'failed' | 'forbidden' | 'session'>();

  async function run(input: FireInput): Promise<void> {
    if (busy) return;
    setBusy(true);
    setFailure(undefined);
    try {
      const result = await fire(input);
      if (result === undefined) return;
      onClose();
      handlers.onDone('withdraw');
    } catch (error: unknown) {
      const status = statusOf(error);
      if (status === 404) {
        onClose();
        handlers.onNotFound();
      } else if (status === 409 || status === 400) {
        onClose();
        handlers.onChanged();
      } else if (status === 401) setFailure('session');
      else if (status === 403) {
        setFailure('forbidden');
        handlers.onForbidden();
      } else if (status !== undefined && status < 500) setFailure('failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !busy) onClose();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {t('approvals.withdrawConfirm.title', {
              number: titleOf(approval, format),
            })}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {t('approvals.withdrawConfirm.description')}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <UnknownOutcome
          outcome={outcome}
          onResend={(input) => void run(input)}
          check={check}
          onReleased={(result) => {
            if (result === 'committed') {
              onClose();
              handlers.onDone('withdraw');
            }
          }}
        />
        <TransitionFailure failure={failure} />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>
            {t('actions.cancel')}
          </AlertDialogCancel>
          <Button
            variant='destructive'
            disabled={busy}
            focusableWhenDisabled
            onClick={() => void run({ transition: 'withdraw' })}
          >
            {busy ? (
              <Spinner data-icon='inline-start' />
            ) : (
              <Undo2Icon data-icon='inline-start' />
            )}
            {t('approvals.actions.withdraw')}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/**
 * Approve (optional comment) and Reject (required reason): a small dialog of one field (design §3.4). ⌘/Ctrl Enter in the
 * text confirms; validation on confirm, then on every change.
 */
export function DecisionDialog({
  approval,
  decision,
  open,
  onClose,
  handlers,
}: {
  readonly approval: ApprovalDetail;
  readonly decision: 'approve' | 'reject';
  readonly open: boolean;
  readonly onClose: () => void;
  readonly handlers: TransitionHandlers;
}): ReactElement {
  const { t } = useTranslation();
  const format = useApprovalFormat();
  const { outcome, fire, check } = useFire(approval);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [fieldError, setFieldError] = useState<string>();
  const [failure, setFailure] = useState<'failed' | 'forbidden' | 'session'>();
  const textRef = useRef<HTMLTextAreaElement>(null);
  const reject = decision === 'reject';
  const id = `approval-${decision}-comment`;

  function problem(value: string): string | undefined {
    if (reject && !value.trim())
      return t('approvals.rejectDialog.reasonRequired');
    if (value.length > MAX_COMMENT)
      return t('approvals.commentTooLong', { max: MAX_COMMENT });
    return undefined;
  }

  async function run(input?: FireInput): Promise<void> {
    if (busy) return;
    const invalid = input ? undefined : problem(comment);
    if (invalid) {
      setChecking(true);
      setFieldError(invalid);
      textRef.current?.focus();
      return;
    }
    setBusy(true);
    setFailure(undefined);
    try {
      const trimmed = comment.trim();
      const result = await fire(
        input ?? {
          transition: decision,
          ...(trimmed ? { comment: trimmed } : {}),
        },
      );
      if (result === undefined) return;
      onClose();
      handlers.onDone(decision);
    } catch (error: unknown) {
      const status = statusOf(error);
      const reason = reasonOf(error);
      if (status === 400 && reason === 'INVALID_INPUT') {
        setChecking(true);
        setFieldError(
          problem(comment) ?? t('approvals.rejectDialog.reasonRequired'),
        );
        textRef.current?.focus();
      } else if (status === 404) {
        onClose();
        handlers.onNotFound();
      } else if (status === 409 || status === 400) {
        onClose();
        handlers.onChanged();
      } else if (status === 401) setFailure('session');
      else if (status === 403) {
        setFailure('forbidden');
        handlers.onForbidden();
      } else if (status !== undefined && status < 500) setFailure('failed');
    } finally {
      setBusy(false);
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>): void {
    if (
      event.key === 'Enter' &&
      (event.metaKey || event.ctrlKey) &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      void run();
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !busy) onClose();
      }}
    >
      <DialogContent className='sm:max-w-md'>
        <DialogHeader>
          <DialogTitle>
            {t(
              reject
                ? 'approvals.rejectDialog.title'
                : 'approvals.approveDialog.title',
              { number: titleOf(approval, format) },
            )}
          </DialogTitle>
        </DialogHeader>
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void run();
          }}
        >
          <FieldGroup>
            <UnknownOutcome
              outcome={outcome}
              onResend={(input) => void run(input)}
              check={check}
              onReleased={(result) => {
                if (result === 'committed') {
                  onClose();
                  handlers.onDone(decision);
                }
              }}
            />
            <TransitionFailure failure={failure} />
            <Field data-invalid={fieldError ? true : undefined}>
              <FieldLabel htmlFor={id}>
                {reject
                  ? t('approvals.rejectDialog.reason')
                  : t('approvals.fields.comment')}
                {reject ? <RequiredMark /> : null}
              </FieldLabel>
              <Textarea
                ref={textRef}
                id={id}
                value={comment}
                readOnly={busy}
                aria-required={reject || undefined}
                aria-invalid={fieldError ? true : undefined}
                className='min-h-24'
                onChange={(event) => {
                  setComment(event.target.value);
                  if (checking) setFieldError(problem(event.target.value));
                }}
                onKeyDown={onKeyDown}
              />
              {fieldError ? <FieldError>{fieldError}</FieldError> : null}
            </Field>
          </FieldGroup>
        </form>
        <DialogFooter>
          <Button variant='outline' disabled={busy} onClick={onClose}>
            {t('actions.cancel')}
          </Button>
          <Button
            variant={reject ? 'destructive' : 'default'}
            disabled={busy}
            focusableWhenDisabled
            onClick={() => void run()}
          >
            {busy ? (
              <Spinner data-icon='inline-start' />
            ) : reject ? (
              <XIcon data-icon='inline-start' />
            ) : (
              <CheckIcon data-icon='inline-start' />
            )}
            {reject
              ? t('approvals.actions.reject')
              : t('approvals.actions.approve')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** A refusal that leaves the dialog open: no right (403), an ended session (401), or another plain failure. */
function TransitionFailure({
  failure,
}: {
  readonly failure: 'failed' | 'forbidden' | 'session' | undefined;
}): ReactElement | null {
  const { t } = useTranslation();
  if (!failure) return null;
  if (failure === 'session') return <SessionExpiredAlert inline />;
  return (
    <Alert variant='destructive'>
      <AlertDescription>
        {failure === 'forbidden'
          ? t('approvals.error.decideForbidden')
          : t('approvals.error.failed')}
      </AlertDescription>
    </Alert>
  );
}

export type { FireInput };

/** A dialog names the approval by its number and its item, as its page's title does: "A-2 折扣". */
function titleOf(
  approval: ApprovalDetail,
  format: ReturnType<typeof useApprovalFormat>,
): string {
  return `${format.number(approval.number)} ${format.itemName(approval.item)}`;
}
