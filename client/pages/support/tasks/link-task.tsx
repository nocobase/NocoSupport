import { useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';
import { useOutletContext } from 'react-router';

import { reasonOf, statusOf } from '../errors.js';
import type { TicketPageOutletContext } from '../tickets/types.js';
import type { Named } from '../types.js';
import { LinkDialog, type LinkOutcome } from './link-dialog.js';
import { TaskSource } from './task-source.js';
import type { TaskExternal, TaskSummary } from './types.js';

/** What a task option carries for its mark beside the title. */
interface TaskOptionMark {
  readonly number: number;
  readonly external: TaskExternal | null;
}

/**
 * Route `link-task` under a ticket page (design §3.7): an existing task the caller handles, linked to this ticket.
 * Success closes back to the ticket with the task focused in its Tasks card.
 */
export default function LinkTaskPage(): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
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
        name: row.title,
        number: row.number,
        external: row.external ?? null,
        // At the end of the row, quieter than the task it qualifies, as a ticket's status is in its picker.
        trailing: (
          <span className='ml-auto shrink-0 pl-2 text-xs font-normal text-muted-foreground'>
            {t(`tasks.status.${row.status}`)}
          </span>
        ),
      })}
      // The number, then the integration the task follows by its mark, as the task lists show them.
      mark={(option) => {
        const { number, external } = option as Named & TaskOptionMark;
        return (
          <span className='flex shrink-0 items-center gap-1.5 font-normal text-muted-foreground tabular-nums'>
            {t('tasks.numberLabel', { number })}
            <TaskSource external={external} />
          </span>
        );
      }}
      onLink={link}
    />
  );
}
