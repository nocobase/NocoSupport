import { useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useState } from 'react';

import { Button } from '#components/ui/button';
import { Spinner } from '#components/ui/spinner';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '#components/ui/tooltip';

import { statusOf } from '../../errors.js';
import type { TicketDetail } from '../types.js';

/**
 * Takes a ticket nobody owns: the caller becomes its owner, and may then handle it. Someone quicker leaves the ticket as
 * they made it, read again and said so.
 */
export function ClaimButton({
  ticket,
  onClaimed,
  onStale,
  variant = 'default',
}: {
  readonly ticket: TicketDetail;
  readonly onClaimed: (ticket: TicketDetail) => void;
  readonly onStale: () => void;
  /** `link` beside a value; the default where it is the next thing to do. */
  readonly variant?: 'default' | 'link';
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const [claiming, setClaiming] = useState(false);

  async function claim(): Promise<void> {
    setClaiming(true);
    try {
      const { data } = await api.request<{ data: TicketDetail }>({
        path: `tickets/${encodeURIComponent(ticket.id)}/claim`,
        method: 'POST',
        json: { version: ticket.version },
      });
      onClaimed(data);
      toaster.show({ type: 'success', title: t('tickets.claim.done') });
    } catch (error: unknown) {
      const taken = statusOf(error) === 409;
      toaster.show({
        type: taken ? 'info' : 'error',
        title: taken ? t('tickets.claim.taken') : t('tickets.claim.failed'),
      });
      if (taken) onStale();
    } finally {
      setClaiming(false);
    }
  }

  // Says under the pointer what claiming does: the person becomes its owner.
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            type='button'
            variant={variant}
            size={variant === 'link' ? 'xs' : 'sm'}
            className={
              variant === 'link'
                ? 'h-auto p-0 text-xs font-normal text-primary hover:no-underline'
                : undefined
            }
            disabled={claiming}
            onClick={() => void claim()}
          />
        }
      >
        {claiming ? <Spinner data-icon='inline-start' /> : null}
        {t('tickets.claim.action')}
      </TooltipTrigger>
      <TooltipContent>{t('tickets.claim.hint')}</TooltipContent>
    </Tooltip>
  );
}
