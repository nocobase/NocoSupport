import { useApiClient, useToaster } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';
import { useOutletContext } from 'react-router';

import { reasonOf, statusOf } from '../errors.js';
import { useTicketFormat } from '../tickets/format.js';
import type { CodedOption } from '../remote-picker.js';
import { LinkDialog, type LinkOutcome } from './link-dialog.js';
import { ticketOption } from './ticket-option.js';
import type { TaskPageOutletContext, TicketOption } from './types.js';

/**
 * Route `link-ticket` under the task page (design §3.4): tickets the task does not have yet, several at once, each
 * linked through `PUT /tickets/:ticketId/tasks/:taskId`. Success closes back to the task with the first new row
 * focused; the ones refused stay picked, with why.
 */
export default function LinkTicketPage(): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const format = useTicketFormat();
  const context = useOutletContext<TaskPageOutletContext>();
  const { task } = context;

  /** Why one ticket did not link, or that the task itself is gone. */
  async function linkOne(
    id: string,
  ): Promise<'linked' | 'taskGone' | { readonly message: string }> {
    try {
      await api.request({
        path: `tickets/${encodeURIComponent(id)}/tasks/${encodeURIComponent(task.id)}`,
        method: 'PUT',
      });
      return 'linked';
    } catch (error: unknown) {
      const status = statusOf(error);
      const reason = reasonOf(error);
      if (reason === 'TASK_NOT_FOUND') return 'taskGone';
      if (status === 404) return { message: t('tasks.error.ticketNotFound') };
      if (status === 403)
        return {
          message:
            reason === 'TICKET_HANDLE_DENIED'
              ? t('tasks.error.ticketDenied')
              : t('support.saveError.forbidden'),
        };
      return { message: t('tasks.links.failed') };
    }
  }

  // One after another, so each refusal is known and the ones that went through stay linked.
  async function link(picked: readonly CodedOption[]): Promise<LinkOutcome> {
    const linked: CodedOption[] = [];
    const failed: { option: CodedOption; message: string }[] = [];
    for (const option of picked) {
      const result = await linkOne(option.id);
      if (result === 'taskGone')
        return { kind: 'gone', message: t('tasks.error.notFound') };
      if (result === 'linked') linked.push(option);
      else failed.push({ option, message: result.message });
    }
    const numberOf = (option: CodedOption) => option.name.split(' · ')[0];
    if (linked.length > 0) {
      toaster.show({
        type: 'success',
        title:
          linked.length === 1
            ? t('tasks.links.added', { number: numberOf(linked[0]) })
            : t('tasks.links.addedMany', { count: linked.length }),
      });
      context.reload();
    }
    if (failed.length === 0)
      return { kind: 'linked', after: () => context.focusTicket(linked[0].id) };
    return {
      kind: 'some',
      message: t('tasks.links.notLinked', {
        numbers: failed
          .map((item) => numberOf(item.option))
          .join(t('tickets.activity.separator')),
        reason: failed[0].message,
      }),
      remaining: failed.map((item) => item.option),
    };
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
        disabled: ticketOption(row, format).disabled,
      })}
      onLinkMany={link}
    />
  );
}
