import { useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useEffect, useRef } from 'react';

import { StatusBadge } from '#components/status-badge';
import { Button } from '#components/ui/button';
import { useListData } from '#hooks/use-list-data';

import { useTicketFormat } from '../tickets/format.js';
import type { Entry, TicketDetail } from '../tickets/types.js';
import { TemplateDialog } from '../whatsapp/template-dialog.js';

interface Delivery {
  readonly id: string;
  readonly kind: string;
  readonly state: 'pending' | 'processing' | 'sent' | 'failed';
  readonly error: string | null;
  readonly createdAt: string;
}

interface TicketImThread {
  readonly group: { readonly name: string | null } | null;
  readonly replyWindowUntil: string | null;
  readonly replyWindowOpen: boolean | null;
  readonly replyWindowHours?: number | null;
  readonly replyMessagesLeft?: number | null;
  readonly deliveries: readonly Delivery[];
}

/** The group a ticket came from, and how its replies fared: a reply that did not get through is sent again from here. */
export function TicketImPanel({
  ticketId,
  source,
  canHandle,
  revision,
  onPosted,
}: {
  /** A template sent from here joins the timeline like any reply. */
  readonly onPosted?: (entries: readonly Entry[], saved: TicketDetail) => void;
  readonly source:
    'feishu' | 'slack' | 'whatsapp' | 'discord' | 'teams' | 'wechat';
  readonly ticketId: string;
  readonly canHandle: boolean;
  readonly revision: number | string;
}): ReactElement | null {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const format = useTicketFormat();
  const path = `tickets/${encodeURIComponent(ticketId)}/imThread`;
  const request = useListData<{ data: TicketImThread }>(path);
  const { reload } = request;
  const seenRef = useRef(revision);
  useEffect(() => {
    if (seenRef.current === revision) return;
    seenRef.current = revision;
    reload();
  }, [revision, reload]);
  const data = request.data?.data;
  const sending = data?.deliveries.some(
    ({ state }) => state === 'pending' || state === 'processing',
  );
  useEffect(() => {
    if (!sending) return;
    const timer = window.setTimeout(reload, 5000);
    return () => window.clearTimeout(timer);
  }, [sending, reload, request.revision]);
  if (!data) return null;

  async function retry(id: string): Promise<void> {
    try {
      await api.request({
        path: `${path}/deliveries/${encodeURIComponent(id)}/retry`,
        method: 'POST',
      });
      toaster.show({ type: 'success', title: t('imChannel.panel.queued') });
    } catch {
      toaster.show({ type: 'error', title: t('supportEdit.saveFailed') });
    } finally {
      reload();
    }
  }

  // Only what needs a look: sent replies are the normal case, and the timeline already shows them.
  const open = data.deliveries.filter(({ state }) => state !== 'sent');
  // The group is named beside the channel at the ticket's top. Here only what asks for something: a send to try again,
  // the time left to answer, a template to send, or that files do not go; on Feishu, where they do, often nothing.
  if (!open.length && !data.replyWindowUntil && source === 'feishu')
    return null;
  return (
    <section className='flex flex-col gap-2 rounded-lg border p-3 text-sm'>
      <h3 className='font-medium'>{t(`tickets.source.${source}`)}</h3>
      {data.replyWindowUntil ? (
        <p
          className={
            data.replyWindowOpen ? 'text-muted-foreground' : 'text-destructive'
          }
        >
          {data.replyWindowOpen
            ? t('imChannel.panel.windowOpen', {
                time: format.dateTime(data.replyWindowUntil),
              })
            : t('imChannel.panel.windowClosed', {
                hours: data.replyWindowHours ?? 24,
              })}
        </p>
      ) : null}
      {data.replyWindowOpen && typeof data.replyMessagesLeft === 'number' ? (
        <p
          className={
            data.replyMessagesLeft > 0
              ? 'text-muted-foreground'
              : 'text-destructive'
          }
        >
          {data.replyMessagesLeft > 0
            ? t('imChannel.panel.messagesLeft', {
                count: data.replyMessagesLeft,
              })
            : t('imChannel.panel.messagesUsed')}
        </p>
      ) : null}
      {/* Feishu sends a reply's files into the thread; the other channels send the words alone. */}
      {source === 'feishu' ? null : (
        <p className='text-muted-foreground'>
          {t('imChannel.panel.filesNote')}
        </p>
      )}
      {source === 'whatsapp' && canHandle ? (
        <div>
          <TemplateDialog
            ticketId={ticketId}
            onSent={(entries, saved) => {
              onPosted?.(entries, saved);
              reload();
            }}
          />
        </div>
      ) : null}
      {open.map((delivery) => (
        <div
          key={delivery.id}
          className='flex flex-wrap items-center justify-between gap-2'
        >
          <span className='flex items-center gap-2'>
            {t(
              delivery.kind === 'ack'
                ? 'imChannel.panel.ack'
                : 'imChannel.panel.reply',
            )}
            <StatusBadge
              size='sm'
              tone={delivery.state === 'failed' ? 'danger' : 'neutral'}
            >
              {t(
                delivery.state === 'failed'
                  ? 'imChannel.panel.failed'
                  : 'imChannel.panel.pending',
              )}
            </StatusBadge>
            {delivery.error ? (
              <span className='text-xs text-muted-foreground'>
                {delivery.error === 'TOPIC_CLOSED'
                  ? t('imChannel.panel.topicClosed')
                  : delivery.error === 'meta_131047'
                    ? t('imChannel.panel.windowClosed', { hours: 24 })
                    : delivery.error === 'WINDOW_CLOSED' ||
                        delivery.error === 'wechat_fail_4'
                      ? t('imChannel.panel.windowClosed', { hours: 48 })
                      : delivery.error === 'TOO_MANY_MESSAGES' ||
                          delivery.error === 'wechat_fail_6'
                        ? t('imChannel.panel.messagesUsed')
                        : delivery.error === 'meta_132001' ||
                            delivery.error === 'meta_132015' ||
                            delivery.error === 'meta_132016'
                          ? t('imChannel.panel.templateUnavailable')
                          : delivery.error}
              </span>
            ) : null}
          </span>
          {/* A thread closed in the chat refuses it however often it is sent. */}
          {delivery.state === 'failed' &&
          delivery.error !== 'TOPIC_CLOSED' &&
          canHandle ? (
            <Button
              variant='outline'
              size='sm'
              onClick={() => void retry(delivery.id)}
            >
              {t('imChannel.panel.retry')}
            </Button>
          ) : null}
        </div>
      ))}
    </section>
  );
}
