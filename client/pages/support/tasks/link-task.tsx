import { useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';
import { useOutletContext } from 'react-router';

import { reasonOf, statusOf } from '../errors.js';
import { useTicketFormat } from '../tickets/format.js';
import type { TicketPageOutletContext } from '../tickets/types.js';
import { LinkDialog, type LinkOutcome } from './link-dialog.js';
import type { TaskSummary } from './types.js';

/**
 * Route `link-task` under a ticket page (design §3.7): an existing task the caller handles, linked to this ticket.
 * Success closes back to the ticket with the task focused in its Tasks card.
 */
export default function LinkTaskPage(): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const format = useTicketFormat();
  const context = useOutletContext<TicketPageOutletContext>();
  const { ticket } = context;

  async function link(picked: {
    id: string;
    name: string;
  }): Promise<LinkOutcome> {
    let linked: TaskSummary;
    try {
      linked = (
        await api.request<{ data: TaskSummary }>({
          path: `tickets/${encodeURIComponent(ticket.id)}/tasks/${encodeURIComponent(picked.id)}`,
          method: 'PUT',
        })
      ).data;
    } catch (error: unknown) {
      const status = statusOf(error);
      const reason = reasonOf(error);
      if (reason === 'TICKET_NOT_FOUND')
        return { kind: 'gone', message: t('tasks.error.ticketNotFound') };
      if (status === 404)
        return { kind: 'pickedGone', message: t('tasks.error.notFound') };
      if (status === 403)
        return {
          kind: 'failed',
          message:
            reason === 'TICKET_HANDLE_DENIED'
              ? t('tasks.error.ticketDenied')
              : t('support.saveError.forbidden'),
        };
      return { kind: 'failed', message: t('tickets.tasks.linkFailed') };
    }
    toaster.show({
      type: 'success',
      title: t('tickets.tasks.linked', {
        number: t('tasks.numberLabel', { number: linked.number }),
        title: linked.title,
      }),
    });
    context.reload();
    return { kind: 'linked', after: () => context.focusTask?.(linked.id) };
  }

  return (
    <LinkDialog
      title={t('tickets.tasks.linkTitle')}
      fieldLabel={t('tickets.tasks.task')}
      placeholder={t('tickets.tasks.taskPlaceholder')}
      requiredMessage={t('tickets.tasks.taskRequired')}
      confirmLabel={t('tasks.links.confirm')}
      path='taskOptions'
      query={{ excludeTicketId: ticket.id }}
      toOption={(row: TaskSummary) => ({
        id: row.id,
        name: [
          t('tasks.numberLabel', { number: row.number }),
          row.title,
          t(`tasks.status.${row.status}`),
          row.dueAt ? format.dateTime(row.dueAt) : null,
        ]
          .filter(Boolean)
          .join(' · '),
      })}
      onLink={link}
    />
  );
}
