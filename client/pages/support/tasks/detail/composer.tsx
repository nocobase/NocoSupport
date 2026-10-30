import { useApiClient } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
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
import { Button } from '#components/ui/button';
import { Field, FieldError } from '#components/ui/field';
import { Kbd } from '#components/ui/kbd';
import { Spinner } from '#components/ui/spinner';
import { Textarea } from '#components/ui/textarea';

import {
  AddFilesButton,
  AttachFilesField,
  DropHint,
} from '../../attachments/attach-files-field.js';
import {
  pasteFiles,
  sendBlockedReason,
  useFileDrop,
} from '../../attachments/drop.js';
import {
  freshFiles,
  usePendingFiles,
} from '../../attachments/use-pending-files.js';
import { reasonOf, statusOf, unattachableFiles } from '../../errors.js';
import { UnknownOutcome } from '../../unknown-outcome.js';
import {
  type OriginalAttempt,
  recordedSince,
  usePendingOutcome,
} from '../../use-pending-outcome.js';
import {
  readDraft,
  readDraftExtras,
  writeDraft,
  writeDraftExtras,
} from '../../tickets/drafts.js';
import { sendModifierKey } from '../../tickets/format.js';
import type { TaskDetail, TaskEntry } from '../types.js';

const MAX = 30000;
const COUNT_FROM = 29000;
/** The server keeps an unsent upload this long; a restored draft drops older files. */
const RETENTION_HOURS = 24;

interface NoteInput {
  readonly type: 'note';
  readonly content: string;
  /** The uploads sent with it (attachments design §3.6). */
  readonly fileIds?: readonly string[];
}

