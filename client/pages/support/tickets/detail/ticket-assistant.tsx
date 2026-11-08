import { useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import {
  CheckIcon,
  MessageCircleQuestionIcon,
  SquareIcon,
  XIcon,
} from 'lucide-react';
import { type ReactElement, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { Markdown } from '#components/markdown';
import { Button } from '#components/ui/button';
import { Spinner } from '#components/ui/spinner';
import { Textarea } from '#components/ui/textarea';
import { useListData } from '#hooks/use-list-data';
import { cn } from 'cn';

import { reasonOf, statusOf } from '../../errors.js';
import { LoadError } from '../../load-error.js';

/** `GET tickets/:id/assistant`. */
interface AssistantView {
  readonly enabled: boolean;
  readonly running: boolean;
  readonly messages: readonly {
    readonly id: string;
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
const TOOL_NAMES = [
  'support_get_ticket',
  'support_company_tickets',
  'support_search_knowledge',
  'support_read_article',
  'support_add_note',
  'support_add_tags',
] as const;

/**
 * The colleague's own conversation with the assistant about this ticket, opened from the Agent card. It reads and notes
 * things as them, and shows which tools it used. It cannot reach the customer: what it drafts here is for them to use.
 */
export function TicketAssistant({
  ticketId,
  onChanged,
}: {
  readonly ticketId: string;
  /** It may have written a note or a tag: the page reads the ticket again. */
  readonly onChanged: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const path = `tickets/${encodeURIComponent(ticketId)}/assistant`;
  const { data, error, reload } = useListData<{ data: AssistantView }>(path, {
    active: open,
    keepPreviousData: true,
  });
  const view = data?.data;
  const running = view?.running ?? false;
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || !running) return;
    const timer = window.setTimeout(reload, POLL_MS);
    return () => window.clearTimeout(timer);
  }, [open, running, reload, data]);

  const wasRunningRef = useRef(false);
  useEffect(() => {
    if (wasRunningRef.current && !running) onChanged();
    wasRunningRef.current = running;
  }, [running, onChanged]);

  const count = view?.messages.length ?? 0;
  useEffect(() => {
    const log = logRef.current;
    if (open && count && log) log.scrollTop = log.scrollHeight;
  }, [open, count, running]);

  const ask = async (): Promise<void> => {
    const question = text.trim();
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
    <>
      {/* Beside the composer's Reply and Note, and drawn as they are. */}
      <Button
        variant='outline'
        aria-expanded={open}
        className={cn('shadow-md shadow-foreground/5', open && 'bg-tint')}
        onClick={() => setOpen(!open)}
      >
        <MessageCircleQuestionIcon data-icon='inline-start' />
        {t('ticketAgent.ask')}
      </Button>
      {open
        ? // In the body: a scrolling column around the button must not carry the panel with it.
          createPortal(
            // Beside the ticket rather than over it, with nothing dimmed: the point is to read one while asking about it.
            <section
              aria-label={t('ticketAgent.assistantTitle')}
              className='fixed inset-y-0 right-0 z-40 flex w-full flex-col border-l bg-popover text-sm text-popover-foreground shadow-lg sm:w-md'
              onKeyDown={(event) => {
                if (event.key === 'Escape') setOpen(false);
              }}
            >
              <header className='flex items-start justify-between gap-2 p-4'>
                <div className='flex flex-col gap-1'>
                  <h2 className='font-medium'>
                    {t('ticketAgent.assistantTitle')}
                  </h2>
                  <p className='text-xs text-muted-foreground'>
                    {t('ticketAgent.assistantHint')}
                  </p>
                </div>
                <Button
                  variant='ghost'
                  size='icon-sm'
                  aria-label={t('ticketAgent.assistantClose')}
                  onClick={() => setOpen(false)}
                >
                  <XIcon />
                </Button>
              </header>
              <div
                ref={logRef}
                role='log'
                aria-busy={running}
                className='flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-2'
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
                    {message.failed ? (
                      <p role='alert' className='text-xs text-destructive'>
                        {t('ticketAgent.assistantInterrupted')}
                      </p>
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
              <form
                className='flex flex-col gap-2 border-t p-4'
                onSubmit={(event) => {
                  event.preventDefault();
                  void ask();
                }}
              >
                <Textarea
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
            </section>,
            document.body,
          )
        : null}
    </>
  );
}
