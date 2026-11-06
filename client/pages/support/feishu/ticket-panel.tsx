import { useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useEffect, useRef } from 'react';

import { Badge } from '#components/ui/badge';
import { Button } from '#components/ui/button';
import { useListData } from '#hooks/use-list-data';

interface Delivery {
  readonly id: string;
  readonly state: 'pending' | 'processing' | 'sent' | 'failed';
  readonly error: string | null;
  readonly createdAt: string;
}

interface TicketFeishu {
  readonly group: { readonly name: string | null } | null;
  readonly deliveries: readonly Delivery[];
}

/** A Feishu ticket's group, and how its replies fared: a reply that did not get through is sent again from here. */
export function TicketFeishuPanel({
  ticketId,
  canHandle,
  revision,
}: {
  readonly ticketId: string;
  readonly canHandle: boolean;
  readonly revision: number | string;
}): ReactElement | null {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const path = `tickets/${encodeURIComponent(ticketId)}/feishu`;
  const request = useListData<{ data: TicketFeishu }>(path);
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
      toaster.show({ type: 'success', title: t('feishu.panel.queued') });
    } catch {
      toaster.show({ type: 'error', title: t('supportEdit.saveFailed') });
    } finally {
      reload();
    }
  }

  // Only what needs a look: sent replies are the normal case, and the timeline already shows them.
  const open = data.deliveries.filter(({ state }) => state !== 'sent');
  return (
    <section className='flex flex-col gap-2 rounded-lg border p-3 text-sm'>
      <h3 className='font-medium'>{t('feishu.panel.title')}</h3>
      {data.group ? (
        <p className='text-muted-foreground'>
          {t('feishu.panel.group', {
            name: data.group.name ?? t('feishu.unnamed'),
          })}
        </p>
      ) : null}
      <p className='text-muted-foreground'>{t('feishu.panel.filesNote')}</p>
      {open.map((delivery) => (
        <div
          key={delivery.id}
          className='flex flex-wrap items-center justify-between gap-2'
        >
          <span className='flex items-center gap-2'>
            {t('feishu.panel.reply')}
            <Badge
              variant={delivery.state === 'failed' ? 'destructive' : 'outline'}
            >
              {t(
                delivery.state === 'failed'
                  ? 'feishu.panel.failed'
                  : 'feishu.panel.pending',
              )}
            </Badge>
            {delivery.error ? (
              <span className='text-xs text-muted-foreground'>
                {delivery.error}
              </span>
            ) : null}
          </span>
          {delivery.state === 'failed' && canHandle ? (
            <Button
              variant='outline'
              size='sm'
              onClick={() => void retry(delivery.id)}
            >
              {t('feishu.panel.retry')}
            </Button>
          ) : null}
        </div>
      ))}
    </section>
  );
}