/** Adds a note to the task's history (design §3.4): one mode, ⌘/Ctrl Enter to send, the draft kept per task. */
export function TaskComposer({
  task,
  onPosted,
  onRefresh,
  onForbidden,
  onNotFound,
}: {
  readonly task: TaskDetail;
  readonly onPosted: (entries: readonly TaskEntry[], task: TaskDetail) => void;
  /** Reads the task and its history again (checking an unknown result). */
  readonly onRefresh: () => void;
  readonly onForbidden: () => void;
  readonly onNotFound: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const { session } = useAuthentication();
  const userId = session?.user.id;
  // Drafts share the tickets' store, keyed so a task never meets a ticket's draft.
  const draftKey = `task:${task.id}`;
  const [text, setText] = useState(() => readDraft(userId, draftKey));
  const [sending, setSending] = useState(false);
  const [fieldError, setFieldError] = useState<string>();
  // Set by a failed send and cleared by a successful one; while set the text is checked as it changes (T3.3).
  const [checking, setChecking] = useState(false);
  const [failure, setFailure] = useState<'failed' | 'sessionExpired'>();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const outcome = usePendingOutcome<NoteInput>(
    `${userId}:support:task-entry:${task.id}`,
  );
  const addId = useId();
  const [restored] = useState(() =>
    freshFiles(readDraftExtras(userId, draftKey).files ?? [], RETENTION_HOURS),
  );
  const pending = usePendingFiles({
    kind: 'staff',
    initial: restored.kept,
    onSessionExpired: () => setFailure('sessionExpired'),
    onChange: (files) => writeDraftExtras(userId, draftKey, { files }),
  });
  const drop = useFileDrop(pending);
  const { setLocked } = pending;
  useEffect(() => {
    setLocked(outcome.unknown);
  }, [outcome.unknown, setLocked]);
  const blockedReason = sendBlockedReason(pending, t);
  // "Write something or attach a file" goes once a file is added (the files are the message then).
  const shownError =
    fieldError === t('attachments.contentOrFiles') && pending.items.length > 0
      ? undefined
      : fieldError;

  useEffect(() => {
    writeDraft(userId, draftKey, text);
  }, [userId, draftKey, text]);
  const hasDraft = text.trim() !== '';
  useEffect(() => {
    if (!hasDraft) return;
    const warn = (event: BeforeUnloadEvent): void => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [hasDraft]);

  function contentError(
    value: string,
    withFiles = pending.items.length > 0,
  ): string | undefined {
    if (!value.trim())
      return withFiles ? undefined : t('attachments.contentOrFiles');
    if (value.length > MAX) return t('support.tooLong', { max: MAX });
    return undefined;
  }

  /** `again` repeats an attempt whose result is unknown, exactly as it was sent (same operation key). */
  async function send(again?: NoteInput): Promise<void> {
    if (sending) return;
    if (!again && pending.blocking) return;
    const invalid = again ? undefined : contentError(text);
    if (invalid) {
      setChecking(true);
      setFieldError(invalid);
      textareaRef.current?.focus();
      return;
    }
    setFieldError(undefined);
    setFailure(undefined);
    setSending(true);
    const json: NoteInput = again ?? {
      type: 'note',
      content: text.trim(),
      ...(pending.ids.length > 0 ? { fileIds: [...pending.ids] } : {}),
    };
    try {
      const result = await outcome.run(json, (key) =>
        api.request<{ data: { entries: TaskEntry[]; task: TaskDetail } }>({
          path: `tasks/${encodeURIComponent(task.id)}/entries`,
          method: 'POST',
          headers: { 'Idempotency-Key': key },
          json,
        }),
      );
      if (!result) return;
      setChecking(false);
      // Sent again after an unknown result: text edited meanwhile stays for its own send.
      if (!again || text.trim() === json.content) {
        setText('');
        writeDraft(userId, draftKey, '');
      }
      pending.clear();
      writeDraftExtras(userId, draftKey, { files: [] });
      onPosted(result.data.entries, result.data.task);
      textareaRef.current?.focus();
    } catch (error: unknown) {
      const status = statusOf(error);
      if (status === 401) setFailure('sessionExpired');
      else if (status === 403) onForbidden();
      else if (status === 404) onNotFound();
      else if (reasonOf(error) === 'FILE_NOT_ATTACHABLE')
        pending.markNotAttachable(unattachableFiles(error));
      else if (reasonOf(error) === 'TOO_MANY_ATTACHMENTS')
        setFieldError(
          t('attachments.tooManyOnSend', {
            max: pending.policy?.maxFiles ?? pending.items.length,
          }),
        );
      else if (status === 400) {
        setChecking(true);
        setFieldError(contentError(text) ?? t('tickets.form.contentRequired'));
      } else setFailure('failed');
    } finally {
      setSending(false);
    }
  }

  /** The history as the server has it: is the note there (by this person, same words)? */
  async function check(
    original: OriginalAttempt<NoteInput> | undefined,
  ): Promise<'found' | 'notFound'> {
    onRefresh();
    if (!original) return 'notFound';
    const { data } = await api.request<{ data: TaskEntry[] }>({
      path: `tasks/${encodeURIComponent(task.id)}/entries`,
      query: { limit: '50' },
    });
    const sent = original.input.fileIds ?? [];
    const found = data.some(
      (entry) =>
        entry.type === 'note' &&
        entry.actorId === userId &&
        recordedSince(entry.at, original) &&
        (sent.length > 0
          ? sent.every((id) => entry.files?.some((file) => file.id === id))
          : entry.content === original.input.content),
    );
    if (found && text.trim() === original.input.content) {
      setText('');
      writeDraft(userId, draftKey, '');
    }
    if (found) {
      pending.clear();
      writeDraftExtras(userId, draftKey, { files: [] });
    }
    return found ? 'found' : 'notFound';
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>): void {
    if (
      event.key === 'Enter' &&
      (event.metaKey || event.ctrlKey) &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      void send();
    }
  }

  return (
    <section
      aria-label={t('tasks.composer.label')}
      data-dragging={drop.dragging ? true : undefined}
      className='flex flex-col gap-3 rounded-lg border bg-card p-4 data-dragging:border-dashed data-dragging:border-primary lg:sticky lg:bottom-4'
      {...drop.handlers}
    >
      <UnknownOutcome
        outcome={outcome}
        onResend={(input) => void send(input)}
        check={check}
        onReleased={() => textareaRef.current?.focus()}
      />
      {failure === 'sessionExpired' ? (
        <SessionExpiredAlert inline />
      ) : failure && !(failure === 'failed' && outcome.unknown) ? (
        <Alert variant='destructive'>
          <AlertDescription>{t('tasks.composer.failed')}</AlertDescription>
        </Alert>
      ) : null}
      <Field data-invalid={shownError ? true : undefined}>
        <Textarea
          ref={textareaRef}
          value={text}
          readOnly={sending}
          aria-label={t('tasks.composer.label')}
          aria-invalid={shownError ? true : undefined}
          placeholder={t('tasks.composer.placeholder')}
          className='max-h-64 min-h-24'
          onChange={(event) => {
            setText(event.target.value);
            if (checking) setFieldError(contentError(event.target.value));
          }}
          onKeyDown={onKeyDown}
          onPaste={pasteFiles(pending)}
        />
        {shownError ? <FieldError>{shownError}</FieldError> : null}
      </Field>
      <DropHint dragging={drop.dragging} />
      {restored.expired > 0 ? (
        <p className='text-sm text-muted-foreground'>
          {t('attachments.expiredDropped', { count: restored.expired })}
        </p>
      ) : null}
      <AttachFilesField pending={pending} hideButton addButtonId={addId} />
      <div className='flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between'>
        <span className='flex flex-wrap items-center gap-2 text-xs text-muted-foreground'>
          <Kbd>
            {t('tickets.composer.shortcut', { key: sendModifierKey() })}
          </Kbd>
          <AddFilesButton id={addId} pending={pending} size='sm' />
          {text.length >= COUNT_FROM ? (
            <span className='tabular-nums'>
              {t('tickets.composer.count', { count: text.length, max: MAX })}
            </span>
          ) : null}
        </span>
        <div className='flex flex-col-reverse gap-2 sm:flex-row sm:items-center'>
          {blockedReason ? (
            <span className='text-sm text-muted-foreground'>
              {blockedReason}
            </span>
          ) : null}
          <Button
            disabled={sending || blockedReason !== null}
            focusableWhenDisabled
            onClick={() => void send()}
          >
            {sending ? <Spinner data-icon='inline-start' /> : null}
            {t('tasks.composer.send')}
          </Button>
        </div>
      </div>
    </section>
  );
}
