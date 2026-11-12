import { useTranslation } from '@nocobase/i18n/client';
import { cn } from 'cn';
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
 * for any other channel.
 */
export function ImReplyWindow({
  ticketId,
  source,
  revision,
  onPosted,
}: {
  readonly ticketId: string;
  readonly source: TicketSource;
  /** The ticket's reads: a reply sent or a message come moves the window, so it is read again. */
  readonly revision: number | string;
  /** A template sent from here joins the timeline like any reply. */
  readonly onPosted?: (entries: readonly Entry[], saved: TicketDetail) => void;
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
  if (!data) return null;
  const left =
    data.replyWindowOpen && typeof data.replyMessagesLeft === 'number'
      ? data.replyMessagesLeft
      : null;
  const words = data.replyWindowUntil
    ? [
        data.replyWindowOpen
          ? t('imChannel.panel.windowOpen', {
              time: format.dateTime(data.replyWindowUntil),
            })
          : t('imChannel.panel.windowClosed', {
              hours: data.replyWindowHours ?? 24,
            }),
        left === null
          ? null
          : left > 0
            ? t('imChannel.panel.messagesLeft', { count: left })
            : t('imChannel.panel.messagesUsed'),
      ].filter((line): line is string => Boolean(line))
    : [];
  const stuck = data.replyWindowOpen === false || left === 0;
  if (!words.length && source !== 'whatsapp') return null;
  return (
    <div className='flex flex-wrap items-center justify-between gap-2 px-1 text-sm'>
      {words.length ? (
        <p className={cn(stuck ? 'text-destructive' : 'text-muted-foreground')}>
          {words.join(' ')}
        </p>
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
