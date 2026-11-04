import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { PropertyCard, PropertyRow } from '#components/property-fields';
import { RecordLink } from '#components/record-link';

import { ApproverValue } from '../support/approvals/detail/parts.js';
import { useApprovalFormat } from '../support/approvals/format.js';
import type { ApprovalDetail } from '../support/approvals/types.js';
import { EmptyValue } from '../support/empty-value.js';
import { usePropertyLabels } from '../support/use-property-labels.js';

/**
 * Details as the inbox shows it (inbox design §5.2), in the decision pane and under Approval decided: Item, Amount, Ticket (a link
 * when the ticket can be opened), Applicant, Approver with how they were chosen, Submitted.
 */
export function ApprovalInfoCard({
  approval,
}: {
  readonly approval: ApprovalDetail;
}): ReactElement {
  const { t } = useTranslation();
  const format = useApprovalFormat();
  const labels = usePropertyLabels();
  return (
    <PropertyCard
      title={t('approvals.detail.info')}
      variant='inline'
      labels={labels}
    >
      <PropertyRow label={t('approvals.fields.item')}>
        {format.itemName(approval.item)}
      </PropertyRow>
      <PropertyRow label={t('approvals.fields.amount')}>
        <span className='tabular-nums'>
          {approval.amount === null ? (
            <EmptyValue />
          ) : (
            format.amount(approval.amount)
          )}
        </span>
      </PropertyRow>
      <PropertyRow label={t('approvals.fields.ticket')}>
        {approval.ticket ? (
          approval.ticket.canOpen ? (
            <RecordLink
              className='break-words'
              to={`/tickets/all/${encodeURIComponent(approval.ticket.id)}`}
            >
              {format.ticketNumber(approval.ticket.number)} ·{' '}
              {approval.ticket.title}
              {approval.ticket.company
                ? ` · ${approval.ticket.company.name}`
                : ''}
            </RecordLink>
          ) : (
            <span className='break-words'>
              {format.ticketNumber(approval.ticket.number)} ·{' '}
              {approval.ticket.title}
            </span>
          )
        ) : (
          <EmptyValue />
        )}
      </PropertyRow>
      <PropertyRow label={t('approvals.fields.applicant')}>
        {approval.applicant?.name ?? <EmptyValue />}
      </PropertyRow>
      <PropertyRow label={t('approvals.fields.approver')}>
        <ApproverValue approval={approval} />
      </PropertyRow>
      <PropertyRow label={t('approvals.fields.submittedAt')}>
        {approval.submittedAt ? (
          <time
            dateTime={approval.submittedAt}
            title={format.fullDateTime(approval.submittedAt)}
          >
            {format.dateTime(approval.submittedAt)}
          </time>
        ) : (
          <EmptyValue />
        )}
      </PropertyRow>
    </PropertyCard>
  );
}
