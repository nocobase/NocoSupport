import { useApiClient } from '@nocobase/app-client';
import { useApprovalApi } from '@nocobase/app-plugin-approvals/client';
import { useTranslation } from '@nocobase/i18n/client';
import {
  CheckIcon,
  CircleSlashIcon,
  CornerUpLeftIcon,
  Undo2Icon,
  XIcon,
} from 'lucide-react';
import {
  type KeyboardEvent,
  type ReactElement,
  useEffect,
  useRef,
  useState,
} from 'react';

import { FeedbackForm } from '#components/feedback-form';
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

import { hookRefusal, reasonOf, statusOf } from '../../errors.js';
import { RequiredMark } from '../../required-mark.js';
import { UnknownOutcome } from '../../unknown-outcome.js';
import { useApprovalFormat } from '../format.js';
import {
  type ApprovalDecision,
  type ApprovalDetail,
  isApplicantState,
  MAX_COMMENT,
  SUPPORT_APPROVAL_KEY,
} from '../types.js';
import { readApproval } from '../use-approval-save.js';
import {
  type ActionInput,
  type ApprovalAction,
  useApprovalAction,
} from './use-approval-action.js';

export interface ActionHandlers {
  /** The action went through (or was found done): the page reloads, says so and focuses the status. */
  readonly onDone: (action: ApprovalAction) => void;
  /** Someone else moved it on (409, or a precondition): the page reloads and says so. */
  readonly onChanged: () => void;
  readonly onNotFound: () => void;
  /** Refused (403): the page reads the approval again, so its header shows only what the person may still do. */
  readonly onForbidden: () => void;
  /** Opens the edit dialog (a draft the confirmation found incomplete). */
  readonly onEdit: () => void;
}

/** What a refused submission says, when the approval's own data or its definition explains it. */
function submitRefusal(
  reason: string,
  t: (key: string) => string,
): string | undefined {
  switch (reason) {
    case 'FIELD_REQUIRED':
      return t('approvals.submitConfirm.incomplete');
    case 'NO_ASSIGNEE':
    case 'ASSIGNEE_UNAVAILABLE':
      return t('approvals.submitConfirm.noApprover');
    case 'APPROVAL_DISABLED':
    case 'APPROVAL_FLOW_NOT_FOUND':
      return t('approvals.submitConfirm.disabled');
    default:
      return undefined;
  }
}

/**
 * Submit, or submit again once returned: what it lacks is read fresh when it opens. Who decides is the approval
 * definition's to say, so there is nobody to pick. Mount it to open it.
 */
