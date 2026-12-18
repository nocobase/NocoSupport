import { useApiClient } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import {
  type ReactElement,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';

import { SessionExpiredAlert } from '#components/session-expired-alert';
import { Alert, AlertDescription } from '#components/ui/alert';
import { Button } from '#components/ui/button';
import { Field, FieldError } from '#components/ui/field';
import type { RichTextMention } from '#components/rich-text-editor';
import { Spinner } from '#components/ui/spinner';

import { AttachFilesField } from '../../attachments/attach-files-field.js';
import {
  DescriptionEditor,
  type DescriptionEditorHandle,
} from '../../attachments/lazy-description-editor.js';
import { sendBlockedReason } from '../../attachments/drop.js';
import { inlineFileIds } from '../../attachments/inline-files.js';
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
import { personMark } from '../../option-marks.js';
import type { Named } from '../../types.js';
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

/**
 * Comments on the task (stored as notes in its history, design §3.4): rich text with files where they are written about,
 * `@` to mention a colleague, who is told (server `taskEntryNotices`), ⌘/Ctrl Enter to send, the draft kept per task.
 */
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
  const editorRef = useRef<DescriptionEditorHandle>(null);
  const editorId = useId();
  const searchColleagues = useColleagueSearch(userId);
  const outcome = usePendingOutcome<NoteInput>(
    `${userId}:support:task-entry:${task.id}`,
  );
  // oxlint-disable-next-line react/hook-use-state -- Keep the initial value for this mount.
  const [restored] = useState(() =>
    freshFiles(readDraftExtras(userId, draftKey).files ?? [], RETENTION_HOURS),
  );
  const pending = usePendingFiles({
    kind: 'staff',
    initial: restored.kept,
    onSessionExpired: () => setFailure('sessionExpired'),
    onChange: (files) => writeDraftExtras(userId, draftKey, { files }),
  });
  const { setLocked } = pending;
  useEffect(() => {
    setLocked(outcome.unknown);
  }, [outcome.unknown, setLocked]);
  const blockedReason = sendBlockedReason(pending, t);
  // Nothing written and no file: the button stays grey and ⌘/Ctrl Enter does nothing.
  const empty = text.trim() === '' && pending.items.length === 0;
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
    if (!again && (pending.blocking || empty)) return;
    const invalid = again ? undefined : contentError(text);
    if (invalid) {
      setChecking(true);
      setFieldError(invalid);
      editorRef.current?.focus();
      return;
    }
    setFieldError(undefined);
    setFailure(undefined);
    setSending(true);
    // The files the text holds: one taken out of it does not go with the comment.
    const inline = inlineFileIds(text);
    const sentFiles = pending.ids.filter((id) => inline.has(id));
    const json: NoteInput = again ?? {
      type: 'note',
      content: text.trim(),
      ...(sentFiles.length > 0 ? { fileIds: sentFiles } : {}),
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
      editorRef.current?.focus();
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

  return (
    // The page holds it at the history's foot (`COMPOSER_FOOT`).
    <section
      aria-label={t('tasks.composer.label')}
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
          <AlertDescription>{t('tasks.composer.failed')}</AlertDescription>
        </Alert>
      ) : null}
      <Field data-invalid={shownError ? true : undefined}>
        <DescriptionEditor
          ref={editorRef}
          id={editorId}
          label={t('tasks.composer.label')}
          placeholder={t('tasks.composer.placeholder')}
          value={text}
          onChange={(next) => {
            setText(next);
            if (checking) setFieldError(contentError(next));
          }}
          pending={pending}
          invalid={Boolean(shownError)}
          disabled={sending}
          onSubmit={() => void send()}
          onMentionSearch={searchColleagues}
          compact
          // One line on a phone, two on a wider screen, until something is written.
          short
          // On the page itself rather than in a card, as a ticket's reply box is: its own white ground.
          className='bg-card'
          // The send button sits in the box, at the foot of what it sends.
          footer={
            <>
              {text.length >= COUNT_FROM ? (
                <span className='mr-auto pl-1 text-xs text-muted-foreground tabular-nums'>
                  {t('tickets.composer.count', {
                    count: text.length,
                    max: MAX,
                  })}
                </span>
              ) : null}
              {blockedReason ? (
                <span className='text-sm text-muted-foreground'>
                  {blockedReason}
                </span>
              ) : null}
              <Button
                size='sm'
                disabled={sending || empty || blockedReason !== null}
                focusableWhenDisabled
                onClick={() => void send()}
              >
                {sending ? <Spinner data-icon='inline-start' /> : null}
                {t('tasks.composer.send')}
                <kbd
                  aria-hidden='true'
                  className='rounded-sm bg-primary-foreground/15 px-1 font-sans text-xs'
                >
                  {sendModifierKey()} ↵
                </kbd>
              </Button>
            </>
          }
        />
        {shownError ? <FieldError>{shownError}</FieldError> : null}
      </Field>
      {restored.expired > 0 ? (
        <p className='text-sm text-muted-foreground'>
          {t('attachments.expiredDropped', { count: restored.expired })}
        </p>
      ) : null}
      <AttachFilesField pending={pending} hideButton hideDone />
    </section>
  );
}

/** The colleagues `@` offers: people tasks can be given to (`/supportAssignees`) by name, the writer left out. */
function useColleagueSearch(
  userId: string | undefined,
): (query: string) => Promise<readonly RichTextMention[]> {
  const api = useApiClient();
  const { t } = useTranslation();
  return useCallback(
    async (query: string) => {
      try {
        const { data } = await api.request<{ data: Colleague[] }>({
          path: 'supportAssignees',
          query: { ...(query ? { q: query } : {}), limit: 8 },
        });
        // Each with their avatar, and their roles beside the name so two of the same name can be told apart.
        return data
          .filter((person) => person.id !== userId)
          .map((person) => ({
            kind: 'user',
            id: person.id,
            name: person.name,
            icon: personMark(person),
            hint:
              (person.roles ?? [])
                .map((role) =>
                  typeof role.title === 'string'
                    ? role.title
                    : role.title
                      ? t(role.title.key, { ns: role.title.ns })
                      : role.key,
                )
                .join(t('tickets.activity.separator')) || undefined,
          }));
      } catch {
        return [];
      }
    },
    [api, t, userId],
  );
}

/** A person `/supportAssignees` answers, with the permission sets assigned to them. */
interface Colleague extends Named {
  readonly roles?: readonly {
    readonly key: string;
    readonly title:
      string | { readonly key: string; readonly ns: string } | null;
  }[];
}
