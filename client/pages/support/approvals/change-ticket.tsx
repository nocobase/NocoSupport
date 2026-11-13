import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';
import { useOutletContext } from 'react-router';

import { reasonOf, statusOf } from '../errors.js';
import { LinkDialog, type LinkOutcome } from '../tasks/link-dialog.js';
import { ticketOption } from '../tasks/ticket-option.js';
import type { Named } from '../types.js';
import { useApprovalFormat } from './format.js';
import type { ApprovalDetail, ApprovalPageOutletContext } from './types.js';

type TicketOptionRow = Parameters<typeof ticketOption>[0] & {
  readonly number: number;
};

/**
 * Route `change-ticket` under a draft's page: another ticket for it, picked as a task's linked ticket is (one, by number
 * or title, its status after), then one PATCH with the version read. Only a draft moves: one withdrawn stays on the
 * ticket its history is written on.
 */
export default function ChangeApprovalTicketPage(): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const format = useApprovalFormat();
  const { approval, onSaved, onNotFound } =
    useOutletContext<ApprovalPageOutletContext>();

  async function change(picked: Named): Promise<LinkOutcome> {
    if (picked.id === approval.ticket?.id) return { kind: 'linked' };
    try {
      const { data } = await api.request<{ data: ApprovalDetail }>({
        path: `approvals/${encodeURIComponent(approval.id)}`,
        method: 'PATCH',
        json: { version: approval.version, ticketId: picked.id },
      });
      onSaved(data);
      return { kind: 'linked' };
    } catch (error: unknown) {
      const status = statusOf(error);
      const reason = reasonOf(error);
      if (reason === 'TICKET_INVALID')
        return {
          kind: 'pickedGone',
          message: t('approvals.form.ticketDenied'),
        };
      if (status === 404) {
        onNotFound();
        return { kind: 'gone', message: t('approvals.error.notFound') };
      }
      return {
        kind: 'failed',
        message:
          reason === 'TICKET_LOCKED'
            ? t('approvals.detail.ticketLocked')
            : status === 409
              ? t('supportEdit.changed')
              : status === 403
                ? t('approvals.form.ticketDenied')
                : t('approvals.form.failed'),
      };
    }
  }

  return (
    <LinkDialog
      title={t('approvals.detail.changeTicket')}
      fieldLabel={t('approvals.fields.ticket')}
      placeholder={t('approvals.form.ticketPlaceholder')}
      requiredMessage={t('approvals.form.ticketRequired')}
      confirmLabel={t('actions.save')}
      path='approvalTicketOptions'
      query={{}}
      toOption={(row: TicketOptionRow) => ({
        ...ticketOption(row, { number: format.ticketNumber }),
        number: row.number,
      })}
      mark={(option) => {
        const { number } = option as Named & { readonly number?: number };
        return number === undefined ? null : (
          <span className='shrink-0 text-muted-foreground tabular-nums'>
            {format.ticketNumber(number)}
          </span>
        );
      }}
      onLink={change}
    />
  );
}
