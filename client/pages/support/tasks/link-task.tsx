import { useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';
import { useOutletContext } from 'react-router';

import { reasonOf, statusOf } from '../errors.js';
import type { TicketPageOutletContext } from '../tickets/types.js';
import type { CodedOption } from '../remote-picker.js';
import { LinkDialog, type LinkOutcome } from './link-dialog.js';
import { TaskSource } from './task-source.js';
import type { TaskSummary } from './types.js';

/**
 * Route `link-task` under a ticket page (design §3.7): existing tasks the caller handles, several at once, linked to
 * this ticket. Success closes back to the ticket with the first new task focused in its Tasks card; the ones refused
 * stay picked, with why.
 */
export default function LinkTaskPage(): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const context = useOutletContext<TicketPageOutletContext>();
  const { ticket } = context;

  /** Why one task did not link, or that the ticket itself is gone. */
  async function linkOne(
    id: string,
  ): Promise<TaskSummary | 'ticketGone' | { readonly message: string }> {
    try {
      return (
        await api.request<{ data: TaskSummary }>({
          path: `tickets/${encodeURIComponent(ticket.id)}/tasks/${encodeURIComponent(id)}`,
          method: 'PUT',
        })
      ).data;
    } catch (error: unknown) {
      const status = statusOf(error);
      const reason = reasonOf(error);
      if (reason === 'TICKET_NOT_FOUND') return 'ticketGone';
      if (status === 404) return { message: t('tasks.error.notFound') };
      if (status === 403)
        return {
          message:
            reason === 'TICKET_HANDLE_DENIED'
              ? t('tasks.error.ticketDenied')
              : t('support.saveError.forbidden'),
        };
      return { message: t('tickets.tasks.linkFailed') };
    }
  }

  // Several at once, one after another, as tickets are linked to a task: each refusal is known, and the ones that went
  // through stay linked while the refused stay picked.
  async function link(picked: readonly CodedOption[]): Promise<LinkOutcome> {
    const linked: TaskSummary[] = [];
    const failed: { option: CodedOption; message: string }[] = [];
    for (const option of picked) {
      const result = await linkOne(option.id);
      if (result === 'ticketGone')
        return { kind: 'gone', message: t('tasks.error.ticketNotFound') };
      if ('message' in result) failed.push({ option, message: result.message });
      else linked.push(result);
    }
    if (linked.length > 0) {
      toaster.show({
        type: 'success',
        title:
          linked.length === 1
            ? t('tickets.tasks.linked', {
                number: t('tasks.numberLabel', { number: linked[0].number }),
                title: linked[0].title,
              })
            : t('tickets.tasks.linkedMany', { count: linked.length }),
      });
      context.reload();
    }
    if (failed.length === 0)
      return {
        kind: 'linked',
        after: () => context.focusTask?.(linked[0].id),
      };
    return {
      kind: 'some',
      message: t('tasks.links.notLinked', {
        numbers: failed
          .map((item) => item.option.code ?? item.option.name)
          .join(t('tickets.activity.separator')),
        reason: failed[0].message,
      }),
      remaining: failed.map((item) => item.option),
    };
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
      // Its number, then the integration it follows by its mark, as the task lists show them; its status at the end,
      // quieter than the task it qualifies.
      toOption={(row: TaskSummary): CodedOption => ({
        id: row.id,
        name: row.title,
        code: t('tasks.numberLabel', { number: row.number }),
        lead: row.external ? <TaskSource external={row.external} /> : undefined,
        trailing: (
          <span className='ml-auto shrink-0 pl-2 text-xs font-normal text-muted-foreground'>
            {t(`tasks.status.${row.status}`)}
          </span>
        ),
      })}
      onLinkMany={link}
    />
  );
}
