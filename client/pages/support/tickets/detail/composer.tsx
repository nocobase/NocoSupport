import { useApiClient, useToaster } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useListData } from '#hooks/use-list-data';
import { useTranslation } from '@nocobase/i18n/client';
import {
  CheckIcon,
  ChevronUpIcon,
  NotebookPenIcon,
  type LucideIcon,
  ReplyIcon,
  XIcon,
} from 'lucide-react';
import {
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '#components/ui/dropdown-menu';
import { Field, FieldError } from '#components/ui/field';
import { Spinner } from '#components/ui/spinner';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '#components/ui/tooltip';

import { AgentDraft } from './agent-draft.js';
import {
  OriginalInBox,
  ReplyLanguageControls,
  UntranslatedReplyQuestion,
} from './reply-language.js';
import {
  sameLanguage,
  useReplyLanguage,
  writtenIn,
} from './reply-language-data.js';
import { useComposerRequests } from './composer-requests.js';
import { AttachFilesField } from '../../attachments/attach-files-field.js';
import type { PendingFile } from '../../attachments/use-pending-files.js';
import { sendBlockedReason } from '../../attachments/drop.js';
import {
  DescriptionEditor,
  type DescriptionEditorHandle,
} from '../../attachments/description-editor.js';
import { fileMarkdown, inlineFileIds } from '../../attachments/inline-files.js';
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
  /** A reply translated before sending: what was written, in the team's language, kept for the team. */
  readonly original?: { readonly content: string; readonly language: string };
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
   * at a time, what was written in either kept.
   */
  readonly assistant?: {
    readonly button: (open: boolean, toggle: () => void) => ReactNode;
    readonly panel: (close: () => void) => ReactNode;
  };
}

/**
 * Writes a reply, an internal note or the customer's words to the timeline (design §3.4, I-5). Those three actions are
 * always at the foot, leaving the height to the conversation: choosing one opens its box above them, choosing another
 * switches it with the words kept, and sending or closing shuts it, what was written kept. Only a send still to settle
 * keeps it open.
 */
