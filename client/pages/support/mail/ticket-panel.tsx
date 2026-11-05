import { useMailReason } from './use-mail-reason.js';
import { useApiClient, useSubmission } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { PropertyCard } from '#components/property-fields';
import { Button } from '#components/ui/button';
import { Badge } from '#components/ui/badge';
import { useListData } from '#hooks/use-list-data';
import { LoadError } from '../load-error.js';
import { MailFailure } from './shared.js';
import type { TicketMail } from './types.js';
export function TicketMailPanel({
  ticketId,
  canHandle,
  revision,
}: {
  ticketId: string;
  canHandle: boolean;
  revision: number | string;
}) {
  const { t } = useTranslation();
  const api = useApiClient();
  const mailReason = useMailReason();
  const location = useLocation();
  const submission = useSubmission();
  const canRetry = useCan({
    resource: { type: 'settings', id: 'support.mailOperations' },
    action: 'retry',
  });
  const canMerge = useCan({
    resource: { type: 'settings', id: 'support.mailOperations' },
    action: 'merge',
  });
  const request = useListData<{ data: TicketMail }>(
    `tickets/${encodeURIComponent(ticketId)}/mail`,
  );
  const lastRevisionRef = useRef(revision);
  const { reload } = request;
  useEffect(() => {
    if (lastRevisionRef.current !== revision) {
      lastRevisionRef.current = revision;
      reload();
    }
  }, [revision, reload]);
  const data = request.data?.data;
  const active = data?.deliveries.some((d) =>
    ['pending', 'submitting'].includes(d.status),
  );
  useEffect(() => {
    if (!active) return;
    const timer = window.setTimeout(reload, 10000);
    return () => window.clearTimeout(timer);
  }, [active, reload, request.revision]);
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  async function retry(id: string) {
    setBusy(true);
    setError(undefined);
    try {
      await submission.run({ ticketId, id }, (key) =>
        api.request({
          path: `tickets/${ticketId}/mail/${id}/retry`,
          method: 'POST',
          json: {},
          headers: { 'Idempotency-Key': key },
        }),
      );
      reload();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <PropertyCard title={t('mail.ticketMail')} busy={request.loading}>
      <div className='flex flex-col gap-3 text-sm'>
        {request.error ? (
          <LoadError error={request.error} onRetry={reload} />
        ) : null}
        {data?.mergedIntoId ? (
          <p>
            {t('mail.mergedHint')}{' '}
            <Link
              className='text-primary underline'
              to={`/tickets/everything/${data.mergedIntoId}`}
            >
              {t('mail.openTarget')}
            </Link>
          </p>
        ) : null}
        {data?.followers.length ? (
          <p className='text-muted-foreground'>
            {t('mail.followers', { count: data.followers.length })}
          </p>
        ) : null}
        {data?.deliveries.map((delivery) => (
          <div
            key={delivery.id}
            className='flex flex-col gap-1 border-b pb-3 last:border-0 last:pb-0'
          >
            <div className='flex flex-wrap items-center justify-between gap-2'>
              <span>
                {t(delivery.entryId ? 'mail.reply' : 'mail.confirmation')}
              </span>
              <Badge variant='outline'>
                {t(`mail.delivery.${delivery.status}`, {
                  defaultValue: t('mail.delivery.pending'),
                })}
              </Badge>
            </div>
            {delivery.error ? (
              <p role='status' className='text-destructive'>
                {mailReason(delivery.error)}
              </p>
            ) : null}
            {delivery.deliveryError?.rejectedRecipients?.length ? (
              <p>
                {t('mail.rejected', {
                  addresses:
                    delivery.deliveryError.rejectedRecipients.join(', '),
                })}
              </p>
            ) : null}
            {delivery.refreshUnavailable ? (
              <p className='text-muted-foreground'>
                {t('mail.refreshUnavailable')}
              </p>
            ) : null}
            {canHandle && canRetry.can && delivery.canRetry ? (
              <Button
                size='sm'
                variant='outline'
                disabled={busy}
                onClick={() => void retry(delivery.id)}
              >
                {t('mail.retryDelivery')}
              </Button>
            ) : null}
          </div>
        ))}
        {data && !data.deliveries.length && !data.mergedIntoId ? (
          <p className='text-muted-foreground'>{t('mail.noDeliveries')}</p>
        ) : null}
        <MailFailure error={error} />
        <div className='flex flex-wrap gap-2'>
          <Button
            size='sm'
            variant='outline'
            disabled={request.loading || busy}
            onClick={reload}
          >
            {t('mail.refresh')}
          </Button>
          {canHandle && canMerge.can && !data?.mergedIntoId ? (
            <Button
              size='sm'
              variant='outline'
              render={
                <Link to={{ pathname: 'merge', search: location.search }} />
              }
              nativeButton={false}
            >
              {t('mail.merge')}
            </Button>
          ) : null}
        </div>
      </div>
    </PropertyCard>
  );
}
