import { useTicketInsights } from './ticket-insights.js';
import { useApiClient, useToaster } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useListData } from '#hooks/use-list-data';
import { cn } from 'cn';
import { useTranslation } from '@nocobase/i18n/client';
import {
  CheckIcon,
  ChevronUpIcon,
  NotebookPenIcon,
  type LucideIcon,
  ReplyIcon,
  SparklesIcon,
  XIcon,
} from 'lucide-react';
import {
  Fragment,
  type ReactElement,
  type ReactNode,
  type RefObject,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import { SessionExpiredAlert } from '#components/session-expired-alert';
import { Alert, AlertDescription } from '#components/ui/alert';
import { Button } from '#components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '#components/ui/dropdown-menu';
import { Field, FieldError } from '#components/ui/field';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#components/ui/select';
import { Spinner } from '#components/ui/spinner';
import { Tooltip, TooltipContent, TooltipTrigger } from '#components/tooltip';

import {
  AgentDraft,
  type PreparedDraft,
  preparedRunOf,
} from './agent-draft.js';
import {
  OriginalInBox,
  ReplyLanguageControls,
  UntranslatedReplyQuestion,
} from './reply-language.js';
import { useLanguageName } from '../../languages.js';
import {
  sameLanguage,
  useReplyLanguage,
  writtenIn,
  writtenLanguage,
} from './reply-language-data.js';
import { useComposerRequests } from './composer-requests.js';
import { AttachFilesField } from '../../attachments/attach-files-field.js';
import type { PendingFile } from '../../attachments/use-pending-files.js';
import { sendBlockedReason } from '../../attachments/drop.js';
import {
  DescriptionEditor,
  type DescriptionEditorHandle,
} from '../../attachments/lazy-description-editor.js';
import { preloadDescriptionEditor } from '../../attachments/description-editor-loader.js';
import { withoutFiles } from '../../attachments/inline-files.js';
import {
  freshFiles,
  usePendingFiles,
} from '../../attachments/use-pending-files.js';
import { reasonOf, statusOf, unattachableFiles } from '../../errors.js';
import { useMailRecipients } from '../../mail/recipients.js';
import { IM_SOURCES } from '../../im-channel/use-im-acknowledgements.js';
import { ReplyRecipients } from '../../mail/recipients-view.js';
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
import { Hint } from '#components/hint';

type Mode = 'reply' | 'note';
const MODES: readonly Mode[] = ['reply', 'note'];
const MODE_ICONS: Readonly<Record<Mode, LucideIcon>> = {
  reply: ReplyIcon,
  note: NotebookPenIcon,
};
// Each action's own colour, on its icon wherever it shows: what goes to the customer, what stays inside, what came in.
const MODE_COLORS: Readonly<Record<Mode, string>> = {
  reply: 'text-primary',
  note: 'text-(--status-warning)',
};
const MAX = 30000;
const COUNT_FROM = 29000;
/** The server keeps an unsent upload this long (`unattachedRetentionHours`); a restored draft drops older files. */
const RETENTION_HOURS = 24;

/** What a reply does besides replying. The one last chosen is the send button's, on this browser. */
type ReplyAction = 'reply' | 'wait' | 'done' | 'close';
const REPLY_ACTIONS: readonly ReplyAction[] = [
  'reply',
  'wait',
  'done',
  'close',
];
const REPLY_ACTION_ICON: Readonly<Record<ReplyAction, string>> = {
  reply: 'text-primary',
  wait: 'text-(--status-warning)',
  done: 'text-(--status-success)',
  close: 'text-muted-foreground',
};

function readReplyAction(userId: string | undefined): ReplyAction {
  try {
    const stored = localStorage.getItem(`${userId}:support:reply-action`);
    return REPLY_ACTIONS.find((item) => item === stored) ?? 'reply';
  } catch {
    return 'reply';
  }
}
function writeReplyAction(
  userId: string | undefined,
  action: ReplyAction,
): void {
  try {
    localStorage.setItem(`${userId}:support:reply-action`, action);
  } catch {
    // The choice just lasts for this page.
  }
}

interface EntryInput {
  readonly type: Mode;
  readonly content: string;
  /** The uploads sent with it (attachments design I-6); the server attaches only the caller's own unattached ones. */
  readonly fileIds?: readonly string[];
  /** The agent's draft this reply was written from. */
  readonly agentDraftRunId?: string;
  /** The ticket whose channels it goes through, as chosen: this one or one merged into it. */
  readonly replyThroughId?: string;
  /** A reply translated before sending: what was written, in the team's language, kept for the team. */
  readonly original?: {
    readonly content: string;
    readonly language: string | null;
  };
  readonly then?:
    | { readonly transition: 'pause'; readonly substatusId: string }
    | { readonly transition: 'complete'; readonly substatusId?: string };
}

export interface ComposerProps {
  readonly ticket: TicketDetail;
  /** The paused default, which "Reply & …" pauses with; it never needs a time (DEFAULT_NEEDS_TIME). */
  readonly pausedDefault: OptionSubstatus | undefined;
  /** The closed status, which "Reply & close" ends the ticket with. */
  readonly closedStatus: OptionSubstatus | undefined;
  readonly onPosted: (entries: readonly Entry[], ticket: TicketDetail) => void;
  /** The ticket moved on under the composer: read it again. */
  readonly onStale: () => void;
  readonly onForbidden: () => void;
  readonly onNotFound: () => void;
  /**
   * The ticket assistant beside Reply and Note: its button joins theirs, and its box opens where theirs does, one open
   * at a time, what was written in either kept. Whether it is open is the page's, so the assistant panel's Follow up
   * can open it.
   */
  readonly assistant?: {
    readonly open: boolean;
    readonly onOpenChange: (open: boolean) => void;
    /** `compact`: the row is too narrow for every button's words, so the assistant's shows its icon alone. */
    readonly button: (
      open: boolean,
      toggle: () => void,
      compact: boolean,
    ) => ReactNode;
    readonly box: (close: () => void) => ReactNode;
  };
  /**
   * Whether the page still waits to know if the assistant is on: the row of actions keeps its place but stays hidden,
   * so Reply, Note and the assistant appear together rather than the assistant's button joining a moment later.
   */
  readonly actionsPending?: boolean;
  /**
   * Why the chat's platform takes no reply now (a WhatsApp or WeChat window past, WeChat's messages used up), from
   * `ImReplyWindow`: Reply is off and says so, as for any other reason.
   */
  readonly replyShut?: string | null;
  /**
   * In Reply's place while it is off: on WhatsApp past its window, the button sending a template, the one way to reach
   * the customer then (`TemplateDialog`).
   */
  readonly replyInstead?: ReactNode;
}

/**
 * Writes a reply, an internal note or the customer's words to the timeline (design §3.4, I-5). Those three actions are
 * always at the foot, leaving the height to the conversation: choosing one opens its box above them, choosing another
 * switches it with the words kept, and sending or closing shuts it, what was written kept. Only a send still to settle
 * keeps it open.
 */
function useComposer({
  ticket,
  pausedDefault,
  closedStatus,
  onPosted,
  onStale,
  onForbidden,
  onNotFound,
  assistant,
  actionsPending = false,
  replyShut = null,
  replyInstead,
}: ComposerProps) {
  const { t } = useTranslation();
  const { replyMailbox, channelOff, canReply, replyUnavailable } =
    useReplyAvailability(ticket, replyShut);
  const api = useApiClient();
  const toaster = useToaster();
  const languageName = useLanguageName();
  const format = useTicketFormat();
  const { session } = useAuthentication();
  const userId = session?.user.id;
  // A draft comes back on the tab it was written in, with its files (attachments design §3.2): an internal note's
  // draft never reopens as a reply. Files past the server's retention are gone and dropped here.
  // oxlint-disable-next-line react/hook-use-state -- Keep the initial value for this mount.
  const [restored] = useState(() => {
    const extras = readDraftExtras(userId, ticket.id);
    const fresh = freshFiles(extras.files ?? [], RETENTION_HOURS);
    return {
      mode: MODES.find((item) => item === extras.mode) ?? 'reply',
      files: fresh.kept,
      expired: fresh.expired,
    };
  });
  const [chosenMode, setChosenMode] = useState<Mode>(restored.mode);
  const mode: Mode = canReply ? chosenMode : 'note';
  // A reply's or note's files are listed under the text, never written into it, as every channel shows them: under a
  // message in the timeline, the portal and mail, as files or messages of their own in a chat. A draft's files come
  // back there too, taken out of its text should it still name them.
  const [text, setText] = useState(() =>
    withoutFiles(readDraft(userId, ticket.id), restored.files).trim(),
  );
  const [sending, setSending] = useState<boolean>(false);
  const [draftRunId, setDraftRunId] = useState<string>();
  // What the box held before a draft was put in it, which closing the box goes back to: a draft taken but not sent is
  // set aside, and its card offers it again on reopening, rather than showing beside its own words in the box.
  const beforeDraftRef = useRef<string | null>(null);
  // Which ticket's channels a reply goes through when others were merged into this one: where the customer last wrote,
  // unless a colleague picks another (null until they do).
  const [replyThroughId, setReplyThroughId] = useState<string | null>(null);
  const replyThrough = replyThroughId ?? ticket.replyVia?.id ?? ticket.id;
  const throughSource =
    replyThrough === ticket.id
      ? ticket.source
      : (ticket.mergedFrom?.find((one) => one.id === replyThrough)?.source ??
        ticket.source);
  // The reply was put into the customer's language: what was written before, and into which language it went.
  const [original, setOriginal] = useState<{
    readonly content: string;
    /** As its words tell; null when they do not. */
    readonly language: string | null;
    readonly translatedTo: string;
  } | null>(null);
  const replyLanguage = useReplyLanguage(ticket.id);
  // The box holds the reply in the customer's language, not in one they read before a colleague changed it.
  const translatedForCustomer = Boolean(
    original &&
    replyLanguage.customer &&
    sameLanguage(original.translatedTo, replyLanguage.customer),
  );
  // Or it was written in the customer's language to begin with, as its script plainly shows (kana for Japanese, say):
  // nothing to translate, and nothing to ask before sending.
  const writtenForCustomer = Boolean(
    !original &&
    replyLanguage.customer &&
    writtenIn(text, replyLanguage.customer),
  );
  // A reply about to go untranslated, held for the question that asks whether it should.
  const [untranslated, setUntranslated] = useState<ReplyAction | null>(null);
  const [chosenAction, setChosenAction] = useState<ReplyAction>(() =>
    readReplyAction(userId),
  );
  const [fieldError, setFieldError] = useState<string>();
  // Set by a failed send and cleared by a successful one; while set the text is checked as it changes (T3.3).
  const [checking, setChecking] = useState(false);
  const [failure, setFailure] = useState<
    'failed' | 'stateChanged' | 'sessionExpired'
  >();
  // A draft from an earlier visit opens as it was left.
  const [opened, setOpened] = useState(
    () => text.trim() !== '' || restored.files.length > 0,
  );
  const focusOnOpenRef = useRef(false);
  const restingRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<DescriptionEditorHandle>(null);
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
  // tab chosen before anything was typed or attached is kept once something is. A draft of files alone exists only
  // once an upload is done, so the tab is written again whenever the uploaded files change.
  const uploaded = pending.ids.length;
  useEffect(() => {
    writeDraftExtras(userId, ticket.id, { mode });
  }, [userId, ticket.id, mode, text, uploaded]);
  const hasDraft = text.trim() !== '' || pending.ids.length > 0;
  useEffect(() => {
    if (!hasDraft) return;
    const warn = (event: BeforeUnloadEvent): void => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [hasDraft]);

  const canPause =
    ticket.available.some(
      (transition) => transition.name === 'pause' && transition.allowed,
    ) &&
    pausedDefault !== undefined &&
    !pausedDefault.needsPausedUntil;
  const canComplete = ticket.available.some(
    (transition) => transition.name === 'complete' && transition.allowed,
  );
  const replyActions = REPLY_ACTIONS.filter(
    (item) =>
      item === 'reply' ||
      (item === 'wait' && canPause) ||
      (item === 'done' && canComplete) ||
      (item === 'close' && canComplete && closedStatus !== undefined),
  );
  // What was chosen last, when this ticket can do it now.
  const action = replyActions.includes(chosenAction) ? chosenAction : 'reply';
  const actionLabel = (item: ReplyAction): string =>
    item === 'wait' && pausedDefault
      ? t('tickets.composer.send.replyAndPause', {
          name: format.substatusName(pausedDefault),
        })
      : item === 'done'
        ? t('tickets.composer.send.replyAndComplete')
        : item === 'close'
          ? t('tickets.composer.send.replyAndClose')
          : t('tickets.composer.send.reply');

  function contentError(value: string): string | undefined {
    if (!value.trim()) return t('attachments.contentOrFiles');
    if (value.length > MAX) return t('tickets.form.tooLong', { max: MAX });
    return undefined;
  }

  /** The caret in the box, if it is open. */
  function focusBox(): boolean {
    const box = editorRef.current;
    box?.focus();
    return box !== null;
  }

  function changeText(next: string): void {
    setText(next);
    // After a failed send the text is checked again as it changes (guideline T3.3).
    if (checking) setFieldError(contentError(next));
  }

  /** `again` repeats an attempt whose result is unknown, exactly as it was sent (same operation key). */
  /**
   * Puts what is written into `language`, the customer's by default, keeping it to send beside the translation. A
   * language chosen other than the customer's becomes this reply's, so sending does not ask about it again.
   */
  async function translateReply(
    language = replyLanguage.customer,
  ): Promise<void> {
    if (!language) return;
    // Already in it, as the box holds it now (a translation into it, or words written in it): said, nothing asked.
    const current = text.trim();
    if (
      (original && sameLanguage(original.translatedTo, language)) ||
      (!original && writtenIn(current, language))
    ) {
      toaster.show({
        type: 'info',
        title: t('tickets.replyLanguage.alreadyIn', {
          language: languageName(language),
        }),
      });
      return;
    }
    if (
      !replyLanguage.customer ||
      !sameLanguage(language, replyLanguage.customer)
    )
      void replyLanguage.choose(language);
    // Into another language once translated: from what was first written, not from the translation.
    const written = original?.content ?? current;
    const translation = await replyLanguage.translate(written, language);
    if (translation === null) return;
    const translatedTo = language;
    // Translating again keeps what was first written.
    setOriginal((current) => ({
      content: current?.content ?? written,
      // The language it was written in, as its words tell; none said when they cannot.
      language: current === null ? writtenLanguage(written) : current.language,
      translatedTo,
    }));
    changeText(translation);
    requestAnimationFrame(() => focusBox());
  }

  type DirectDraft = { content: string; runId: string; onSent: () => void };
  function sendFailure(error: unknown, andThen: boolean) {
    const status = statusOf(error);
    if (status === 401) setFailure('sessionExpired');
    else if (status === 403) onForbidden();
    else if (status === 404 && reasonOf(error) === 'TICKET_NOT_FOUND')
      onNotFound();
    // File refusals first: on Reply & … they are 400s too, and they are about the files, not the ticket (B2).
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
      reasonOf(error) === 'IM_GROUP_REMOVED' ||
      reasonOf(error) === 'IM_THREAD_CLOSED'
    ) {
      // Removed or closed since the page read it: nothing was written and the text stays, for a note.
      setFieldError(
        t(
          reasonOf(error) === 'IM_GROUP_REMOVED'
            ? 'tickets.composer.groupRemoved'
            : 'tickets.composer.topicClosed',
          { channel: t(`imChannel.replyMark.channels.${ticket.source}`) },
        ),
      );
    } else if (reasonOf(error) === 'CHANNEL_OFF') {
      // Turned off since the page read it: nothing was written and the text stays, for a note.
      setFieldError(
        channelOff ??
          t('tickets.composer.channelOff', {
            channel: t(`tickets.source.${ticket.source}`),
          }),
      );
    } else if (reasonOf(error) === 'MAILBOX_DISABLED') {
      // Turned off since the page read it: nothing was written and the text stays, for a note.
      setFieldError(
        t('tickets.composer.mailboxDisabled', {
          name: replyMailbox?.name ?? '',
        }),
      );
    } else if (
      status === 409 ||
      (andThen && status !== undefined && status >= 400 && status < 500)
    ) {
      // The ticket moved on, or its pause was refused: nothing was written and the text stays (C-10).
      setFailure('stateChanged');
      onStale();
    } else if (status === 400) {
      setChecking(true);
      setFieldError(contentError(text) ?? t('tickets.form.contentRequired'));
    } else setFailure('failed');
  }
  function replyTransition(action: ReplyAction): Pick<EntryInput, 'then'> {
    if (action === 'wait' && pausedDefault)
      return { then: { transition: 'pause', substatusId: pausedDefault.id } };
    if (action === 'done') return { then: { transition: 'complete' } };
    if (action === 'close' && closedStatus)
      return { then: { transition: 'complete', substatusId: closedStatus.id } };
    return {};
  }
  function entryInput(
    replyAction: ReplyAction,
    content: string,
    direct?: DirectDraft,
  ): EntryInput {
    // Every file listed under the text.
    const sentFiles = direct ? [] : pending.ids;
    const sentMode = direct ? 'reply' : mode;
    const sentDraft = direct?.runId ?? draftRunId;
    return {
      type: sentMode,
      content,
      ...(sentFiles.length > 0 ? { fileIds: sentFiles } : {}),
      ...(sentMode === 'reply' && sentDraft
        ? { agentDraftRunId: sentDraft }
        : {}),
      ...(sentMode === 'reply' && replyThroughId ? { replyThroughId } : {}),
      ...(!direct && mode === 'reply' && original
        ? {
            original: {
              content: original.content,
              language: original.language,
            },
          }
        : {}),
      ...replyTransition(replyAction),
    };
  }
  function sent(
    replyAction: ReplyAction,
    json: EntryInput,
    result: { data: { entries: Entry[]; ticket: TicketDetail } },
    again?: EntryInput,
    direct?: DirectDraft,
  ) {
    setChecking(false);
    // What the box holds is its own, untouched by a draft sent from its card.
    const boxSent = !direct && (!again || text.trim() === json.content);
    if (!direct) {
      setDraftRunId(undefined);
      beforeDraftRef.current = null;
      setOriginal(null);
      // The next reply starts from the customer's language again.
      replyLanguage.reset();
      // The files went with it.
      pending.clear();
      writeDraftExtras(userId, ticket.id, { files: [] });
    }
    // Sent again after an unknown result: text edited meanwhile stays for its own send.
    if (boxSent) {
      setText('');
      writeDraft(userId, ticket.id, '');
    }
    onPosted(result.data.entries, result.data.ticket);
    direct?.onSent();
    // A draft that went out waits no more: read what the agents say again, so the reply button's mark goes with it
    // rather than at the next visit.
    if (json.agentDraftRunId) insights.reload();
    if (replyAction === 'done' || replyAction === 'close')
      toaster.show({
        type: 'success',
        title: t(
          replyAction === 'done'
            ? 'tickets.composer.repliedAndCompleted'
            : 'tickets.composer.repliedAndClosed',
        ),
      });
    if (replyAction === 'wait' && pausedDefault)
      toaster.show({
        type: 'success',
        title: t('tickets.composer.repliedAndPaused', {
          name: format.substatusName(pausedDefault),
        }),
      });
    // Back to the three actions, unless words written meanwhile keep the box open.
    if (boxSent || (direct && !text.trim())) setOpened(false);
    focusOnOpenRef.current = false;
    requestAnimationFrame(() => {
      if (!focusBox()) restingRef.current?.focus();
    });
  }
  async function send(
    replyAction: ReplyAction,
    again?: EntryInput,
    confirmed = false,
    direct?: DirectDraft,
  ) {
    const andThen = replyAction !== 'reply';
    if (sending || replyLanguage.translating) return;
    // Files still uploading or failed hold the send; the status beside the buttons says why (I7).
    if (!again && !direct && (pending.blocking || empty)) return;
    // To a customer who reads another language, untranslated: asked first, as it may have been forgotten.
    // A draft is written in the customer's language already.
    if (
      !again &&
      !direct &&
      !confirmed &&
      mode === 'reply' &&
      replyLanguage.differs &&
      !translatedForCustomer &&
      !writtenForCustomer
    ) {
      setUntranslated(replyAction);
      return;
    }
    const content = direct?.content.trim() ?? text.trim();
    // Files may go without words.
    const invalid =
      again || (!direct && !content && pending.ids.length > 0)
        ? undefined
        : contentError(direct?.content ?? text);
    if (invalid) {
      setChecking(true);
      setFieldError(invalid);
      focusBox();
      return;
    }
    setFieldError(undefined);
    setFailure(undefined);
    setSending(true);
    const json = again ?? entryInput(replyAction, content, direct);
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
      sent(replyAction, json, result, again, direct);
    } catch (error: unknown) {
      sendFailure(error, andThen);
    } finally {
      setSending(false);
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

  const blockedReason = sendBlockedReason(pending, t);
  // Nothing written and no file: the button stays grey and ⌘/Ctrl Enter does nothing.
  const empty = text.trim() === '' && pending.ids.length === 0;
  const mustStayOpen = outcome.unknown || failure !== undefined;
  const open = opened || mustStayOpen;
  const { insights, preparedRunId, preparedRun, waitingMark, agentsOn } =
    usePreparedReply(ticket, open);
  // Something on the page asked for a draft: the draft below the box asks for one as it shows.
  const [draftWanted, setDraftWanted] = useState(false);
  // Whether a draft is being asked for or written, as the draft below the box says.
  const [drafting, setDrafting] = useState(false);

  // The assistant's box, in place of the reply and note box while it is open.
  const asked = assistant?.open === true;
  const rowRef = useRef<HTMLDivElement>(null);
  const crowded = useCrowdedRow(rowRef, assistant !== undefined);
  const closeAssistant = (): void => assistant?.onOpenChange(false);
  // A box opened by choosing an action takes the caret; one opened by a restored draft leaves the page's focus alone.
  useEffect(() => {
    if (!open || !focusOnOpenRef.current) return;
    focusOnOpenRef.current = false;
    focusBox();
  }, [open]);

  /** Shuts the box, what was written kept, unless a send is still to settle. */
  function closeBox(): void {
    if (mustStayOpen) return;
    if (draftRunId !== undefined && beforeDraftRef.current !== null) {
      changeText(beforeDraftRef.current);
      setDraftRunId(undefined);
      beforeDraftRef.current = null;
    }
    setOpened(false);
    // To the row, not a button in it: keyboard use goes on from here without one lighting up.
    // Unless it has been opened again by then: the caret is in the box.
    requestAnimationFrame(() => {
      if (!editorRef.current) restingRef.current?.focus();
    });
  }

  // Opened from elsewhere on the page, as by a next step on the Agent card: the box it asks for, words beside any kept.
  useComposerRequests(ticket.id, (request) => {
    closeAssistant();
    // A draft is of a reply: with none possible there is nothing to draft, and no note is opened in its place.
    if (request.draft && !canReply) return;
    const next: Mode = request.mode === 'reply' && canReply ? 'reply' : 'note';
    if (request.draft && next === 'reply' && agentsOn) setDraftWanted(true);
    changeMode(next);
    if (request.text)
      changeText(text.trim() ? `${text}\n\n${request.text}` : request.text);
    if (request.action && replyActions.includes(request.action))
      setChosenAction(request.action);
    if (open) {
      requestAnimationFrame(() => focusBox());
      return;
    }
    focusOnOpenRef.current = true;
    setOpened(true);
  });

  function changeMode(next: Mode): void {
    setChosenMode(next);
    writeDraftExtras(userId, ticket.id, { mode: next });
    // A change of audience for files already added is said aloud too (design I-7).
    if (pending.items.length > 0 && (next === 'note') !== (mode === 'note'))
      pending.announce(
        next === 'note'
          ? t('attachments.visibleNow.internal')
          : t('attachments.visibleNow.customer'),
      );
  }
  const shownError = fieldError;

  const ModeIcon = MODE_ICONS[mode];
  const contactName = ticket.contact?.name;
  const heading =
    mode === 'reply' && contactName
      ? t('tickets.composer.heading.reply', { name: contactName })
      : t(`tickets.composer.modes.${mode}`);

  // What this will do, beside what it is.
  const effect =
    mode === 'note'
      ? t('tickets.composer.hint.note')
      : t('tickets.composer.hint.replyPortal');

  return {
    ticket,
    assistant,
    actionsPending,
    replyInstead,
    send,
    t,
    canReply,
    replyUnavailable,
    userId,
    restored,
    mode,
    text,
    sending,
    setDraftRunId,
    beforeDraftRef,
    setReplyThroughId,
    replyThrough,
    throughSource,
    original,
    setOriginal,
    replyLanguage,
    writtenForCustomer,
    untranslated,
    setUntranslated,
    setChosenAction,
    failure,
    setOpened,
    focusOnOpenRef,
    restingRef,
    editorRef,
    outcome,
    addId,
    pending,
    canComplete,
    replyActions,
    action,
    actionLabel,
    focusBox,
    changeText,
    translateReply,
    check,
    blockedReason,
    empty,
    mustStayOpen,
    open,
    insights,
    preparedRunId,
    preparedRun,
    waitingMark,
    draftWanted,
    setDraftWanted,
    drafting,
    setDrafting,
    agentsOn,
    asked,
    rowRef,
    crowded,
    closeAssistant,
    closeBox,
    changeMode,
    shownError,
    ModeIcon,
    heading,
    effect,
  };
}
export function Composer(props: ComposerProps) {
  const model = useComposer(props);
  const {
    assistant,
    send,
    t,
    mode,
    original,
    replyLanguage,
    untranslated,
    setUntranslated,
    canComplete,

    focusBox,
    translateReply,
    open,
    asked,
    closeAssistant,
  } = model;
  return (
    <section
      aria-label={t('tickets.composer.label')}
      className='flex shrink-0 flex-col gap-3'
      // ⌘⇧↵ replies and completes, whatever the button says; caught first, as the editor takes ⌘↵ with Shift too.
      onKeyDownCapture={(event) => {
        if (
          open &&
          mode === 'reply' &&
          canComplete &&
          event.key === 'Enter' &&
          event.shiftKey &&
          (event.metaKey || event.ctrlKey) &&
          !event.nativeEvent.isComposing
        ) {
          event.preventDefault();
          event.stopPropagation();
          void send('done');
        }
      }}
    >
      {asked && assistant ? assistant.box(closeAssistant) : null}
      {open && !asked ? <ComposerBox model={model} /> : null}
      {/* What to write: always here, so one can change it. The one open is marked. */}
      {/* Reply, Note and the assistant in one row: they are the three things to do here. */}
      <ComposerModes model={model} />
      {replyLanguage.customer ? (
        <UntranslatedReplyQuestion
          open={untranslated !== null}
          customer={replyLanguage.customer}
          translatedTo={original?.translatedTo ?? null}
          onCancel={() => {
            setUntranslated(null);
            requestAnimationFrame(() => focusBox());
          }}
          onSend={() => {
            const action = untranslated ?? 'reply';
            setUntranslated(null);
            void send(action, undefined, true);
          }}
          onTranslate={() => {
            setUntranslated(null);
            void translateReply();
          }}
        />
      ) : null}
    </section>
  );
}

function ComposerSendControls({
  model,
}: {
  model: ReturnType<typeof useComposer>;
}) {
  const {
    send,
    t,
    userId,
    mode,
    text,
    sending,
    original,
    replyLanguage,
    writtenForCustomer,
    setChosenAction,
    replyActions,
    action,
    actionLabel,
    focusBox,
    translateReply,
    blockedReason,
    empty,
  } = model;
  return (
    <>
      {text.length >= COUNT_FROM ? (
        <span className='text-xs text-muted-foreground tabular-nums'>
          {t('tickets.composer.count', {
            count: text.length,
            max: MAX,
          })}
        </span>
      ) : null}
      <span className='mr-auto' />
      {blockedReason ? (
        <span className='text-sm text-muted-foreground'>{blockedReason}</span>
      ) : null}
      {/* Asking for a draft is the colleague's own tool: an icon in the theme colour beside Translate, named by its
                      tooltip, apart from what the automatic reply prepared above the box. */}
      <DraftButton model={model} />
      {mode === 'reply' ? (
        <ReplyLanguageControls
          state={replyLanguage}
          canTranslate={!empty}
          translatedTo={
            original?.translatedTo ??
            (writtenForCustomer ? replyLanguage.customer : null)
          }
          disabled={sending}
          onTranslate={(language) => void translateReply(language)}
        />
      ) : null}
      <div className='flex items-stretch'>
        <Button
          size='sm'
          disabled={
            sending ||
            empty ||
            blockedReason !== null ||
            replyLanguage.translating
          }
          focusableWhenDisabled
          aria-label={
            mode === 'reply'
              ? actionLabel(action)
              : t(`tickets.composer.send.${mode}`)
          }
          className={
            mode === 'reply' && replyActions.length > 1
              ? 'rounded-r-none border-r-0'
              : undefined
          }
          onClick={() => void send(mode === 'reply' ? action : 'reply')}
        >
          {sending ? <Spinner data-icon='inline-start' /> : null}
          {mode === 'reply'
            ? actionLabel(action)
            : t(`tickets.composer.send.${mode}`)}
          <kbd
            aria-hidden='true'
            className='rounded-sm bg-primary-foreground/15 px-1 font-sans text-xs'
          >
            {sendModifierKey()} ↵
          </kbd>
        </Button>
        {mode === 'reply' && replyActions.length > 1 ? (
          <DropdownMenu>
            {/* A hair between the two, as one button with two ends. */}
            <span aria-hidden='true' className='my-px w-px bg-primary/70' />
            <DropdownMenuTrigger
              render={
                <Button
                  size='icon-sm'
                  disabled={sending}
                  aria-label={t('tickets.composer.send.more')}
                  title={t('tickets.composer.send.more')}
                  className='rounded-l-none border-l-0'
                />
              }
            >
              <ChevronUpIcon />
            </DropdownMenuTrigger>
            <DropdownMenuContent side='top' align='end' className='w-auto'>
              {replyActions.map((item) => (
                <DropdownMenuItem
                  key={item}
                  // Chooses what the button does; the send stays a click of its own.
                  onClick={() => {
                    setChosenAction(item);
                    writeReplyAction(userId, item);
                    requestAnimationFrame(() => focusBox());
                  }}
                >
                  <ReplyIcon
                    aria-hidden='true'
                    className={REPLY_ACTION_ICON[item]}
                  />
                  {actionLabel(item)}
                  {item === action ? (
                    <CheckIcon
                      aria-hidden='true'
                      className='ml-auto size-4 pl-1'
                    />
                  ) : item === 'done' ? (
                    <span className='ml-auto pl-3 text-xs text-muted-foreground'>
                      {sendModifierKey()} ⇧ ↵
                    </span>
                  ) : null}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>
    </>
  );
}

function ComposerEditor({ model }: { model: ReturnType<typeof useComposer> }) {
  const {
    send,
    t,
    mode,
    text,
    sending,
    original,
    setOriginal,
    replyLanguage,
    editorRef,
    addId,
    pending,
    action,
    focusBox,
    changeText,
    closeBox,
    shownError,
  } = model;
  return (
    <Field data-invalid={shownError ? true : undefined}>
      <DescriptionEditor
        ref={editorRef}
        id={`${addId}-text`}
        label={t(`tickets.composer.modes.${mode}`)}
        placeholder={t(`tickets.composer.placeholder.${mode}`)}
        value={text}
        onChange={changeText}
        pending={pending}
        filesBelow
        invalid={Boolean(shownError)}
        // Not written in while it is translated: the translation replaces it, and what was typed meanwhile would
        // be lost.
        disabled={sending || replyLanguage.translating}
        onSubmit={() => void send(mode === 'reply' ? action : 'reply')}
        onEscape={closeBox}
        // Only the box around a note is tinted; where it is written stays as plain as a reply's.
        className={mode === 'note' ? 'bg-card dark:bg-card' : undefined}
        compact
        // What was written, beside its translation: under it, or a column of its own in full screen.
        aside={
          mode === 'reply' && original ? (
            <OriginalInBox
              original={original.content}
              language={original.language}
              translatedTo={original.translatedTo}
              onRestore={() => {
                changeText(original.content);
                setOriginal(null);
                requestAnimationFrame(() => focusBox());
              }}
            />
          ) : undefined
        }
        // The send button sits in the box, at the foot of what it sends.
        footer={<ComposerSendControls model={model} />}
      />
      {shownError ? <FieldError>{shownError}</FieldError> : null}
    </Field>
  );
}

function ComposerBox({ model }: { model: ReturnType<typeof useComposer> }) {
  const {
    ticket,
    send,
    t,
    restored,
    mode,
    text,
    setDraftRunId,
    beforeDraftRef,
    setReplyThroughId,
    replyThrough,
    throughSource,
    pending,
    changeText,
    mustStayOpen,
    insights,
    preparedRunId,
    preparedRun,
    draftWanted,
    setDraftWanted,
    setDrafting,
    closeBox,
    ModeIcon,
    heading,
    effect,
  } = model;
  return (
    // A note is tinted, so what the customer will not see never reads as a reply while it is written.
    <div
      // Raised clearly off the timeline it stands over, by its shadow and a firmer edge than a card's.
      className={`flex flex-col gap-3 rounded-lg border p-4 shadow-lg shadow-foreground/10 ${
        mode === 'note'
          ? 'border-(--note-border) bg-(--note)'
          : 'border-foreground/15 bg-card'
      }`}
    >
      <div className='flex items-center justify-between gap-2'>
        {/* What is being written, and to whom. */}
        <p className='flex max-w-full min-w-0 items-center gap-1.5 text-sm font-medium'>
          <ModeIcon
            aria-hidden='true'
            className={`size-4 shrink-0 ${MODE_COLORS[mode]}`}
          />
          <span className='shrink-0'>{heading}</span>
          <Hint
            text={effect}
            render={
              <span className='min-w-0 truncate text-xs font-normal text-muted-foreground' />
            }
          >
            {effect}
          </Hint>
        </p>
        {/* Nothing is lost by closing: what was written waits for the next action chosen. */}
        {mustStayOpen ? null : (
          <Button
            variant='ghost'
            size='icon-sm'
            aria-label={t('tickets.composer.close')}
            title={t('tickets.composer.close')}
            onClick={closeBox}
          >
            <XIcon />
          </Button>
        )}
      </div>
      {/* The customer last wrote on a ticket merged into this one: the reply goes back there, through its channel,
              and only there, which is said before it is sent. */}
      {mode === 'reply' && ticket.mergedFrom?.length ? (
        <ReplyDestination
          ticket={ticket}
          value={replyThrough}
          onChange={setReplyThroughId}
        />
      ) : null}
      {/* A reply by mail says whom it goes to and is copied to, under what it is; not when it goes back to a chat. */}
      {mode === 'reply' &&
      ticket.hasMailThread &&
      // On a ticket others were merged into, only a reply that goes by mail has recipients: not one to a chat's
      // group, nor one through the portal, which the server sends no mail for either (`writeTicketEntry`).
      !(
        ticket.mergedFrom?.length &&
        (IM_SOURCES.has(throughSource) || throughSource === 'portal')
      ) ? (
        <div className='-mt-2'>
          <ReplyRecipients />
        </div>
      ) : null}
      <ComposerFeedback model={model} />
      {mode === 'reply' ? (
        <AgentDraft
          ticketId={ticket.id}
          insightsData={insights.data}
          preparedRun={preparedRunId ? preparedRun.data : undefined}
          askNow={draftWanted}
          onAsked={() => setDraftWanted(false)}
          onWorkingChange={setDrafting}
          onUse={(words, runId) => {
            beforeDraftRef.current = text;
            setDraftRunId(runId);
            // Beside what is already written, never over it.
            changeText(text.trim() ? `${text}\n\n${words}` : words);
          }}
          onSend={(words, runId, onSent) =>
            send('reply', undefined, false, {
              content: words,
              runId,
              onSent,
            })
          }
        />
      ) : null}
      <ComposerEditor model={model} />
      {restored.expired > 0 ? (
        <p className='text-sm text-muted-foreground'>
          {t('attachments.expiredDropped', { count: restored.expired })}
        </p>
      ) : null}
      {/* The files the reply or note sends, each removable; switching between the two keeps them. */}
      <AttachFilesField pending={pending} hideButton />
      {/* Said before sending, rather than told the customer afterwards: what a chat does not take stays here, and the
              customer sees the words and a count of what did not come. */}
      {mode === 'reply' && pending.items.length > 0 ? (
        <ChatFileHints source={ticket.source} items={pending.items} />
      ) : null}
    </div>
  );
}

function ComposerModes({ model }: { model: ReturnType<typeof useComposer> }) {
  const {
    assistant,
    actionsPending,
    replyInstead,
    t,
    canReply,
    replyUnavailable,
    mode,
    setOpened,
    focusOnOpenRef,
    restingRef,
    focusBox,
    mustStayOpen,
    open,
    waitingMark,
    asked,
    rowRef,
    crowded,
    closeAssistant,
    closeBox,
    changeMode,
  } = model;
  return (
    <div
      ref={rowRef}
      // About to open the box: the editor starts loading now rather than on the click.
      onPointerEnter={preloadDescriptionEditor}
      onFocus={preloadDescriptionEditor}
      className={cn(
        'flex items-center justify-center gap-2',
        actionsPending && 'invisible',
      )}
    >
      <div
        ref={restingRef}
        role='tablist'
        tabIndex={-1}
        aria-label={t('tickets.composer.label')}
        className='flex min-w-0 items-center gap-2 outline-none'
      >
        {MODES.map((item) => {
          if (item === 'reply' && replyInstead && !canReply)
            return <Fragment key={item}>{replyInstead}</Fragment>;
          const Icon = MODE_ICONS[item];
          const selected = open && !asked && item === mode;
          const unavailable = item === 'reply' && !canReply;
          const marked =
            item === 'reply' &&
            waitingMark !== undefined &&
            !open &&
            !unavailable;
          const button = (
            <Button
              key={item}
              role='tab'
              aria-selected={selected}
              variant='outline'
              disabled={unavailable}
              aria-label={
                marked
                  ? `${t(`tickets.composer.modes.${item}`)}, ${waitingMark}`
                  : t(`tickets.composer.modes.${item}`)
              }
              title={marked ? waitingMark : undefined}
              // In one row however narrow: the words give way before the icons do.
              className='relative min-w-0 shrink shadow-md shadow-foreground/5 aria-selected:bg-tint'
              onClick={() => {
                // Pressed again while its box is open, it closes the box, as the box's own close does: what was
                // written waits. Not while a send is still to settle.
                if (selected) {
                  if (!mustStayOpen) closeBox();
                  return;
                }
                closeAssistant();
                changeMode(item);
                if (open && !asked) {
                  requestAnimationFrame(() => focusBox());
                  return;
                }
                focusOnOpenRef.current = true;
                setOpened(true);
              }}
            >
              <Icon data-icon='inline-start' className={MODE_COLORS[item]} />
              <span data-row-label='' className='truncate'>
                {t(`tickets.composer.modes.${item}`)}
              </span>
              {marked ? (
                <span
                  data-draft-waiting=''
                  aria-hidden='true'
                  className='absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-primary ring-2 ring-background'
                />
              ) : null}
            </Button>
          );
          // Says why: a disabled button takes no pointer, so what it stands in holds the tooltip.
          return unavailable ? (
            <Tooltip key={item}>
              <TooltipTrigger render={<span tabIndex={0} />}>
                {button}
              </TooltipTrigger>
              <TooltipContent className='max-w-64'>
                {replyUnavailable}
              </TooltipContent>
            </Tooltip>
          ) : (
            button
          );
        })}
      </div>
      {assistant?.button(
        asked,
        () => {
          if (asked) {
            closeAssistant();
            return;
          }
          // Set aside, what was written kept, unless a send is still to settle.
          if (!mustStayOpen) setOpened(false);
          assistant.onOpenChange(true);
        },
        crowded,
      )}
    </div>
  );
}

/** Feishu's rich text holds an image of up to 10 MB in a type it shows; anything else follows it as a message of its own. */
const FEISHU_IMAGE_MAX = 10 * 1024 * 1024;
/**
 * What each chat takes from a reply, as the server sends it (`server/support/im-outbox.ts`): the largest file.
 * Teams uses Graph for documents and inline activities for small images. Other chats use their own file limits.
 */
const CHAT_FILES: Readonly<
  Record<
    string,
    {
      readonly max: number;
      readonly label: string;
    }
  >
> = {
  feishu: { max: 30 * 1024 * 1024, label: '30 MB' },
  discord: { max: 10 * 1024 * 1024, label: '10 MB' },
  wechat: { max: 20 * 1024 * 1024, label: '20 MB' },
  whatsapp: { max: 100 * 1024 * 1024, label: '100 MB' },
  teams: { max: 250 * 1024 * 1024, label: '250 MB' },
};

/** What a reply's files meet in its chat, said before sending: those it will not take, and WeChat's few messages. */
function ChatFileHints({
  source,
  items,
}: {
  readonly source: string;
  readonly items: readonly PendingFile[];
}): ReactElement | null {
  const { t } = useTranslation();
  const rule = CHAT_FILES[source];
  if (!rule) return null;
  const channel = t(`imChannel.replyMark.channels.${source}`);
  // A file that failed to upload is said beside it, and does not go anyway.
  const sent = items.filter((item) => item.status !== 'failed');
  if (!sent.length) return null;
  const left = sent.some((item) => {
    return item.size > rule.max;
  });
  // Feishu's rich text takes an image up to 10 MB; a larger one follows it as a file of its own.
  const largeImage =
    source === 'feishu' &&
    sent.some(
      (item) =>
        FEISHU_IMAGE_TYPES.has(
          item.record?.mimeType ?? item.file?.type ?? '',
        ) &&
        item.size > FEISHU_IMAGE_MAX &&
        item.size <= rule.max,
    );
  const hints = [
    left
      ? t('tickets.composer.chatFileTooLarge', { channel, size: rule.label })
      : null,
    largeImage
      ? t('tickets.composer.feishuLargeImage', { size: '10 MB' })
      : null,
    source === 'teams'
      ? t('tickets.composer.teamsFiles', { size: '60 KB' })
      : null,
    source === 'wechat' ? t('tickets.composer.wechatFileMessages') : null,
  ].filter((hint): hint is string => hint !== null);
  if (!hints.length) return null;
  return (
    <>
      {hints.map((hint) => (
        <p key={hint} className='text-sm text-(--status-warning)'>
          {hint}
        </p>
      ))}
    </>
  );
}
const FEISHU_IMAGE_TYPES: ReadonlySet<string> = new Set([
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'image/bmp',
  'image/tiff',
  'image/heic',
]);

/**
 * Which ticket's channels a reply goes through on a ticket others were merged into: where the customer last wrote,
 * first and chosen by default; then this ticket's own; then each other merged ticket's.
 */
function ReplyDestination({
  ticket,
  value,
  onChange,
}: {
  readonly ticket: TicketDetail;
  readonly value: string;
  readonly onChange: (ticketId: string) => void;
}): ReactElement {
  const { t } = useTranslation();
  // A chat's group by its channel's name; anything else is answered by mail (a web form's too), the portal by itself.
  const channelOf = (source: string) =>
    IM_SOURCES.has(source)
      ? t(`tickets.source.${source}`)
      : source === 'portal'
        ? t('tickets.source.portal')
        : t('tickets.source.email');
  const lastWritten = ticket.replyVia?.id ?? ticket.id;
  const all = [
    { id: ticket.id, number: ticket.number, source: ticket.source },
    ...(ticket.mergedFrom ?? []),
  ];
  const ordered = [
    ...all.filter((one) => one.id === lastWritten),
    ...all.filter((one) => one.id === ticket.id && one.id !== lastWritten),
    ...all.filter((one) => one.id !== ticket.id && one.id !== lastWritten),
  ];
  const items = Object.fromEntries(
    ordered.map((one) => [
      one.id,
      t('tickets.composer.replyThrough', {
        number: one.number,
        channel: channelOf(one.source),
      }),
    ]),
  );
  return (
    <div className='-mt-2 flex flex-wrap items-center gap-x-1 text-xs text-muted-foreground'>
      <span>{t('tickets.composer.replyTo')}</span>
      <Select
        value={value}
        items={items}
        onValueChange={(next) => {
          if (typeof next === 'string') onChange(next);
        }}
      >
        <SelectTrigger
          size='sm'
          aria-label={t('tickets.composer.replyTo')}
          className='h-6 w-auto gap-1 border-transparent bg-transparent px-1.5 text-xs text-foreground shadow-none hover:bg-muted dark:bg-transparent'
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent className='w-max' alignItemWithTrigger={false}>
          <SelectGroup>
            {ordered.map((one) => (
              <SelectItem key={one.id} value={one.id}>
                {items[one.id]}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
      {/* Said only of a merged ticket the customer last wrote on: otherwise the choice explains itself. */}
      {value === lastWritten && lastWritten !== ticket.id ? (
        <span>{t('tickets.composer.replyViaWhy')}</span>
      ) : null}
    </div>
  );
}

/**
 * Whether the row of Reply, Note and the assistant is too narrow for every button's words. Shrinking all three alike
 * cut even a two-character Reply short (Japanese at a 1280-wide window), so the assistant's button, the longest and
 * the one beside the composer's own two, gives up its words first; it takes them back once the row has the width
 * they needed. Measured from the labels (`data-row-label`), and again whenever the row or a button changes size.
 */
function useCrowdedRow(
  rowRef: RefObject<HTMLDivElement | null>,
  enabled: boolean,
): boolean {
  const [crowded, setCrowded] = useState(false);
  // The row's width at which every label was whole, kept while the assistant's words are away.
  const needRef = useRef(0);
  useLayoutEffect(() => {
    const row = rowRef.current;
    if (!enabled || !row) return;
    const check = (): void => {
      if (crowded) {
        if (row.clientWidth >= needRef.current) setCrowded(false);
        return;
      }
      let short = 0;
      for (const label of row.querySelectorAll<HTMLElement>('[data-row-label]'))
        short += Math.max(0, label.scrollWidth - label.clientWidth);
      if (short > 1) {
        needRef.current = row.clientWidth + short;
        setCrowded(true);
      }
    };
    check();
    // Measured once where nothing reports a size change (tests' DOM).
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(check);
    observer.observe(row);
    for (const button of row.querySelectorAll('button'))
      observer.observe(button);
    return () => observer.disconnect();
  }, [rowRef, enabled, crowded]);
  return enabled && crowded;
}

function useChatAvailability(ticket: ComposerProps['ticket']) {
  const { t } = useTranslation();
  // A ticket from a group or chat that was since removed has no thread to answer in: removing a group forgets them.
  const imSource = IM_SOURCES.has(ticket.source);
  const imThread = useListData<{
    data: { group: unknown; closed?: boolean };
  }>(`tickets/${encodeURIComponent(ticket.id)}/imThread`, {
    active: imSource,
  });
  const groupRemoved =
    imSource &&
    imThread.data !== undefined &&
    imThread.data.data.group === null;
  // Its thread closed in the chat (a Feishu topic): a reply would be refused there until it is opened again.
  const threadClosed =
    imSource && !groupRemoved && imThread.data?.data.closed === true;
  // Why the chat cannot take a reply, said where Reply is unavailable and where a send is refused.
  const chatGone = groupRemoved
    ? t('tickets.composer.groupRemoved', {
        channel: t(`imChannel.replyMark.channels.${ticket.source}`),
      })
    : threadClosed
      ? t('tickets.composer.topicClosed', {
          channel: t(`imChannel.replyMark.channels.${ticket.source}`),
        })
      : null;
  return { imSource, chatGone };
}
function useReplyAvailability(
  ticket: ComposerProps['ticket'],
  replyShut: ComposerProps['replyShut'],
) {
  const { t } = useTranslation();
  // A ticket whose mail goes from a mailbox turned off takes no reply: it could not reach the customer.
  const replyMailbox = useMailRecipients()?.data.mailbox;
  const mailboxOff =
    ticket.hasMailThread && replyMailbox ? !replyMailbox.enabled : false;
  const { imSource, chatGone } = useChatAvailability(ticket);
  // The ticket's channel turned off, with no mail thread to answer instead: a reply could not reach the customer.
  const channelOff = ticket.replyChannelOff
    ? ticket.replyChannelOff === 'api'
      ? t('tickets.composer.apiRevoked')
      : t('tickets.composer.channelOff', {
          channel: t(`tickets.source.${ticket.replyChannelOff}`),
        })
    : null;
  // Public replies reach the customer through the portal, email or their system's API. A merged source keeps internal notes only.
  const canReply =
    !mailboxOff &&
    !channelOff &&
    (ticket.portalVisible ||
      ticket.hasMailThread ||
      ticket.source === 'api' ||
      (imSource && !chatGone && !replyShut)) &&
    !ticket.mergedIntoId;
  // Why Reply is unavailable, said on its tab.
  const replyUnavailable = canReply
    ? null
    : mailboxOff
      ? t('tickets.composer.mailboxDisabled', {
          name: replyMailbox?.name ?? '',
        })
      : (channelOff ??
        chatGone ??
        replyShut ??
        t('tickets.composer.replyUnavailable'));
  return { replyMailbox, channelOff, canReply, replyUnavailable };
}
function usePreparedReply(ticket: ComposerProps['ticket'], open: boolean) {
  const { t } = useTranslation();
  // The automatic reply's draft waiting in the reply box, or its handover to a person, which shows there too
  // (`agent-draft.tsx` reads the same, so this asks nothing more): while the box is closed, Reply carries a mark, so
  // either is seen without opening the box to look.
  const insights = useTicketInsights(ticket.id);
  // What that card shows, read while the box is closed, so it opens with the card in place rather than growing.
  const preparedRunId = preparedRunOf(insights.data);
  const preparedRun = useListData<PreparedDraft>(
    `tickets/${encodeURIComponent(ticket.id)}/agentDrafts/${encodeURIComponent(preparedRunId ?? '')}`,
    { active: Boolean(preparedRunId) && !open },
  );
  const draftWaiting = Boolean(
    insights.data?.data.enabled && insights.data.data.customerReply?.waiting,
  );
  const handedOver = Boolean(
    insights.data?.data.enabled && insights.data.data.customerReply?.handoff,
  );
  const waitingMark = draftWaiting
    ? t('tickets.composer.draftWaiting')
    : handedOver
      ? t('tickets.composer.handoffWaiting')
      : undefined;
  // Asking for a draft is offered while the agents and drafting are on; an older server says nothing of drafting.
  const agentsOn = Boolean(
    insights.data?.data.enabled && insights.data.data.draft !== false,
  );
  return { insights, preparedRunId, preparedRun, waitingMark, agentsOn };
}

function DraftButton({ model }: { model: ReturnType<typeof useComposer> }) {
  const { t, mode, sending, setDraftWanted, drafting, agentsOn } = model;
  if (mode !== 'reply' || !agentsOn) return null;
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            type='button'
            variant='ghost'
            size='icon-sm'
            aria-label={
              drafting ? t('ticketAgent.drafting') : t('ticketAgent.draft')
            }
            disabled={drafting || sending}
            className='text-primary hover:text-primary'
            onClick={() => setDraftWanted(true)}
          />
        }
      >
        {drafting ? <Spinner /> : <SparklesIcon />}
      </TooltipTrigger>
      <TooltipContent>
        {drafting ? t('ticketAgent.drafting') : t('ticketAgent.draft')}
      </TooltipContent>
    </Tooltip>
  );
}

function ComposerFeedback({
  model,
}: {
  model: ReturnType<typeof useComposer>;
}) {
  const { send, t, failure, outcome, focusBox, check } = model;
  return (
    <>
      <UnknownOutcome
        outcome={outcome}
        onResend={(input) =>
          void send(
            input.then?.transition === 'complete'
              ? input.then.substatusId
                ? 'close'
                : 'done'
              : input.then
                ? 'wait'
                : 'reply',
            input,
          )
        }
        check={check}
        onReleased={() => focusBox()}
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
    </>
  );
}
