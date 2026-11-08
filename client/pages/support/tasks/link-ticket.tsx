import { useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';
import { useOutletContext } from 'react-router';

import { reasonOf, statusOf } from '../errors.js';
import { useTicketFormat } from '../tickets/format.js';
import { LinkDialog, type LinkOutcome } from './link-dialog.js';
import { ticketOption } from './ticket-option.js';
import type { TaskPageOutletContext, TicketOption } from './types.js';

/**
 * Route `link-ticket` under the task page (design §3.4): a ticket the task does not have yet, linked through
 * `PUT /tickets/:ticketId/tasks/:taskId`. Success closes back to the task with the new row focused.
 */
export default function LinkTicketPage(): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const format = useTicketFormat();
  const context = useOutletContext<TaskPageOutletContext>();
  const { task } = context;

  async function link(picked: {
    id: string;
    name: string;
  }): Promise<LinkOutcome> {
    try {
      await api.request({
        path: `tickets/${encodeURIComponent(picked.id)}/tasks/${encodeURIComponent(task.id)}`,
        method: 'PUT',
      });
    } catch (error: unknown) {
      const status = statusOf(error);
      const reason = reasonOf(error);
      if (reason === 'TASK_NOT_FOUND')
        return { kind: 'gone', message: t('tasks.error.notFound') };
      if (status === 404)
        return { kind: 'pickedGone', message: t('tasks.error.ticketNotFound') };
      if (status === 403)
        return {
          kind: 'failed',
          message:
            reason === 'TICKET_HANDLE_DENIED'
              ? t('tasks.error.ticketDenied')
              : t('support.saveError.forbidden'),
        };
      return { kind: 'failed', message: t('tasks.links.failed') };
    }
    toaster.show({
      type: 'success',
      title: t('tasks.links.added', { number: picked.name.split(' · ')[0] }),
    });
    context.reload();
    return { kind: 'linked', after: () => context.focusTicket(picked.id) };
  }

  return (
    <LinkDialog
      title={t('tasks.links.dialogTitle')}
      fieldLabel={t('tasks.links.ticket')}
      placeholder={t('tasks.links.ticketPlaceholder')}
      requiredMessage={t('tasks.links.ticketRequired')}
      confirmLabel={t('tasks.links.confirm')}
      path='taskTicketOptions'
      query={{ taskId: task.id }}
      toOption={(row: TicketOption) => ({
        id: row.id,
        name: [format.number(row.number), row.title, row.company?.name]
          .filter(Boolean)
          .join(' · '),
        trailing: ticketOption(row, format).trailing,
      })}
      onLink={link}
    />
  );
}