export function SubmitConfirm({
  approval,
  onClose,
  handlers,
}: {
  readonly approval: ApprovalDetail;
  readonly onClose: () => void;
  readonly handlers: ActionHandlers;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const approvals = useApprovalApi();
  const format = useApprovalFormat();
  const { outcome, fire, check } = useApprovalAction(approval, 'submit');
  const [fresh, setFresh] = useState<ApprovalDetail>();
  const [version, setVersion] = useState<{
    versionId: string;
    revision: number;
  }>();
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
  const tRef = useRef(t);
  useEffect(() => {
    handlersRef.current = handlers;
    onCloseRef.current = onClose;
    tRef.current = t;
  });
  useEffect(() => {
    let current = true;
    async function read(): Promise<void> {
      try {
        const latest = await readApproval(api, approval.id);
        if (!current) return;
        if (!isApplicantState(latest.status)) {
          onCloseRef.current();
          handlersRef.current.onChanged();
          return;
        }
        // A draft goes to the definition in force now; one returned continues with the one it was submitted to.
        if (latest.status === 'draft') {
          try {
            const form = await approvals.startForm(SUPPORT_APPROVAL_KEY);
            if (!current) return;
            setVersion({ versionId: form.versionId, revision: form.revision });
          } catch (error: unknown) {
            // The approval is there; what it would be submitted to is off or gone.
            const refused = submitRefusal(reasonOf(error) ?? '', tRef.current);
            if (!refused) throw error;
            if (!current) return;
            setRefusal(refused);
          }
        }
        setFresh(latest);
        setReadState('ready');
      } catch (error: unknown) {
        if (!current) return;
        if (statusOf(error) === 404) {
          onCloseRef.current();
          handlersRef.current.onNotFound();
        } else setReadState('failed');
      }
    }
    void read();
    return () => {
      current = false;
    };
  }, [attempt, api, approvals, approval.id]);

  const incomplete =
    fresh !== undefined && (!fresh.item || !fresh.description?.trim());

  async function run(input: ActionInput): Promise<void> {
    if (busy) return;
    setBusy(true);
    setRefusal(undefined);
    setFailure(undefined);
    try {
      const result = await fire(input);
      if (result === undefined) return;
      onClose();
      handlers.onDone('submit');
    } catch (error: unknown) {
      const status = statusOf(error);
      const refused =
        submitRefusal(reasonOf(error) ?? '', t) ?? hookRefusal(error);
      if (refused && status !== undefined && status < 500) setRefusal(refused);
      else if (status === 404) {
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
      // A 5xx or a lost response: the unknown-outcome panel explains it.
    } finally {
      setBusy(false);
    }
  }

  let explanation: ReactElement;
  if (readState === 'loading')
    explanation = <Spinner aria-label={t('status.loading')} />;
  else if (readState === 'failed')
    explanation = <span>{t('approvals.submitConfirm.loadFailed')}</span>;
  else if (refusal) explanation = <span>{refusal}</span>;
  else if (incomplete)
    explanation = <span>{t('approvals.submitConfirm.incomplete')}</span>;
  else
    explanation = (
      <span className='flex flex-col gap-2'>
        <span>{t('approvals.submitConfirm.description')}</span>
        {(fresh ?? approval).files.length ? (
          // Submitting freezes the files too.
          <span>{t('approvals.files.submitNote')}</span>
        ) : null}
      </span>
    );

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
        <UnknownOutcome
          outcome={outcome}
          onResend={(input) => void run(input)}
          check={check}
          onReleased={(result) => {
            if (result === 'committed') {
              onClose();
              handlers.onDone('submit');
            }
          }}
        />
        <ActionFailure failure={failure} />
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
          {readState === 'ready' && incomplete ? (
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
              disabled={readState !== 'ready' || Boolean(refusal) || busy}
              focusableWhenDisabled
              onClick={() =>
                void run({
                  action: 'submit',
                  ...(version
                    ? { version }
                    : approval.returnedRun
                      ? { returnedRun: approval.returnedRun }
                      : {}),
                })
              }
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

/**
 * Withdraw, which takes a waiting approval back to change it and submit it again, or Cancel, which ends one that is the
 * applicant's already: a destructive confirmation, as it cannot be submitted again.
 */
export function TakeBackConfirm({
  action,
  approval,
  open,
  onClose,
  handlers,
}: {
  readonly action: 'withdraw' | 'cancel';
  readonly approval: ApprovalDetail;
  readonly open: boolean;
  readonly onClose: () => void;
  readonly handlers: ActionHandlers;
}): ReactElement {
  const { t } = useTranslation();
  const format = useApprovalFormat();
  const { outcome, fire, check } = useApprovalAction(approval, action);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<'failed' | 'forbidden' | 'session'>();
  const canceling = action === 'cancel';
  const TakeBackIcon = canceling ? CircleSlashIcon : Undo2Icon;

  async function run(input: ActionInput): Promise<void> {
    if (busy) return;
    setBusy(true);
    setFailure(undefined);
    try {
      const result = await fire(input);
      if (result === undefined) return;
      onClose();
      handlers.onDone(action);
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
            {t(`approvals.${action}Confirm.title`, {
              number: titleOf(approval, format),
            })}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {t(`approvals.${action}Confirm.description`)}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <UnknownOutcome
          outcome={outcome}
          onResend={(input) => void run(input)}
          check={check}
          onReleased={(result) => {
            if (result === 'committed') {
              onClose();
              handlers.onDone(action);
            }
          }}
        />
        <ActionFailure failure={failure} />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>
            {t('actions.cancel')}
          </AlertDialogCancel>
          <Button
            variant={canceling ? 'destructive' : 'default'}
            disabled={busy}
            focusableWhenDisabled
            onClick={() => void run({ action })}
          >
            {busy ? (
              <Spinner data-icon='inline-start' />
            ) : (
              <TakeBackIcon data-icon='inline-start' />
            )}
            {t(`approvals.actions.${action}`)}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

const DECISION_STYLE = {
  approve: { icon: CheckIcon, variant: 'default' },
  reject: { icon: XIcon, variant: 'destructive' },
  return: { icon: CornerUpLeftIcon, variant: 'default' },
} as const;

/**
 * Approve, reject or return to the applicant: a small dialog of one field, a comment the approval definition may
 * require (to reject or return it does). ⌘/Ctrl Enter in the text confirms; validation on confirm, then on every
 * change.
 */
export function DecisionDialog({
  approval,
  decision,
  open,
  onClose,
  handlers,
}: {
  readonly approval: ApprovalDetail;
  readonly decision: ApprovalDecision;
  readonly open: boolean;
  readonly onClose: () => void;
  readonly handlers: ActionHandlers;
}): ReactElement {
  const { t } = useTranslation();
  const format = useApprovalFormat();
  const { outcome, fire, check } = useApprovalAction(approval, decision);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [fieldError, setFieldError] = useState<string>();
  const [failure, setFailure] = useState<'failed' | 'forbidden' | 'session'>();
  const textRef = useRef<HTMLTextAreaElement>(null);
  const required = approval.task?.needsComment[decision] ?? false;
  const { icon: Icon, variant } = DECISION_STYLE[decision];
  const id = `approval-${decision}-comment`;

  function problem(value: string): string | undefined {
    if (required && !value.trim())
      return t(`approvals.${decision}Dialog.reasonRequired`);
    if (value.length > MAX_COMMENT)
      return t('approvals.commentTooLong', { max: MAX_COMMENT });
    return undefined;
  }

  async function run(input?: ActionInput): Promise<void> {
    if (busy) return;
    const { task } = approval;
    if (!input && !task) return;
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
          action: decision,
          taskId: task!.id,
          revision: task!.revision,
          ...(trimmed ? { comment: trimmed } : {}),
        },
      );
      if (result === undefined) return;
      onClose();
      handlers.onDone(decision);
    } catch (error: unknown) {
      const status = statusOf(error);
      const reason = reasonOf(error);
      if (status === 400 && reason === 'COMMENT_REQUIRED') {
        setChecking(true);
        setFieldError(
          problem(comment) ?? t(`approvals.${decision}Dialog.reasonRequired`),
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
            {t(`approvals.${decision}Dialog.title`, {
              number: titleOf(approval, format),
            })}
          </DialogTitle>
        </DialogHeader>
        <FeedbackForm
          noValidate
          values={() => ({ comment })}
          savedValues={{ comment: '' }}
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
            <ActionFailure failure={failure} />
            <Field data-invalid={fieldError ? true : undefined}>
              <FieldLabel htmlFor={id}>
                {decision === 'approve'
                  ? t('approvals.fields.comment')
                  : t(`approvals.${decision}Dialog.reason`)}
                {required ? <RequiredMark /> : null}
              </FieldLabel>
              <Textarea
                ref={textRef}
                id={id}
                value={comment}
                readOnly={busy}
                aria-required={required || undefined}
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
        </FeedbackForm>
        <DialogFooter>
          <Button variant='outline' disabled={busy} onClick={onClose}>
            {t('actions.cancel')}
          </Button>
          <Button
            variant={variant}
            disabled={busy}
            focusableWhenDisabled
            onClick={() => void run()}
          >
            {busy ? (
              <Spinner data-icon='inline-start' />
            ) : (
              <Icon data-icon='inline-start' />
            )}
            {t(`approvals.actions.${decision}`)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** A refusal that leaves the dialog open: no right (403), an ended session (401), or another plain failure. */
function ActionFailure({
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

/** A dialog names the approval by its number and its item, as its page's title does: "A-2 折扣". */
function titleOf(
  approval: ApprovalDetail,
  format: ReturnType<typeof useApprovalFormat>,
): string {
  return `${format.number(approval.number)} ${format.itemName(approval.item)}`;
}
