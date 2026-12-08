import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useEffect, useRef } from 'react';

import { useListData } from '#hooks/use-list-data';

import { useTicketFormat } from '../tickets/format.js';
import type { Entry, TicketDetail, TicketSource } from '../tickets/types.js';
import { TemplateDialog } from '../whatsapp/template-dialog.js';

// The chats a business may answer only for a while after the customer last wrote: WhatsApp, and WeChat's customer
// service, which also counts the messages.
const WINDOWED: ReadonlySet<TicketSource> = new Set(['whatsapp', 'wechat']);

interface ReplyWindow {
  readonly replyWindowUntil: string | null;
  readonly replyWindowOpen: boolean | null;
  readonly replyWindowHours?: number | null;
  readonly replyMessagesLeft?: number | null;
}

/**
 * Above the reply box of a ticket from a chat that is answered only for a while after the customer wrote: until when a
 * reply reaches them, how many more may go on WeChat, and on WhatsApp the template that reaches them after it. Nothing
 * for any other channel. Once no reply can go, nothing is said here: `onShut` hands the platform's rule to the reply
 * box, which turns Reply off and says it there.
 */
export function ImReplyWindow({
  ticketId,
  source,
  revision,
  onPosted,
  onShut,
}: {
  readonly ticketId: string;
  readonly source: TicketSource;
  /** The ticket's reads: a reply sent or a message come moves the window, so it is read again. */
  readonly revision: number | string;
  /** A template sent from here joins the timeline like any reply. */
  readonly onPosted?: (entries: readonly Entry[], saved: TicketDetail) => void;
  /** Why no reply can reach the customer now, the platform's rule, or null while one can. */
  readonly onShut?: (reason: string | null) => void;
}): ReactElement | null {
  const { t } = useTranslation();
  const format = useTicketFormat();
  const windowed = WINDOWED.has(source);
  const request = useListData<{ data: ReplyWindow }>(
    `tickets/${encodeURIComponent(ticketId)}/imThread`,
    { active: windowed },
  );
  const { reload } = request;
  const seenRef = useRef(revision);
  useEffect(() => {
    if (seenRef.current === revision) return;
    seenRef.current = revision;
    reload();
  }, [revision, reload]);
  const data = windowed ? request.data?.data : undefined;
  const left =
    data?.replyWindowOpen && typeof data.replyMessagesLeft === 'number'
      ? data.replyMessagesLeft
      : null;
  const shut = !data
    ? null
    : data.replyWindowOpen === false
      ? t(`tickets.composer.windowClosed.${source}`, {
          hours: data.replyWindowHours ?? (source === 'wechat' ? 48 : 24),
        })
      : left === 0
        ? t('tickets.composer.messagesUsed')
        : null;
  useEffect(() => {
    onShut?.(shut);
  }, [shut, onShut]);
  if (!data) return null;
  const words =
    data.replyWindowUntil && !shut
      ? [
          t('imChannel.panel.windowOpen', {
            time: format.dateTime(data.replyWindowUntil),
          }),
          left === null
            ? null
            : t('imChannel.panel.messagesLeft', { count: left }),
        ].filter((line): line is string => Boolean(line))
      : [];
  if (!words.length && source !== 'whatsapp') return null;
  return (
    <div className='flex flex-wrap items-center justify-between gap-2 px-1 text-sm'>
      {words.length ? (
        <p className='text-muted-foreground'>{words.join(' ')}</p>
      ) : (
        <span />
      )}
      {source === 'whatsapp' ? (
        <TemplateDialog
          ticketId={ticketId}
          onSent={(entries, saved) => {
            onPosted?.(entries, saved);
            reload();
          }}
        />
      ) : null}
    </div>
  );
}
