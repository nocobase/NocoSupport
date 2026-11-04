import { useApiClient, useToaster } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import { EyeIcon, LockIcon, MessageSquareIcon } from 'lucide-react';
import {
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';

import { SessionExpiredAlert } from '#components/session-expired-alert';
import { Alert, AlertDescription } from '#components/ui/alert';
import { Button } from '#components/ui/button';
import { Field, FieldDescription, FieldError } from '#components/ui/field';
import { Kbd } from '#components/ui/kbd';
import { Spinner } from '#components/ui/spinner';
import { Tabs, TabsList, TabsTrigger } from '#components/ui/tabs';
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
} from '../drafts.js';
import { sendModifierKey, useTicketFormat } from '../format.js';
import type { Entry, OptionSubstatus, TicketDetail } from '../types.js';

type Mode = 'reply' | 'note' | 'customerMessage';
const MODES: readonly Mode[] = ['reply', 'note', 'customerMessage'];
const MAX = 30000;
const COUNT_FROM = 29000;
/** The server keeps an unsent upload this long (`unattachedRetentionHours`); a restored draft drops older files. */
const RETENTION_HOURS = 24;

interface EntryInput {
  readonly type: Mode;
  readonly content: string;
  /** The uploads sent with it (attachments design I-6); the server attaches only the caller's own unattached ones. */
  readonly fileIds?: readonly string[];
  readonly then?: {
    readonly transition: 'pause';
    readonly substatusId: string;
  };
}

export interface ComposerProps {
  readonly ticket: TicketDetail;
  /** The paused default, which "Reply and set to …" pauses with; it never needs a time (DEFAULT_NEEDS_TIME). */
  readonly pausedDefault: OptionSubstatus | undefined;
  readonly onPosted: (entries: readonly Entry[], ticket: TicketDetail) => void;
  /** The ticket moved on under the composer: read it again. */
  readonly onStale: () => void;
  readonly onForbidden: () => void;
  readonly onNotFound: () => void;
}

