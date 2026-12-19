import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useApiClient, useToaster } from '@nocobase/app-client';
import { useLocale, useTranslation } from '@nocobase/i18n/client';
import {
  CheckIcon,
  ChevronLeftIcon,
  CornerDownRightIcon,
  MessageSquareIcon,
  MessageCircleIcon,
  SquareIcon,
  SquarePenIcon,
  XIcon,
} from 'lucide-react';
import { type ReactElement, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';

import { markFormSaved } from '#components/discard-guard';
import { Markdown } from '#components/message-markdown';
import { StatusBadge } from '#components/status-badge';
import { Button } from '#components/ui/button';
import { Spinner } from '#components/ui/spinner';
import { Textarea } from '#components/ui/textarea';
import { useListData } from '#hooks/use-list-data';
import { cn } from 'cn';

import { reasonOf, statusOf } from '../../errors.js';
import { relativeTime } from '../../list-row-styles.js';
import { LoadError } from '../../load-error.js';
import type { NewTaskState } from '../../tasks/add-task-menu.js';
import { isTaskPlatform, usePlatformCopy } from '../../tasks/platform-copy.js';
import type { TaskExternalPlatform } from '../../tasks/types.js';
import { useTicketFormat } from '../format.js';
import { AgentSource, ProcessTime } from './agent-source.js';
import { ASSISTANT_TOOLS } from './assistant-tools.js';
import { CutHint } from '../../truncated.js';

/** `GET tickets/:id/assistant`. */
/** `GET tickets/:id/assistant?conversation=new`: the conversations and no messages, as the box opens on them. */
export type AssistantPreview = { readonly data: AssistantView };

/**
 * The box's list read while it is closed, by the page that opens it, so it opens with its conversations in place rather
 * than growing once its read lands. Read again each time it closes, as something may have been asked.
 */
// oxlint-disable-next-line react/only-export-components -- A helper of this component, kept beside it.
export function useAssistantPreview(
  ticketId: string,
  active: boolean,
): AssistantPreview | undefined {
  return useListData<AssistantPreview>(
    `tickets/${encodeURIComponent(ticketId)}/assistant?conversation=new`,
    { active },
  ).data;
}

interface AssistantView {
  readonly enabled: boolean;
  /** The conversation read; null for a new one. Absent from an older server. */
  readonly conversationId?: string | null;
  /** All of the asker's conversations on the ticket, the one used last first. Absent from an older server. */
  readonly conversations?: readonly {
    readonly id: string;
    readonly title: string;
    readonly lastUsedAt: string;
  }[];
  readonly running: boolean;
  readonly messages: readonly {
    readonly id: string;
    /** An answer's execution: its process opens from here. Absent from an older server. */
    readonly executionId?: string | null;
    /** When it was said. Absent from an older server. */
    readonly at?: string | null;
    readonly role: 'user' | 'assistant';
    readonly text: string;
    readonly tools: readonly {
      readonly name: string;
      readonly done: boolean;
    }[];
    readonly failed: boolean;
    /** Tasks or issues it drafted, to open in New task. Absent from an older server. */
    readonly drafts?: readonly AssistantDraft[];
  }[];
}

/** A task, or an issue on a platform, the assistant drafted: nothing exists until New task's Create. */
interface AssistantDraft {
  readonly kind: 'task' | 'issue';
  readonly platform: string | null;
  readonly title: string;
  readonly description: string;
}

/** An earlier agent output the next question follows up on, as the panel names it. */
export interface FollowUpTarget {
  readonly runId: string;
  readonly label: string;
}

const POLL_MS = 1500;
// The × that takes a chip off the question: the size of its mark, in the chip's own colour until pointed at.
const CHIP_CLEAR =
  'size-auto rounded-sm border-0 hover:bg-transparent hover:text-primary dark:hover:bg-transparent';
/**
 * Ways to begin, offered before anything is asked; each is asked as it reads. Only what nothing else on the page does:
 * where the ticket stands is the panel's summary, and the knowledge base is searched by every draft and investigation.
 */
const SUGGESTED = ['history', 'note'] as const;
/** The methods a question may follow, typed as `/name`: the server offers these and no others. */
const ASSISTANT_SKILLS = [
  'ticket-investigation',
  'ticket-brief',
  'reply-draft',
] as const;
type AssistantSkill = (typeof ASSISTANT_SKILLS)[number];

/** `/name rest`: a method typed in front of the question, when it is one on offer. */
function typedSkill(
  text: string,
): { skill: AssistantSkill; rest: string } | null {
  const match = /^\/([a-z-]+)(?:\s+([\s\S]*))?$/u.exec(text.trim());
  const skill = ASSISTANT_SKILLS.find((name) => name === match?.[1]);
  return skill ? { skill, rest: (match?.[2] ?? '').trim() } : null;
}

/**
 * The colleague's own conversations with the assistant about this ticket, at the foot of the conversation where a reply
 * or a note is written (`TicketAssistantBox`): opened, it lists them all, the one used last first, to go back into one
 * or start another (a new one begins with its first question). It reads and notes things as them, and shows which tools
 * it used. A question may follow up on an output above it, or follow a
 * method typed as `/name`; either lasts that one question. It cannot reach the customer.
 */
export function AssistantConversation({
  ticketId,
  canHandle = false,
  onChanged,
  followUp,
  onFollowUpDone,
  autoFocus = false,
  onClose,
  preview,
}: {
  readonly ticketId: string;
  /** May work on the ticket: with leave to create tasks too, what it drafted opens in New task. */
  readonly canHandle?: boolean;
  /** It may have written a note or a tag: the page reads the ticket again. */
  readonly onChanged: () => void;
  /** An output above that the next question is about, chosen with its Follow up. */
  readonly followUp?: FollowUpTarget | null;
  /** The follow-up was asked, or set aside. */
  readonly onFollowUpDone?: () => void;
  /** Opened to ask: the caret goes to the box. */
  readonly autoFocus?: boolean;
  /** Closes its box, from the heading's corner. */
  readonly onClose: () => void;
  /** Its list as the page read it before it opened (`useAssistantPreview`), so it opens at its size. */
  readonly preview?: AssistantPreview;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const [text, setText] = useState('');
  const [skill, setSkill] = useState<AssistantSkill | null>(null);
  const [sending, setSending] = useState(false);
  const { locale } = useLocale();
  const format = useTicketFormat();
  const path = `tickets/${encodeURIComponent(ticketId)}/assistant`;
  // Which conversation is open: `new` for one not yet begun; the list of them while `listing`.
  const [chosen, setChosen] = useState<string>('new');
  const [listing, setListing] = useState(true);
  const { data, error, reload } = useListData<{ data: AssistantView }>(
    `${path}?conversation=${encodeURIComponent(listing ? 'new' : chosen)}`,
    {
      keepPreviousData: true,
      placeholderData: listing || chosen === 'new' ? preview : undefined,
    },
  );
  const view = data?.data;
  const conversations = view?.conversations ?? [];
  const conversationKey = chosen;
  // Nothing said yet on the ticket: there is nothing to list, so it opens on a new one.
  const nothingYet = Boolean(view) && !error && conversations.length === 0;
  const showsList = listing && !nothingYet;
  const open = (id: string): void => {
    setChosen(id);
    setListing(false);
  };
  const startNew = (): void => {
    open('new');
    setText('');
    setSkill(null);
    window.setTimeout(() => boxRef.current?.focus(), 0);
  };
  const running = view?.running ?? false;
  const logRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  // A draft opens in the Tasks card's own New task, so it is offered on the card's terms: handle the ticket, create
  // tasks, and for an issue the platform connected. `POST /tasks` checks all of it again on Create.
  const createTasks = useCan({
    resource: { type: 'composite', id: 'support.tasks' },
    action: 'create',
  });
  const canDraft = canHandle && createTasks.can;
  const draftsIssue =
    canDraft &&
    (view?.messages ?? []).some((message) =>
      message.drafts?.some((draft) => draft.kind === 'issue'),
    );
  const platforms = useListData<{ data: readonly TaskExternalPlatform[] }>(
    'taskExternalPlatforms',
    { active: draftsIssue },
  );
  const connected = new Set(
    (platforms.data?.data ?? []).map((entry) => entry.platform),
  );

  // Opened to ask, or chosen to follow up: the caret goes to the box to ask.
  const followUpRunId = followUp?.runId;
  // A follow-up is asked in a new conversation, unless one is open.
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- A follow-up arriving from outside closes the list.
    if (followUpRunId) setListing(false);
  }, [followUpRunId]);
  useEffect(() => {
    if (followUpRunId || autoFocus) boxRef.current?.focus();
  }, [followUpRunId, autoFocus, showsList]);

  useEffect(() => {
    if (!running) return;
    const timer = window.setTimeout(reload, POLL_MS);
    return () => window.clearTimeout(timer);
  }, [running, reload, data]);

  const wasRunningRef = useRef(false);
  useEffect(() => {
    if (wasRunningRef.current && !running) onChanged();
    wasRunningRef.current = running;
  }, [running, onChanged]);

  const count = view?.messages.length ?? 0;
  useEffect(() => {
    const log = logRef.current;
    if (count && log) log.scrollTop = log.scrollHeight;
  }, [count, running]);

  // `/` and the start of a name: the methods it could be, to choose from.
  const typing = /^\/[a-z-]*$/u.exec(text) ? text.slice(1) : null;
  const offered =
    typing === null || skill
      ? []
      : ASSISTANT_SKILLS.filter((name) => name.startsWith(typing));

  const ask = async (asked: string = text): Promise<void> => {
    const typed = typedSkill(asked);
    const method = typed?.skill ?? skill;
    // A method alone asks it to do what the method says.
    const question =
      (typed ? typed.rest : asked.trim()) ||
      (method ? t(`ticketAgent.skills.${method}.ask`) : '');
    if (!question || sending || running) return;
    setSending(true);
    try {
      const { data: asked } = await api.request<{ data: AssistantView }>({
        path: `${path}/messages`,
        method: 'POST',
        json: {
          text: question,
          conversation: listing ? 'new' : conversationKey,
          ...(followUp ? { runId: followUp.runId } : {}),
          ...(method ? { skill: method } : {}),
        },
      });
      // A new one is begun by its first question: it is the one open from now on.
      if (asked?.conversationId) open(asked.conversationId);
      setText('');
      setSkill(null);
      // Asked: nothing is left unsaved in the box, so opening a draft's dialog from the page asks nothing.
      markFormSaved(formRef.current);
      onFollowUpDone?.();
    } catch (failure: unknown) {
      toaster.show({
        type: 'error',
        title:
          reasonOf(failure) === 'ASSISTANT_BUSY'
            ? t('ticketAgent.assistantBusy')
            : reasonOf(failure) === 'AGENT_ASSISTANT_OFF'
              ? t('ticketAgent.assistantOff')
              : statusOf(failure) === 403
                ? t('support.error.forbidden')
                : t('ticketAgent.assistantFailed'),
      });
    } finally {
      setSending(false);
      reload();
    }
  };
  const stop = async (): Promise<void> => {
    await api
      .request({
        path: `${path}/stop?conversation=${encodeURIComponent(conversationKey)}`,
        method: 'POST',
      })
      .catch(() => undefined);
    reload();
  };
  const toolName = (name: string) =>
    ASSISTANT_TOOLS.some((known) => known === name)
      ? t(`ticketAgent.tools.${name}`)
      : name;

  return (
    <div className='flex flex-col gap-3 text-sm'>
      <div className='flex items-center justify-between gap-2'>
        <div className='flex min-w-0 items-center gap-1'>
          {/* Back to all of them, from one open, when there are others to go back to. */}
          {!showsList && conversations.length ? (
            <Button
              variant='ghost'
              size='icon-xs'
              aria-label={t('ticketAgent.assistantAll')}
              title={t('ticketAgent.assistantAll')}
              className='text-muted-foreground'
              onClick={() => setListing(true)}
            >
              <ChevronLeftIcon />
            </Button>
          ) : null}
          <h2 className='flex min-w-0 items-center gap-1.5 text-sm font-medium'>
            <MessageCircleIcon
              className='size-4 shrink-0 text-(--ai)'
              aria-hidden
            />
            {t('ticketAgent.sections.conversation')}
          </h2>
        </div>
        <div className='flex items-center gap-1'>
          {/* From the list, or from one already begun; not while it answers. */}
          {showsList || (count && !listing) ? (
            <Button
              variant='ghost'
              size='xs'
              // Quiet beside the title: on hover only its words take the primary colour, with no background.
              className='text-muted-foreground hover:bg-transparent hover:text-primary dark:hover:bg-transparent'
              disabled={running || sending}
              onClick={startNew}
            >
              <SquarePenIcon data-icon='inline-start' />
              {t('ticketAgent.assistantNew')}
            </Button>
          ) : null}
          <Button
            variant='ghost'
            size='icon-xs'
            aria-label={t('actions.close')}
            title={t('actions.close')}
            className='text-muted-foreground'
            onClick={onClose}
          >
            <XIcon />
          </Button>
        </div>
      </div>
      {showsList ? (
        // All of them, the one used last first: each by its first question and when it was last asked something.
        // Named as what it is, so the rows read as the conversations had before, not as suggestions to ask.
        <section className='flex flex-col gap-1'>
          <h3 className='text-xs text-muted-foreground'>
            {t('ticketAgent.assistantHistory', { count: conversations.length })}
          </h3>
          <ul
            aria-label={t('ticketAgent.assistantAll')}
            className='-mx-2 flex max-h-80 flex-col overflow-y-auto'
          >
            {conversations.map((item) => (
              <li key={item.id}>
                <Button
                  type='button'
                  variant='ghost'
                  className='flex h-auto w-full justify-start gap-2 rounded-md border-0 p-2 text-left font-normal hover:bg-accent focus-visible:bg-accent dark:hover:bg-accent'
                  onClick={() => open(item.id)}
                >
                  <MessageSquareIcon
                    className='size-4 shrink-0 text-muted-foreground'
                    aria-hidden
                  />
                  <CutHint
                    text={item.title || t('ticketAgent.assistantUntitled')}
                    render={<span className='min-w-0 flex-1 truncate' />}
                  >
                    {item.title || t('ticketAgent.assistantUntitled')}
                  </CutHint>
                  <time
                    dateTime={item.lastUsedAt}
                    className='shrink-0 text-xs text-muted-foreground'
                  >
                    {relativeTime(item.lastUsedAt, locale)}
                  </time>
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <>
          {/* Before anything is asked: a few ways to begin. */}
          {view && !error && !count && !running && !followUp ? (
            <ul className='flex flex-wrap gap-1.5'>
              {SUGGESTED.map((key) => (
                <li key={key} className='min-w-0'>
                  {/* Small and quiet, in one row: ways to begin, under the box's own tools rather than competing with them. */}
                  <Button
                    variant='outline'
                    size='xs'
                    className='h-auto max-w-full rounded-full px-2.5 py-1 text-left font-normal whitespace-normal text-muted-foreground hover:text-primary'
                    disabled={sending}
                    onClick={() => void ask(t(`ticketAgent.suggested.${key}`))}
                  >
                    {t(`ticketAgent.suggested.${key}`)}
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}
          {error || count || running ? (
            <div
              ref={logRef}
              role='log'
              aria-label={t('ticketAgent.assistantTitle')}
              aria-busy={running}
              className='flex max-h-[45vh] min-h-0 flex-col gap-3 overflow-y-auto'
            >
              {error ? <LoadError error={error} onRetry={reload} /> : null}
              {view?.messages.map((message, index, messages) => (
                <div
                  key={message.id}
                  className={cn(
                    'flex flex-col gap-1.5 text-sm',
                    message.role === 'user' &&
                      'self-end rounded-lg bg-tint px-3 py-2',
                  )}
                >
                  {/* While it answers, its steps show the progress; once it is done or cut short they are in its
                  process, so they show here only for an answer without one (an older server's, or one never recorded). */}
                  {message.tools.length &&
                  ((running && index === messages.length - 1) ||
                    !message.executionId) ? (
                    <ul className='flex flex-col gap-0.5 text-xs text-muted-foreground'>
                      {/* A tool used twice in one answer reads once. */}
                      {[
                        ...new Map(
                          message.tools.map((tool) => [tool.name, tool]),
                        ).values(),
                      ].map((tool) => (
                        <li
                          key={tool.name}
                          className='flex items-center gap-1.5'
                        >
                          {tool.done ? (
                            <CheckIcon className='size-3' aria-hidden />
                          ) : (
                            <Spinner className='size-3' />
                          )}
                          {toolName(tool.name)}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {message.text ? <Markdown>{message.text}</Markdown> : null}
                  {canDraft
                    ? (message.drafts ?? [])
                        .filter(
                          (draft) =>
                            draft.kind === 'task' ||
                            (draft.platform !== null &&
                              connected.has(draft.platform)),
                        )
                        .map((draft) => (
                          <DraftCard
                            key={`${draft.kind}:${draft.platform ?? ''}:${draft.title}`}
                            draft={draft}
                          />
                        ))
                    : null}
                  {message.failed ? (
                    <p role='alert' className='text-xs text-destructive'>
                      {t('ticketAgent.assistantInterrupted')}
                    </p>
                  ) : null}
                  {/* When it answered, the time opening every step it took and what each read in the drawer over the
                      ticket, as an agent's cards say when they were written. */}
                  {message.role === 'assistant' && message.executionId ? (
                    message.at ? (
                      <ProcessTime
                        at={message.at}
                        full={format.fullDateTime(message.at)}
                        target={{ executionId: message.executionId }}
                        what={t('ticketAgent.assistantAnsweredAt')}
                        className='self-start'
                      />
                    ) : (
                      <AgentSource
                        source={{}}
                        target={{ executionId: message.executionId }}
                      />
                    )
                  ) : null}
                </div>
              ))}
              {running ? (
                <p
                  role='status'
                  className='flex items-center gap-1.5 text-xs text-muted-foreground'
                >
                  <Spinner className='size-3' />
                  {t('ticketAgent.assistantThinking')}
                </p>
              ) : null}
            </div>
          ) : null}
          <form
            ref={formRef}
            className='flex flex-col gap-2'
            onSubmit={(event) => {
              event.preventDefault();
              void ask();
            }}
          >
            {/* What this one question carries besides its words: an output it follows up on, a method chosen. */}
            {followUp || skill ? (
              <div className='flex flex-wrap items-center gap-1.5'>
                {followUp ? (
                  <StatusBadge className='gap-1'>
                    <CornerDownRightIcon aria-hidden />
                    {t('ticketAgent.followingUp', { name: followUp.label })}
                    <Button
                      type='button'
                      variant='ghost'
                      size='icon-xs'
                      className={CHIP_CLEAR}
                      aria-label={t('ticketAgent.followUpClear')}
                      title={t('ticketAgent.followUpClear')}
                      onClick={() => onFollowUpDone?.()}
                    >
                      <XIcon className='size-3' />
                    </Button>
                  </StatusBadge>
                ) : null}
                {skill ? (
                  <StatusBadge className='gap-1'>
                    /{skill}
                    <Button
                      type='button'
                      variant='ghost'
                      size='icon-xs'
                      className={CHIP_CLEAR}
                      aria-label={t('ticketAgent.skillClear')}
                      title={t('ticketAgent.skillClear')}
                      onClick={() => setSkill(null)}
                    >
                      <XIcon className='size-3' />
                    </Button>
                  </StatusBadge>
                ) : null}
              </div>
            ) : null}
            <Textarea
              ref={boxRef}
              aria-label={t('ticketAgent.assistantPlaceholder')}
              // How to choose a method is said where it is typed, rather than as a line of its own under the box.
              placeholder={t('ticketAgent.assistantPlaceholderHint')}
              value={text}
              maxLength={4000}
              className='min-h-16'
              onChange={(event) => setText(event.target.value)}
              onKeyDown={(event) => {
                if (
                  event.key === 'Enter' &&
                  !event.shiftKey &&
                  !event.nativeEvent.isComposing
                ) {
                  event.preventDefault();
                  // Choosing the one method the name leaves, as a menu would.
                  if (offered.length === 1) {
                    setSkill(offered[0]);
                    setText('');
                    return;
                  }
                  void ask();
                }
              }}
            />
            {offered.length ? (
              <ul
                aria-label={t('ticketAgent.skillsTitle')}
                className='flex flex-col gap-0.5 rounded-md border bg-popover p-1 shadow-sm'
              >
                {offered.map((name) => (
                  <li key={name}>
                    <Button
                      type='button'
                      variant='ghost'
                      className='flex h-auto w-full flex-col items-start justify-start gap-0 rounded-sm border-0 px-2 py-1 text-left font-normal whitespace-normal hover:bg-accent focus-visible:bg-accent dark:hover:bg-accent'
                      onClick={() => {
                        setSkill(name);
                        setText('');
                        boxRef.current?.focus();
                      }}
                    >
                      <span className='font-mono text-xs'>/{name}</span>
                      <span className='text-xs text-muted-foreground'>
                        {t(`ticketAgent.skills.${name}.description`)}
                      </span>
                    </Button>
                  </li>
                ))}
              </ul>
            ) : null}
            {/* Looking into the ticket is asked from the summary card's heading, where its conclusion is read. */}
            <div className='flex items-center justify-end gap-2'>
              <div className='flex shrink-0 gap-2'>
                {running ? (
                  <Button
                    type='button'
                    variant='outline'
                    size='sm'
                    onClick={() => void stop()}
                  >
                    <SquareIcon data-icon='inline-start' />
                    {t('ticketAgent.assistantStop')}
                  </Button>
                ) : null}
                <Button
                  type='submit'
                  size='sm'
                  disabled={(!text.trim() && !skill) || sending || running}
                >
                  {sending ? <Spinner data-icon='inline-start' /> : null}
                  {t('ticketAgent.assistantSend')}
                </Button>
              </div>
            </div>
          </form>
        </>
      )}
    </div>
  );
}

/**
 * What the assistant drafted, with the way to the ticket's New task (or its New issue for the platform) filled in with
 * it. Opening creates nothing; the dialog says the words are the assistant's, and its Create is the only write.
 */
function DraftCard({
  draft,
}: {
  readonly draft: AssistantDraft;
}): ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const platform = isTaskPlatform(draft.platform) ? draft.platform : 'github';
  const copy = usePlatformCopy(platform);
  const dialog =
    draft.kind === 'issue' ? copy.openTitle : t('tasks.form.newTitle');
  const open = (): void => {
    const state: NewTaskState = {
      title: draft.title,
      description: draft.description,
      drafted: true,
      ...(draft.kind === 'issue' ? { mode: 'open' as const, platform } : {}),
    };
    void navigate({ pathname: 'new-task', search: location.search }, { state });
  };
  return (
    <div className='flex flex-col gap-2 rounded-md border bg-background p-3'>
      <p className='text-xs text-muted-foreground'>
        {draft.kind === 'issue'
          ? t('ticketAgent.taskDraft.issue', { platform: copy.name })
          : t('ticketAgent.taskDraft.task')}
      </p>
      <p className='font-medium'>{draft.title}</p>
      <Button
        type='button'
        variant='outline'
        size='sm'
        className='self-start'
        onClick={open}
      >
        <SquarePenIcon data-icon='inline-start' />
        {t('ticketAgent.taskDraft.open', { dialog })}
      </Button>
    </div>
  );
}

/**
 * The assistant's box at the foot of the ticket's conversation, opened from its button beside Reply and Note and in
 * their box's place: titled, closed from its corner, what was asked kept on the server.
 */
export function TicketAssistantBox({
  ticketId,
  canHandle = false,
  onChanged,
  onClose,
  followUp,
  onFollowUpDone,
  preview,
}: {
  readonly ticketId: string;
  readonly canHandle?: boolean;
  readonly onChanged: () => void;
  readonly onClose: () => void;
  readonly preview?: AssistantPreview;
  readonly followUp?: FollowUpTarget | null;
  readonly onFollowUpDone?: () => void;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <section
      aria-label={t('ticketAgent.sections.conversation')}
      className='flex flex-col gap-3 rounded-lg border bg-card p-4 shadow-md shadow-foreground/5'
    >
      <AssistantConversation
        ticketId={ticketId}
        onClose={onClose}
        canHandle={canHandle}
        onChanged={onChanged}
        followUp={followUp}
        onFollowUpDone={onFollowUpDone}
        preview={preview}
        autoFocus
      />
    </section>
  );
}

/** The button that opens it, drawn as the composer's Reply and Note are, beside them. */
export function AskAssistantButton({
  open,
  onClick,
  compact = false,
}: {
  readonly open: boolean;
  readonly onClick: () => void;
  /** The row is too narrow for every button's words: the icon alone, its name on hover and to assistive technology. */
  readonly compact?: boolean;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <Button
      variant='outline'
      size={compact ? 'icon' : 'default'}
      aria-expanded={open}
      aria-label={t('ticketAgent.ask')}
      title={compact ? t('ticketAgent.ask') : undefined}
      className={cn(
        'shadow-md shadow-foreground/5',
        compact ? 'shrink-0' : 'min-w-0 shrink',
        open && 'bg-tint',
      )}
      onClick={onClick}
    >
      <MessageCircleIcon
        data-icon={compact ? undefined : 'inline-start'}
        className='text-(--ai)'
      />
      {compact ? null : (
        <span data-row-label='' className='truncate'>
          {t('ticketAgent.ask')}
        </span>
      )}
    </Button>
  );
}
