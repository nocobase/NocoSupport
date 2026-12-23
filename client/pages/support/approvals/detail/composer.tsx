import { useApiClient } from '@nocobase/app-client';
import { useApprovalApi } from '@nocobase/app-plugin-approvals/client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useEffect, useId, useRef, useState } from 'react';

import { SessionExpiredAlert } from '#components/session-expired-alert';
import { Alert, AlertDescription } from '#components/ui/alert';
import { Button } from '#components/ui/button';
import { Field, FieldError } from '#components/ui/field';
import { Spinner } from '#components/ui/spinner';

import {
  DescriptionEditor,
  type DescriptionEditorHandle,
} from '../../attachments/lazy-description-editor.js';
import { statusOf } from '../../errors.js';
import { readDraft, writeDraft } from '../../tickets/drafts.js';
import { sendModifierKey } from '../../tickets/format.js';
import { UnknownOutcome } from '../../unknown-outcome.js';
import {
  type OriginalAttempt,
  recordedSince,
  usePendingOutcome,
} from '../../use-pending-outcome.js';
import { type ApprovalDetail, MAX_COMMENT as MAX } from '../types.js';
import { readApproval } from '../use-approval-save.js';

interface CommentInput {
  readonly content: string;
}

/**
 * Comments on an approval, as a task's comment box: rich text, ⌘/Ctrl Enter to send, the draft kept per approval, a
 * result left unknown checked against the approval as the server has it. Text only: an approval's files are its own.
 * The approvals plugin keeps them, and tells whom it tells.
 */
export function ApprovalComposer({
  approval,
  onPosted,
  onRefresh,
  onForbidden,
  onNotFound,
}: {
  readonly approval: ApprovalDetail;
  readonly onPosted: (approval: ApprovalDetail) => void;
  /** Reads the approval again (checking an unknown result). */
  readonly onRefresh: () => void;
  readonly onForbidden: () => void;
  readonly onNotFound: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const approvals = useApprovalApi();
  const { session } = useAuthentication();
  const userId = session?.user.id;
  // Drafts share the tickets' store, keyed so an approval never meets a ticket's or a task's draft.
  const draftKey = `approval:${approval.id}`;
  const [text, setText] = useState(() => readDraft(userId, draftKey));
  const [sending, setSending] = useState(false);
  const [fieldError, setFieldError] = useState<string>();
  const [failure, setFailure] = useState<'failed' | 'sessionExpired'>();
  const editorRef = useRef<DescriptionEditorHandle>(null);
  const editorId = useId();
  const outcome = usePendingOutcome<CommentInput>(
    `${userId}:support:approval-comment:${approval.id}`,
  );
  const empty = text.trim() === '';

  useEffect(() => {
    writeDraft(userId, draftKey, text);
  }, [userId, draftKey, text]);

  /** `again` repeats an attempt whose result is unknown, exactly as it was sent (same operation key). */
  async function send(again?: CommentInput): Promise<void> {
    if (sending || (!again && empty)) return;
    if (!again && text.length > MAX) {
      setFieldError(t('support.tooLong', { max: MAX }));
      editorRef.current?.focus();
      return;
    }
    setFieldError(undefined);
    setFailure(undefined);
    setSending(true);
    const json: CommentInput = again ?? { content: text.trim() };
    try {
      const result = await outcome.run(json, async (requestId) => {
        await approvals.documentAction(approval.id, 'comment', {
          requestId,
          comment: json.content,
        });
        return readApproval(api, approval.id);
      });
      if (!result) return;
      // Sent again after an unknown result: text edited meanwhile stays for its own send.
      if (!again || text.trim() === json.content) {
        setText('');
        writeDraft(userId, draftKey, '');
      }
      onPosted(result);
      editorRef.current?.focus();
    } catch (error: unknown) {
      const status = statusOf(error);
      if (status === 401) setFailure('sessionExpired');
      else if (status === 403) onForbidden();
      else if (status === 404) onNotFound();
      else setFailure('failed');
    } finally {
      setSending(false);
    }
  }

  /** The approval as the server has it: is the comment there (by this person, same words)? */
  async function check(
    original: OriginalAttempt<CommentInput> | undefined,
  ): Promise<'found' | 'notFound'> {
    onRefresh();
    if (!original) return 'notFound';
    const latest = await readApproval(api, approval.id);
    const found = latest.history.some(
      (entry) =>
        entry.action === 'comment' &&
        entry.actor?.id === userId &&
        entry.comment === original.input.content &&
        recordedSince(entry.at, original),
    );
    if (found && text.trim() === original.input.content) {
      setText('');
      writeDraft(userId, draftKey, '');
    }
    return found ? 'found' : 'notFound';
  }

  return (
    // The page holds it at the history's foot (`COMPOSER_FOOT`).
    <section
      aria-label={t('approvals.composer.label')}
      className='flex flex-col gap-3'
    >
      <UnknownOutcome
        outcome={outcome}
        onResend={(input) => void send(input)}
        check={check}
        onReleased={() => editorRef.current?.focus()}
      />
      {failure === 'sessionExpired' ? (
        <SessionExpiredAlert inline />
      ) : failure && !(failure === 'failed' && outcome.unknown) ? (
        <Alert variant='destructive'>
          <AlertDescription>{t('approvals.composer.failed')}</AlertDescription>
        </Alert>
      ) : null}
      <Field data-invalid={fieldError ? true : undefined}>
        <DescriptionEditor
          ref={editorRef}
          id={editorId}
          label={t('approvals.composer.label')}
          placeholder={t('approvals.composer.placeholder')}
          value={text}
          onChange={(next) => {
            setText(next);
            if (fieldError && next.length <= MAX) setFieldError(undefined);
          }}
          filesRefused={t('approvals.composer.noFiles')}
          invalid={Boolean(fieldError)}
          disabled={sending}
          onSubmit={() => void send()}
          compact
          // One line on a phone, two on a wider screen, until something is written.
          short
          // On the page itself rather than in a card, as a task's comment box is: its own white ground.
          className='bg-card'
          // The send button sits in the box, at the foot of what it sends.
          footer={
            <Button
              size='sm'
              disabled={sending || empty}
              focusableWhenDisabled
              onClick={() => void send()}
            >
              {sending ? <Spinner data-icon='inline-start' /> : null}
              {t('approvals.composer.send')}
              <kbd
                aria-hidden='true'
                className='rounded-sm bg-primary-foreground/15 px-1 font-sans text-xs'
              >
                {sendModifierKey()} ↵
              </kbd>
            </Button>
          }
        />
        {fieldError ? <FieldError>{fieldError}</FieldError> : null}
      </Field>
    </section>
  );
}
