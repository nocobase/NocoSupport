import { useApiClient, useService, useToaster } from '@nocobase/app-client';
import type { ConnectionTabProps } from '@nocobase/app-plugin-connections/client';
import { useTranslation } from '@nocobase/i18n/client';
import { Loader2Icon, RotateCwIcon } from 'lucide-react';
import { type ReactElement, useCallback, useEffect, useState } from 'react';

import { Button } from './ui/button.js';

import { MESSAGING_NS } from '../constants.js';
import { messagingPlatformsToken } from '../registry.js';

/** A chat as `GET /api/messaging/chats` answers it. */
interface ChatView {
  readonly id: string;
  readonly chatId: string;
  readonly name: string | null;
  readonly subject: { readonly type: string; readonly id: string } | null;
  readonly messages: number;
  readonly threads: number;
  readonly waiting: number;
  readonly failed: number;
  readonly failedReplies: number;
  readonly lastMessageAt: string | null;
}

function formatTime(value: string | null, locale: string): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
}

/**
 * The Chats card on a connection's page: the group chats and channels its bot has heard from,
 * and what waits or failed there, with a way to try a chat again for whoever may manage the connection.
 */
export function MessagingChatsTab({
  connection,
  editable,
  onAlerts,
}: ConnectionTabProps): ReactElement {
  const { t, i18n } = useTranslation(MESSAGING_NS);
  // What the connection's platform calls a thread, such as Thread on Discord; messaging's own word otherwise.
  const term = useService(messagingPlatformsToken).get(
    connection.platform,
  )?.thread;
  const threadsLabel = term ? t(term.key, { ns: term.ns }) : t('chats.threads');
  const api = useApiClient();
  const toaster = useToaster();
  const [state, setState] = useState<{
    readonly chats?: readonly ChatView[];
    readonly error?: unknown;
  }>({});
  const [version, setVersion] = useState(0);
  const [retrying, setRetrying] = useState<string | null>(null);
  const reload = useCallback(() => setVersion((value) => value + 1), []);

  useEffect(() => {
    let active = true;
    api
      .request<{ data: ChatView[] }>({
        path: 'messaging/chats',
        query: { connectionId: connection.id },
      })
      .then(
        (response) => {
          if (active) setState({ chats: response.data });
        },
        (error: unknown) => {
          if (active) setState({ error });
        },
      );
    return () => {
      active = false;
    };
  }, [api, connection.id, version]);

  // What failed, for the tab's trigger to count: messages that could not be handled and replies that could not be sent.
  const failures = state.chats?.reduce(
    (sum, chat) => sum + chat.failed + chat.failedReplies,
    0,
  );
  useEffect(() => {
    if (failures !== undefined) onAlerts?.(failures);
  }, [failures, onAlerts]);

  const retry = async (chat: ChatView) => {
    setRetrying(chat.id);
    try {
      const response = await api.request<{ data: { retried: number } }>({
        path: `messaging/chats/${encodeURIComponent(chat.id)}/retry`,
        method: 'POST',
      });
      toaster.show({
        type: 'success',
        title: t('chats.retried', { count: response.data.retried }),
      });
    } catch {
      toaster.show({ type: 'error', title: t('chats.retryFailed') });
    } finally {
      setRetrying(null);
      reload();
    }
  };

  let body: ReactElement;
  if (state.error)
    body = (
      <div role='alert' className='flex items-center gap-3 text-sm'>
        {t('chats.loadFailed')}
        <Button variant='outline' size='sm' onClick={reload}>
          {t('chats.reload')}
        </Button>
      </div>
    );
  else if (!state.chats) body = <Loader2Icon className='size-4 animate-spin' />;
  else if (state.chats.length === 0)
    body = <p className='text-sm text-muted-foreground'>{t('chats.empty')}</p>;
  else
    body = (
      <ul className='flex flex-col divide-y rounded-lg border'>
        {state.chats.map((chat) => {
          const owed = chat.waiting + chat.failed + chat.failedReplies;
          return (
            <li key={chat.id} className='flex flex-col gap-1 px-3 py-2 text-sm'>
              <div className='flex flex-wrap items-center gap-2'>
                <span className='min-w-0 truncate font-medium'>
                  {chat.name ?? chat.chatId}
                </span>
                <span className='ml-auto text-xs whitespace-nowrap text-muted-foreground'>
                  {formatTime(chat.lastMessageAt, i18n.language)}
                </span>
              </div>
              <div className='flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground'>
                <span>
                  {t('chats.messages')} {chat.messages}
                </span>
                <span>
                  {threadsLabel} {chat.threads}
                </span>
                <span>
                  {t('chats.waiting')} {chat.waiting}
                </span>
                {/* Every count shows, zero included; a failure is marked only when there is one. */}
                <span className={chat.failed ? 'text-destructive' : undefined}>
                  {t('chats.failed')} {chat.failed}
                </span>
                <span
                  className={
                    chat.failedReplies ? 'text-destructive' : undefined
                  }
                >
                  {t('chats.failedReplies')} {chat.failedReplies}
                </span>
                {editable && owed ? (
                  <Button
                    type='button'
                    variant='ghost'
                    size='xs'
                    disabled={retrying !== null}
                    onClick={() => void retry(chat)}
                  >
                    {retrying === chat.id ? (
                      <Loader2Icon
                        data-icon='inline-start'
                        className='animate-spin'
                      />
                    ) : (
                      <RotateCwIcon data-icon='inline-start' />
                    )}
                    {t('chats.retry')}
                  </Button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    );

  // The connection's page puts this in a card under its title.
  return (
    <>
      <p className='text-xs text-muted-foreground'>{t('chats.description')}</p>
      {body}
    </>
  );
}