export function Composer({
  ticket,
  pausedDefault,
  closedStatus,
  onPosted,
  onStale,
  onForbidden,
  onNotFound,
  assistant,
}: ComposerProps): ReactElement {
  const { t } = useTranslation();
  // A ticket whose mail goes from a mailbox turned off takes no reply: it could not reach the customer.
  const replyMailbox = useMailRecipients()?.data.mailbox;
  const mailboxOff =
    ticket.hasMailThread && replyMailbox ? !replyMailbox.enabled : false;
  // A ticket from a group or chat that was since removed has no thread to answer in: removing a group forgets them.
  const imSource = IM_SOURCES.has(ticket.source);
  // A chat shows a message's files under its words (Slack, Discord), or as messages of their own after it (Teams,
  // WhatsApp, WeChat): on its tickets the box lists them under the text the same way, rather than writing them into it,
  // and sends them all. Feishu alone carries images inside the words, so there they are written into the text.
  const filesBelow = imSource && ticket.source !== 'feishu';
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
      (imSource && !chatGone)) &&
    !ticket.mergedIntoId;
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
  const [chosenMode, setChosenMode] = useState<Mode>(restored.mode);
  const mode: Mode = canReply ? chosenMode : 'note';
  // Files are written into the text: a draft's kept beside it, from before that, go at its end.
  const [text, setText] = useState(() => {
    const draft = readDraft(userId, ticket.id);
    const inline = inlineFileIds(draft);
    return [
      draft,
      ...(filesBelow ? [] : restored.files)
        .filter((file) => !inline.has(file.id))
        .map(fileMarkdown),
    ]
      .filter(Boolean)
      .join('\n\n');
  });
  const [sending, setSending] = useState<boolean>(false);
  const [draftRunId, setDraftRunId] = useState<string>();
  // The reply was put into the customer's language: what was written before, and into which language it went.
  const [original, setOriginal] = useState<{
    readonly content: string;
    readonly language: string;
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
  /** Puts what is written into the customer's language, keeping it to send beside the translation. */
  async function translateReply(): Promise<void> {
    // Into another language once the customer's changed: from what was first written, not from the translation.
    const written = original?.content ?? text.trim();
    const translation = await replyLanguage.translate(written);
    if (translation === null || !replyLanguage.customer) return;
    const translatedTo = replyLanguage.customer;
    // Translating again keeps what was first written.
    setOriginal((current) => ({
      content: current?.content ?? written,
      language: current?.language ?? replyLanguage.team,
      translatedTo,
    }));
    changeText(translation);
    requestAnimationFrame(() => focusBox());
  }

  async function send(
    replyAction: ReplyAction,
    again?: EntryInput,
    confirmed = false,
  ): Promise<void> {
    const andThen = replyAction !== 'reply';
    if (sending || replyLanguage.translating) return;
    // Files still uploading or failed hold the send; the status beside the buttons says why (I7).
    if (!again && (pending.blocking || empty || feishuMixed)) return;
    // To a customer who reads another language, untranslated: asked first, as it may have been forgotten.
    if (
      !again &&
      !confirmed &&
      mode === 'reply' &&
      replyLanguage.differs &&
      !translatedForCustomer &&
      !writtenForCustomer
    ) {
      setUntranslated(replyAction);
      return;
    }
    const content = text.trim();
    // Files listed below may go without words.
    const invalid =
      again || (filesBelow && !content && pending.ids.length > 0)
        ? undefined
        : contentError(text);
    if (invalid) {
      setChecking(true);
      setFieldError(invalid);
      focusBox();
      return;
    }
    setFieldError(undefined);
    setFailure(undefined);
    setSending(true);
    const inline = inlineFileIds(text);
    // The files the text holds, or every one listed under it.
    const sentFiles = filesBelow
      ? pending.ids
      : pending.ids.filter((id) => inline.has(id));
    const json: EntryInput = again ?? {
      type: mode,
      content,
      // The files the text holds: one taken out of it does not go with the entry.
      ...(sentFiles.length > 0 ? { fileIds: sentFiles } : {}),
      ...(mode === 'reply' && draftRunId
        ? { agentDraftRunId: draftRunId }
        : {}),
      ...(mode === 'reply' && original
        ? {
            original: {
              content: original.content,
              language: original.language,
            },
          }
        : {}),
      ...(replyAction === 'wait' && pausedDefault
        ? { then: { transition: 'pause', substatusId: pausedDefault.id } }
        : replyAction === 'done'
          ? { then: { transition: 'complete' } }
          : replyAction === 'close' && closedStatus
            ? {
                then: {
                  transition: 'complete',
                  substatusId: closedStatus.id,
                },
              }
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
      setDraftRunId(undefined);
      setOriginal(null);
      // The next reply starts from the customer's language again.
      replyLanguage.reset();
      // Sent again after an unknown result: text edited meanwhile stays for its own send.
      if (!again || text.trim() === json.content) {
        setText('');
        writeDraft(userId, ticket.id, '');
      }
      // The files went with it.
      pending.clear();
      writeDraftExtras(userId, ticket.id, { files: [] });
      onPosted(result.data.entries, result.data.ticket);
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
      if (!again || text.trim() === json.content) setOpened(false);
      focusOnOpenRef.current = false;
      requestAnimationFrame(() => {
        if (!focusBox()) restingRef.current?.focus();
      });
    } catch (error: unknown) {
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

  // On Feishu a reply's words and images go as one rich text, and any other file only as a message of its own: a reply
  // holding such a file beside words or images is not sent, so the customer never sees one answer in pieces.
  const written = inlineFileIds(text);
  const sentItems = pending.items.filter(
    (item) => item.record !== undefined && written.has(item.record.id),
  );
  const feishuMixed =
    mode === 'reply' &&
    ticket.source === 'feishu' &&
    sentItems.some((item) => !postsWithWords(item)) &&
    (sentItems.some(postsWithWords) || hasWords(text));
  const blockedReason = sendBlockedReason(pending, t);
  // Nothing written (a file is written into the text): the button stays grey and ⌘/Ctrl Enter does nothing.
  const empty = text.trim() === '' && !(filesBelow && pending.ids.length > 0);
  const mustStayOpen = outcome.unknown || failure !== undefined;
  const open = opened || mustStayOpen;
  // The assistant's box, in place of the reply and note box while it is open.
  const [asking, setAsking] = useState(false);
  const asked = asking && assistant !== undefined;
  // A box opened by choosing an action takes the caret; one opened by a restored draft leaves the page's focus alone.
  useEffect(() => {
    if (!open || !focusOnOpenRef.current) return;
    focusOnOpenRef.current = false;
    focusBox();
  }, [open]);

  /** Shuts the box, what was written kept, unless a send is still to settle. */
  function closeBox(): void {
    if (mustStayOpen) return;
    setOpened(false);
    // To the row, not a button in it: keyboard use goes on from here without one lighting up.
    // Unless it has been opened again by then: the caret is in the box.
    requestAnimationFrame(() => {
      if (!editorRef.current) restingRef.current?.focus();
    });
  }

  // Opened from elsewhere on the page, as by a next step on the Agent card: the box it asks for, words beside any kept.
  useComposerRequests(ticket.id, (request) => {
    setAsking(false);
    const next: Mode = request.mode === 'reply' && canReply ? 'reply' : 'note';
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
      {asked ? assistant.panel(() => setAsking(false)) : null}
      {open && !asked ? (
        <div className='flex flex-col gap-3 rounded-lg border bg-card p-4 shadow-md shadow-foreground/5'>
          <div className='flex items-center justify-between gap-2'>
            {/* What is being written, and to whom. */}
            <p className='flex max-w-full min-w-0 items-center gap-1.5 text-sm font-medium'>
              <ModeIcon
                aria-hidden='true'
                className={`size-4 shrink-0 ${MODE_COLORS[mode]}`}
              />
              <span className='shrink-0'>{heading}</span>
              <span
                className='min-w-0 truncate text-xs font-normal text-muted-foreground'
                title={effect}
              >
                {effect}
              </span>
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
          {/* A reply by mail says whom it goes to and is copied to, under what it is. */}
          {mode === 'reply' && ticket.hasMailThread ? (
            <div className='-mt-2'>
              <ReplyRecipients />
            </div>
          ) : null}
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
          {mode === 'reply' ? (
            <AgentDraft
              ticketId={ticket.id}
              onUse={(words, runId) => {
                setDraftRunId(runId);
                // Beside what is already written, never over it.
                changeText(text.trim() ? `${text}\n\n${words}` : words);
              }}
            />
          ) : null}
          <Field data-invalid={shownError ? true : undefined}>
            <DescriptionEditor
              ref={editorRef}
              id={`${addId}-text`}
              label={t(`tickets.composer.modes.${mode}`)}
              placeholder={t(`tickets.composer.placeholder.${mode}`)}
              value={text}
              onChange={changeText}
              pending={pending}
              filesBelow={filesBelow}
              invalid={Boolean(shownError)}
              // Not written in while it is translated: the translation replaces it, and what was typed meanwhile would
              // be lost.
              disabled={sending || replyLanguage.translating}
              onSubmit={() => void send(mode === 'reply' ? action : 'reply')}
              onEscape={closeBox}
              compact
              // What was written, beside its translation: under it, or a column of its own in full screen.
              aside={
                mode === 'reply' && original ? (
                  <OriginalInBox
                    state={replyLanguage}
                    original={original.content}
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
              footer={
                <>
                  {text.length >= COUNT_FROM ? (
                    <span className='mr-auto text-xs text-muted-foreground tabular-nums'>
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
                  {mode === 'reply' ? (
                    <ReplyLanguageControls
                      state={replyLanguage}
                      canTranslate={!empty}
                      translatedTo={
                        original?.translatedTo ??
                        (writtenForCustomer ? replyLanguage.customer : null)
                      }
                      disabled={sending}
                      onTranslate={() => void translateReply()}
                    />
                  ) : null}
                  <div className='flex items-stretch'>
                    <Button
                      size='sm'
                      disabled={
                        sending ||
                        empty ||
                        blockedReason !== null ||
                        feishuMixed ||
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
                      onClick={() =>
                        void send(mode === 'reply' ? action : 'reply')
                      }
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
                        <span
                          aria-hidden='true'
                          className='my-px w-px bg-primary/70'
                        />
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
                        <DropdownMenuContent
                          side='top'
                          align='end'
                          className='w-auto'
                        >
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
              }
            />
            {shownError ? <FieldError>{shownError}</FieldError> : null}
          </Field>
          {restored.expired > 0 ? (
            <p className='text-sm text-muted-foreground'>
              {t('attachments.expiredDropped', { count: restored.expired })}
            </p>
          ) : null}
          {/* Uploads, and with `filesBelow` the files the reply sends, each removable. */}
          <AttachFilesField
            pending={pending}
            hideButton
            hideDone={!filesBelow}
          />
          {/* Why such a reply is held: send the file on its own, then the words and images. */}
          {feishuMixed ? (
            <p className='text-sm text-destructive'>
              {t('tickets.composer.feishuFilesAlone')}
            </p>
          ) : null}
          {/* Said before sending, rather than told the customer afterwards: what a chat does not take stays here, and the
              customer sees the words and a count of what did not come. */}
          {mode === 'reply' && pending.items.length > 0 ? (
            <ChatFileHints source={ticket.source} items={pending.items} />
          ) : null}
        </div>
      ) : null}
      {/* What to write: always here, so one can change it. The one open is marked. */}
      {/* Reply, Note and the assistant in one row: they are the three things to do here. */}
      <div className='flex items-center justify-center gap-2'>
        <div
          ref={restingRef}
          role='tablist'
          tabIndex={-1}
          aria-label={t('tickets.composer.label')}
          className='flex min-w-0 items-center gap-2 outline-none'
        >
          {MODES.map((item) => {
            const Icon = MODE_ICONS[item];
            const selected = open && !asked && item === mode;
            const unavailable = item === 'reply' && !canReply;
            const button = (
              <Button
                key={item}
                role='tab'
                aria-selected={selected}
                variant='outline'
                disabled={unavailable}
                aria-label={t(`tickets.composer.modes.${item}`)}
                // In one row however narrow: the words give way before the icons do.
                className='min-w-0 shrink shadow-md shadow-foreground/5 aria-selected:bg-tint'
                onClick={() => {
                  setAsking(false);
                  changeMode(item);
                  if (open) {
                    requestAnimationFrame(() => focusBox());
                    return;
                  }
                  focusOnOpenRef.current = true;
                  setOpened(true);
                }}
              >
                <Icon data-icon='inline-start' className={MODE_COLORS[item]} />
                <span className='truncate'>
                  {t(`tickets.composer.modes.${item}`)}
                </span>
              </Button>
            );
            // Says why: a disabled button takes no pointer, so what it stands in holds the tooltip.
            return unavailable ? (
              <Tooltip key={item}>
                <TooltipTrigger render={<span tabIndex={0} />}>
                  {button}
                </TooltipTrigger>
                <TooltipContent className='max-w-64'>
                  {mailboxOff
                    ? t('tickets.composer.mailboxDisabled', {
                        name: replyMailbox?.name ?? '',
                      })
                    : (channelOff ??
                      chatGone ??
                      t('tickets.composer.replyUnavailable'))}
                </TooltipContent>
              </Tooltip>
            ) : (
              button
            );
          })}
        </div>
        {assistant?.button(asked, () => {
          if (asked) {
            setAsking(false);
            return;
          }
          // Set aside, what was written kept, unless a send is still to settle.
          if (!mustStayOpen) setOpened(false);
          setAsking(true);
        })}
      </div>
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

/** Feishu's rich text holds an image of up to 10 MB in a type it shows; anything else follows the reply on its own. */
const FEISHU_IMAGE_MAX = 10 * 1024 * 1024;
/**
 * What each chat takes from a reply, as the server sends it (`server/support/im-outbox.ts`): the largest file, and for
 * Teams, which takes only images inside the message, the types. A chat not listed takes what the upload rules allow.
 */
const CHAT_FILES: Readonly<
  Record<
    string,
    {
      readonly max: number;
      readonly label: string;
      readonly types?: ReadonlySet<string>;
    }
  >
> = {
  feishu: { max: 30 * 1024 * 1024, label: '30 MB' },
  discord: { max: 10 * 1024 * 1024, label: '10 MB' },
  wechat: { max: 20 * 1024 * 1024, label: '20 MB' },
  whatsapp: { max: 100 * 1024 * 1024, label: '100 MB' },
  teams: {
    max: 60 * 1024,
    label: '60 KB',
    types: new Set(['image/png', 'image/jpeg', 'image/gif']),
  },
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
    const type = item.record?.mimeType ?? item.file?.type ?? '';
    return item.size > rule.max || (rule.types && !rule.types.has(type));
  });
  const hints = [
    left
      ? rule.types
        ? t('tickets.composer.teamsImagesOnly', { size: rule.label })
        : t('tickets.composer.chatFileTooLarge', { channel, size: rule.label })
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
function postsWithWords(item: PendingFile): boolean {
  const type = item.record?.mimeType ?? item.file?.type ?? '';
  return FEISHU_IMAGE_TYPES.has(type) && item.size <= FEISHU_IMAGE_MAX;
}

/** Whether a reply says anything besides the files written into it. */
function hasWords(text: string): boolean {
  return (
    text.replace(/!?\[[^\]]*\]\(attachment:\/\/[^)\s]+\)/gu, '').trim() !== ''
  );
}