/** Writes a reply, an internal note or the customer's words to the timeline (design §3.4, I-5). */
export function Composer({
  ticket,
  pausedDefault,
  onPosted,
  onStale,
  onForbidden,
  onNotFound,
}: ComposerProps): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const format = useTicketFormat();
  const { session } = useAuthentication();
  const userId = session?.user.id;
  // A draft comes back on the tab it was written in, with its files (attachments design §3.2): an internal note's
  // draft never reopens as a reply. Files past the server's retention are gone and dropped here.
  const [restored] = useState(() => {
    const extras = readDraftExtras(userId, ticket.id);
    const fresh = freshFiles(extras.files ?? [], RETENTION_HOURS);
    return {
      mode: MODES.find((item) => item === extras.mode) ?? 'reply',
      files: fresh.kept,
      expired: fresh.expired,
    };
  });
  const [mode, setMode] = useState<Mode>(restored.mode);
  const [text, setText] = useState(() => readDraft(userId, ticket.id));
  const [sending, setSending] = useState<'send' | 'sendAndPause' | null>(null);
  const [fieldError, setFieldError] = useState<string>();
  // Set by a failed send and cleared by a successful one; while set the text is checked as it changes (T3.3).
  const [checking, setChecking] = useState(false);
  const [failure, setFailure] = useState<
    'failed' | 'stateChanged' | 'sessionExpired'
  >();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const outcome = usePendingOutcome<EntryInput>(
    `${userId}:support:ticket-entry:${ticket.id}`,
  );
  const addId = useId();
  const pending = usePendingFiles({
    kind: 'staff',
    initial: restored.files,
    onSessionExpired: () => setFailure('sessionExpired'),
    onChange: (files) => writeDraftExtras(userId, ticket.id, { files }),
  });
  const drop = useFileDrop(pending);
  const { setLocked } = pending;
  // While a send's outcome is unknown its files stay as they were sent (design I-9).
  useEffect(() => {
    setLocked(outcome.unknown);
  }, [outcome.unknown, setLocked]);

  // A draft survives leaving the page; reloading the browser asks first (design §3.4).
  useEffect(() => {
    writeDraft(userId, ticket.id, text);
  }, [userId, ticket.id, text]);
  // The tab goes with the draft (attachments design §3.2): written whenever there is a draft to keep it with, so a
  // tab chosen before anything was typed or attached is kept once something is.
  const hasFiles = pending.items.length > 0;
  useEffect(() => {
    writeDraftExtras(userId, ticket.id, { mode });
  }, [userId, ticket.id, mode, text, hasFiles]);
  const hasDraft = text.trim() !== '' || pending.ids.length > 0;
  useEffect(() => {
    if (!hasDraft) return;
    const warn = (event: BeforeUnloadEvent): void => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [hasDraft]);

  const canPause =
    ticket.status === 'pending' &&
    ticket.available.some(
      (transition) => transition.name === 'pause' && transition.allowed,
    ) &&
    pausedDefault !== undefined &&
    !pausedDefault.needsPausedUntil;

  function contentError(
    value: string,
    withFiles = pending.items.length > 0,
  ): string | undefined {
    // Files alone are a message (attachments design Q1); with neither, say both ways.
    if (!value.trim())
      return withFiles ? undefined : t('attachments.contentOrFiles');
    if (value.length > MAX) return t('tickets.form.tooLong', { max: MAX });
    return undefined;
  }

  /** `again` repeats an attempt whose result is unknown, exactly as it was sent (same operation key). */
  async function send(andPause: boolean, again?: EntryInput): Promise<void> {
    if (sending) return;
    // Files still uploading or failed hold the send; the status beside the buttons says why (I7).
    if (!again && pending.blocking) return;
    const content = text.trim();
    const invalid = again ? undefined : contentError(text);
    if (invalid) {
      setChecking(true);
      setFieldError(invalid);
      textareaRef.current?.focus();
      return;
    }
    setFieldError(undefined);
    setFailure(undefined);
    setSending(andPause ? 'sendAndPause' : 'send');
    const json: EntryInput = again ?? {
      type: mode,
      content,
      ...(pending.ids.length > 0 ? { fileIds: [...pending.ids] } : {}),
      ...(andPause && pausedDefault
        ? { then: { transition: 'pause', substatusId: pausedDefault.id } }
        : {}),
    };
    try {
      const result = await outcome.run(json, (key) =>
        api.request<{ data: { entries: Entry[]; ticket: TicketDetail } }>({
          path: `tickets/${encodeURIComponent(ticket.id)}/entries`,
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
        writeDraft(userId, ticket.id, '');
      }
      // The files went with it.
      pending.clear();
      writeDraftExtras(userId, ticket.id, { files: [] });
      onPosted(result.data.entries, result.data.ticket);
      if (andPause && pausedDefault)
        toaster.show({
          type: 'success',
          title: t('tickets.composer.repliedAndPaused', {
            name: format.substatusName(pausedDefault),
          }),
        });
      textareaRef.current?.focus();
    } catch (error: unknown) {
      const status = statusOf(error);
      if (status === 401) setFailure('sessionExpired');
      else if (status === 403) onForbidden();
      else if (status === 404 && reasonOf(error) === 'TICKET_NOT_FOUND')
        onNotFound();
      // File refusals first: on Reply and set to… they are 400s too, and they are about the files, not the ticket (B2).
      else if (reasonOf(error) === 'FILE_NOT_ATTACHABLE') {
        // Files that can no longer go with it (expired, not the caller's): marked, the rest kept (design §5).
        pending.markNotAttachable(unattachableFiles(error));
      } else if (reasonOf(error) === 'TOO_MANY_ATTACHMENTS') {
        setFieldError(
          t('attachments.tooManyOnSend', {
            max: pending.policy?.maxFiles ?? pending.items.length,
          }),
        );
      } else if (
        status === 409 ||
        (andPause && status !== undefined && status >= 400 && status < 500)
      ) {
        // The ticket moved on, or its pause was refused: nothing was written and the text stays (C-10).
        setFailure('stateChanged');
        onStale();
      } else if (status === 400) {
        setChecking(true);
        setFieldError(contentError(text) ?? t('tickets.form.contentRequired'));
      } else setFailure('failed');
    } finally {
      setSending(null);
    }
  }

  /** The entries as the server has them: is the attempt there (by this person, same type and words)? */
  async function check(
    original: OriginalAttempt<EntryInput> | undefined,
  ): Promise<'found' | 'notFound'> {
    onStale();
    if (!original) return 'notFound';
    const { data } = await api.request<{ data: Entry[] }>({
      path: `tickets/${encodeURIComponent(ticket.id)}/entries`,
      query: { limit: '50' },
    });
    // With files, the entry is the one carrying those files (their ids are unique); without, the same words.
    const sent = original.input.fileIds ?? [];
    const found = data.some(
      (entry) =>
        entry.type === original.input.type &&
        entry.actorId === userId &&
        recordedSince(entry.at, original) &&
        (sent.length > 0
          ? sent.every((id) => entry.files?.some((file) => file.id === id))
          : entry.content === original.input.content),
    );
    if (found && text.trim() === original.input.content) {
      setText('');
      writeDraft(userId, ticket.id, '');
    }
    if (found) {
      pending.clear();
      writeDraftExtras(userId, ticket.id, { files: [] });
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
      void send(false);
    }
  }

  const visibility: ReactNode =
    mode === 'note' ? (
      <>
        <LockIcon aria-hidden='true' />
        {t('attachments.visible.note')}
      </>
    ) : mode === 'customerMessage' ? (
      <>
        <MessageSquareIcon aria-hidden='true' />
        {t('attachments.visible.customerMessage')}
      </>
    ) : (
      <>
        <EyeIcon aria-hidden='true' />
        {ticket.portalVisible
          ? t('attachments.visible.reply')
          : t('attachments.visible.replyManual')}
      </>
    );
  const blockedReason = sendBlockedReason(pending, t);
  // "Write something or attach a file" goes once a file is added (the files are the message then).
  const shownError =
    fieldError === t('attachments.contentOrFiles') && pending.items.length > 0
      ? undefined
      : fieldError;

  const hint = (() => {
    if (mode === 'reply')
      // Keyed on what the portal shows, not on the source (portal design §3.8).
      return ticket.portalVisible
        ? ticket.portalAudience === 'company'
          ? t('tickets.composer.hint.replyPortalCompany')
          : t('tickets.composer.hint.replyPortal')
        : t('tickets.composer.hint.replyManual');
    if (mode === 'note') return t('tickets.composer.hint.note');
    const base = t('tickets.composer.hint.customerMessage');
    if (ticket.status === 'paused')
      return `${base} ${t('tickets.composer.hint.customerMessagePaused')}`;
    if (ticket.status === 'done')
      return `${base} ${t('tickets.composer.hint.customerMessageDone')}`;
    return base;
  })();

  return (
    <section
      aria-label={t('tickets.composer.label')}
      data-dragging={drop.dragging ? true : undefined}
      // Under the conversation, which scrolls: it does not give up height to it.
      className='flex shrink-0 flex-col gap-3 rounded-lg border bg-card p-4 data-dragging:border-dashed data-dragging:border-primary'
      {...drop.handlers}
    >
      <Tabs
        value={mode}
        onValueChange={(value) => {
          const next = value as Mode;
          setMode(next);
          writeDraftExtras(userId, ticket.id, { mode: next });
          // A change of audience for files already added is said aloud too (design I-7).
          if (
            pending.items.length > 0 &&
            (next === 'note') !== (mode === 'note')
          )
            pending.announce(
              next === 'note'
                ? t('attachments.visibleNow.internal')
                : t('attachments.visibleNow.customer'),
            );
        }}
      >
        <TabsList>
          {MODES.map((item) => (
            <TabsTrigger key={item} value={item}>
              {t(`tickets.composer.modes.${item}`)}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <UnknownOutcome
        outcome={outcome}
        onResend={(input) => void send(input.then !== undefined, input)}
        check={check}
        onReleased={() => textareaRef.current?.focus()}
      />
      {failure === 'sessionExpired' ? (
        <SessionExpiredAlert inline />
      ) : failure && !(failure === 'failed' && outcome.unknown) ? (
        <Alert variant='destructive'>
          <AlertDescription>
            {failure === 'stateChanged'
              ? t('tickets.composer.stateChanged')
              : t('tickets.composer.failed')}
          </AlertDescription>
        </Alert>
      ) : null}
      <Field data-invalid={shownError ? true : undefined}>
        <Textarea
          ref={textareaRef}
          value={text}
          readOnly={sending !== null}
          aria-label={t(`tickets.composer.modes.${mode}`)}
          aria-invalid={shownError ? true : undefined}
          placeholder={t(`tickets.composer.placeholder.${mode}`)}
          className='max-h-64 min-h-24'
          onChange={(event) => {
            setText(event.target.value);
            // After a failed send the text is checked again as it changes (guideline T3.3).
            if (checking) setFieldError(contentError(event.target.value));
          }}
          onKeyDown={onKeyDown}
          onPaste={pasteFiles(pending)}
        />
        <FieldDescription>{hint}</FieldDescription>
        {shownError ? <FieldError>{shownError}</FieldError> : null}
      </Field>
      <DropHint dragging={drop.dragging} />
      {restored.expired > 0 ? (
        <p className='text-sm text-muted-foreground'>
          {t('attachments.expiredDropped', { count: restored.expired })}
        </p>
      ) : null}
      <AttachFilesField
        pending={pending}
        visibility={visibility}
        hideButton
        addButtonId={addId}
      />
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
          {mode === 'reply' && canPause && pausedDefault ? (
            <Button
              variant='outline'
              disabled={sending !== null || blockedReason !== null}
              focusableWhenDisabled
              onClick={() => void send(true)}
            >
              {sending === 'sendAndPause' ? (
                <Spinner data-icon='inline-start' />
              ) : null}
              {t('tickets.composer.send.replyAndPause', {
                name: format.substatusName(pausedDefault),
              })}
            </Button>
          ) : null}
          <Button
            disabled={sending !== null || blockedReason !== null}
            focusableWhenDisabled
            onClick={() => void send(false)}
          >
            {sending === 'send' ? <Spinner data-icon='inline-start' /> : null}
            {t(`tickets.composer.send.${mode}`)}
          </Button>
        </div>
      </div>
    </section>
  );
}
