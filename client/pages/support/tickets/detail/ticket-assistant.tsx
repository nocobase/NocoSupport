import { useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { CheckIcon, SparklesIcon, SquareIcon, XIcon } from 'lucide-react';
import { type ReactElement, useEffect, useRef, useState } from 'react';

import { Markdown } from '#components/markdown';
import { Button } from '#components/ui/button';
import { Spinner } from '#components/ui/spinner';
import { Textarea } from '#components/ui/textarea';
import { useListData } from '#hooks/use-list-data';
import { cn } from 'cn';

import { reasonOf, statusOf } from '../../errors.js';
import { LoadError } from '../../load-error.js';
import { AgentSource } from './agent-source.js';

/** `GET tickets/:id/assistant`. */
interface AssistantView {
  readonly enabled: boolean;
  readonly running: boolean;
  readonly messages: readonly {
    readonly id: string;
    /** An answer's execution: its process opens from here. Absent from an older server. */
    readonly executionId?: string | null;
    readonly role: 'user' | 'assistant';
    readonly text: string;
    readonly tools: readonly {
      readonly name: string;
      readonly done: boolean;
    }[];
    readonly failed: boolean;
  }[];
}

const POLL_MS = 1500;
/** Ways to begin, offered before anything is asked; each is asked as it reads. */
const SUGGESTED = ['nextStep', 'history', 'knowledge', 'note'] as const;
const TOOL_NAMES = [
  'support_get_ticket',
  'support_company_tickets',
  'support_search_knowledge',
  'support_read_article',
  'support_add_note',
  'support_add_tags',
] as const;

/**
 * The colleague's own conversation with the assistant about this ticket, opened at the foot of the conversation where a
 * reply or a note is written. It reads and notes things as them, and shows which tools it used. It cannot reach the
 * customer: what it drafts here is for them to use.
 */
export function TicketAssistantPanel({
  ticketId,
  onChanged,
  onClose,
}: {
  readonly ticketId: string;
  /** It may have written a note or a tag: the page reads the ticket again. */
  readonly onChanged: () => void;
  readonly onClose: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const path = `tickets/${encodeURIComponent(ticketId)}/assistant`;
  const { data, error, reload } = useListData<{ data: AssistantView }>(path, {
    keepPreviousData: true,
  });
  const view = data?.data;
  const running = view?.running ?? false;
  const logRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLTextAreaElement>(null);

  // Opened to ask: the caret is in the box.
  useEffect(() => {
    boxRef.current?.focus();
  }, []);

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

  const ask = async (asked: string = text): Promise<void> => {
    const question = asked.trim();
    if (!question || sending || running) return;
    setSending(true);
    try {
      await api.request({
        path: `${path}/messages`,
        method: 'POST',
        json: { text: question },
      });
      setText('');
    } catch (failure: unknown) {
      toaster.show({
        type: 'error',
        title:
          reasonOf(failure) === 'ASSISTANT_BUSY'
            ? t('ticketAgent.assistantBusy')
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
      .request({ path: `${path}/stop`, method: 'POST' })
      .catch(() => undefined);
    reload();
  };
  const toolName = (name: string) =>
    TOOL_NAMES.some((known) => known === name)
      ? t(`ticketAgent.tools.${name}`)
      : name;

  return (
    // Drawn as the reply and note box is, where it opens: the conversation stays above, to read while asking about it.
    <section
      aria-label={t('ticketAgent.assistantTitle')}
      className='flex flex-col gap-3 rounded-lg border bg-card p-4 text-sm shadow-md shadow-foreground/5'
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose();
      }}
    >
      {/* As the reply and note box heads itself: what it is, and in a word who sees it. */}
      <header className='flex items-start justify-between gap-2'>
        <h2 className='flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 font-medium'>
          <SparklesIcon
            aria-hidden='true'
            className='size-4 shrink-0 text-(--ai)'
          />
          <span className='shrink-0'>{t('ticketAgent.assistantTitle')}</span>
          {/* What it does, on the next line when the title leaves no room. */}
          <span className='text-xs font-normal text-muted-foreground'>
            {t('ticketAgent.assistantHint')}
          </span>
        </h2>
        <Button
          variant='ghost'
          size='icon-sm'
          aria-label={t('ticketAgent.assistantClose')}
          title={t('ticketAgent.assistantClose')}
          onClick={onClose}
        >
          <XIcon />
        </Button>
      </header>
      {/* Before anything is asked: a few ways to begin. */}
      {view && !error && !count && !running ? (
        <div className='flex flex-col gap-2'>
          <ul className='flex flex-col items-start gap-1.5'>
            {SUGGESTED.map((key) => (
              <li key={key}>
                <Button
                  variant='outline'
                  size='sm'
                  className='h-auto py-1 text-left whitespace-normal'
                  disabled={sending}
                  onClick={() => void ask(t(`ticketAgent.suggested.${key}`))}
                >
                  {t(`ticketAgent.suggested.${key}`)}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {error || count || running ? (
        <div
          ref={logRef}
          role='log'
          aria-busy={running}
          className='flex max-h-[45vh] min-h-0 flex-col gap-3 overflow-y-auto'
        >
          {error ? <LoadError error={error} onRetry={reload} /> : null}
          {view?.messages.map((message) => (
            <div
              key={message.id}
              className={cn(
                'flex flex-col gap-1.5 text-sm',
                message.role === 'user' &&
                  'self-end rounded-lg bg-tint px-3 py-2',
              )}
            >
              {message.tools.length ? (
                <ul className='flex flex-col gap-0.5 text-xs text-muted-foreground'>
                  {/* A tool used twice in one answer reads once. */}
                  {[
                    ...new Map(
                      message.tools.map((tool) => [tool.name, tool]),
                    ).values(),
                  ].map((tool) => (
                    <li key={tool.name} className='flex items-center gap-1.5'>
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
              {message.failed ? (
                <p role='alert' className='text-xs text-destructive'>
                  {t('ticketAgent.assistantInterrupted')}
                </p>
              ) : null}
              {/* Every step it took and what each read, in the drawer over the ticket. */}
              {message.role === 'assistant' && message.executionId ? (
                <AgentSource
                  source={{}}
                  target={{ executionId: message.executionId }}
                />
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
        className='flex flex-col gap-2'
        onSubmit={(event) => {
          event.preventDefault();
          void ask();
        }}
      >
        <Textarea
          ref={boxRef}
          aria-label={t('ticketAgent.assistantPlaceholder')}
          placeholder={t('ticketAgent.assistantPlaceholder')}
          value={text}
          maxLength={4000}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (
              event.key === 'Enter' &&
              !event.shiftKey &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault();
              void ask();
            }
          }}
        />
        <div className='flex justify-end gap-2'>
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
            disabled={!text.trim() || sending || running}
          >
            {sending ? <Spinner data-icon='inline-start' /> : null}
            {t('ticketAgent.assistantSend')}
          </Button>
        </div>
      </form>
    </section>
  );
}

/** The button that opens it, drawn as the composer's Reply and Note are, beside them. */
export function AskAssistantButton({
  open,
  onClick,
}: {
  readonly open: boolean;
  readonly onClick: () => void;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <Button
      variant='outline'
      aria-expanded={open}
      aria-label={t('ticketAgent.ask')}
      className={cn(
        'min-w-0 shrink shadow-md shadow-foreground/5',
        open && 'bg-tint',
      )}
      onClick={onClick}
    >
      <SparklesIcon data-icon='inline-start' className='text-(--ai)' />
      <span className='truncate'>{t('ticketAgent.ask')}</span>
    </Button>
  );
}

/** For whoever cannot write on the ticket: the assistant on its own, its box opening above its button. */
export function TicketAssistant({
  ticketId,
  onChanged,
}: {
  readonly ticketId: string;
  readonly onChanged: () => void;
}): ReactElement {
  const [open, setOpen] = useState(false);
  return (
    <div className='flex w-full flex-col items-center gap-3'>
      {open ? (
        <div className='w-full'>
          <TicketAssistantPanel
            ticketId={ticketId}
            onChanged={onChanged}
            onClose={() => setOpen(false)}
          />
        </div>
      ) : null}
      <AskAssistantButton open={open} onClick={() => setOpen(!open)} />
    </div>
  );
}
