import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { PropertyRow, PropertySelect } from '#components/property-fields';

import { RowLabel } from '../../inline-fields.js';
import { useApprovalFormat } from '../format.js';
import { APPROVAL_ITEMS, type ApprovalDetail } from '../types.js';
import { useApprovalSave } from '../use-approval-save.js';
import { ApproversValue } from './parts.js';

const ID = 'approval-properties';

/**
 * An approval's item, edited in place while its applicant may still change it (a draft, or one returned), its amount,
 * and who decides it, which its approval definition says and nobody picks.
 */
export function ApprovalItemAndApprover({
  approval,
  editable,
  onSaved,
  onNotFound,
}: {
  readonly approval: ApprovalDetail;
  readonly editable: boolean;
  readonly onSaved: (approval: ApprovalDetail) => void;
  readonly onNotFound: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const format = useApprovalFormat();
  const { saving, save } = useApprovalSave({ approval, onSaved, onNotFound });
  return (
    <>
      {editable ? (
        <PropertyRow
          htmlFor={`${ID}-item`}
          label={
            <RowLabel saving={saving === 'item'}>
              {t('approvals.fields.item')}
            </RowLabel>
          }
        >
          <PropertySelect
            id={`${ID}-item`}
            aria-label={t('approvals.fields.item')}
            options={APPROVAL_ITEMS.map((key) => ({
              value: key,
              label: format.itemName(key),
            }))}
            value={approval.item}
            onChange={(value) => {
              if (value && value !== approval.item) void save('item', value);
            }}
          />
        </PropertyRow>
      ) : (
        <PropertyRow label={t('approvals.fields.item')}>
          {format.itemName(approval.item)}
        </PropertyRow>
      )}
      {approval.amount ? (
        <PropertyRow label={t('approvals.fields.amount')}>
          <span className='tabular-nums'>{format.amount(approval.amount)}</span>
        </PropertyRow>
      ) : null}
      {/* Nobody yet on a draft: it goes to its approvers once submitted. */}
      {approval.approvers.length ? (
        <PropertyRow label={t('approvals.fields.approver')}>
          <ApproversValue approval={approval} />
        </PropertyRow>
      ) : null}
    </>
  );
}
