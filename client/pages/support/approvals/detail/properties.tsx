import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { PropertyRow, PropertySelect } from '#components/property-fields';
import { useListData } from '#hooks/use-list-data';

import { RowError, RowLabel } from '../../inline-fields.js';
import { withPersonMarks } from '../../option-marks.js';
import type { Named } from '../../types.js';
import { useInlineSave } from '../../use-inline-save.js';
import { useApprovalFormat } from '../format.js';
import {
  type ApprovalDetail,
  type ApprovalItem,
  soleApprover,
} from '../types.js';
import { ApproverValue } from './parts.js';

const ID = 'approval-properties';

/**
 * An approval's item and approver in its side column, edited in place while its applicant may still change it (a draft,
 * or one withdrawn), as a task's owner is: one PATCH with the version read. The approver is offered from the item's
 * approvers setting when it names any, else from everyone who may decide; Not set goes back to the setting.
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
  const { saving, errors, denied, save } = useInlineSave<ApprovalDetail>({
    path: `approvals/${encodeURIComponent(approval.id)}`,
    record: approval,
    onSaved,
    onNotFound,
    fieldMessage: (field, reason) =>
      field === 'itemId' || reason?.startsWith('ITEM')
        ? t('approvals.form.itemDisabled')
        : reason === 'APPROVER_IS_APPLICANT'
          ? t('approvals.form.approverSelf')
          : t('approvals.form.approverInvalid'),
  });
  const canEdit = editable && !denied;
  const configured = approval.approverChoices?.approvers ?? [];
  const items = useListData<{ data: ApprovalItem[] }>('approvalItems', {
    active: canEdit,
  });
  // With no setting for the item, anyone who may decide (the applicant left out by the server).
  const everyoneWanted = canEdit && configured.length === 0;
  const everyone = useListData<{ data: Named[] }>('approvalApprovers', {
    active: everyoneWanted,
  });
  // An inactive read counts as loading: only the list asked for spins the label.
  const approversLoading = everyoneWanted && everyone.loading;

  if (!canEdit)
    return (
      <>
        <PropertyRow label={t('approvals.fields.item')}>
          {format.itemName(approval.item)}
        </PropertyRow>
        <PropertyRow label={t('approvals.fields.approver')}>
          <ApproverValue approval={approval} />
        </PropertyRow>
      </>
    );

  const itemOptions = (items.data?.data ?? [])
    .filter((item) => item.enabled || item.id === approval.item?.id)
    .map((item) => ({ value: item.id, label: format.itemName(item) }));
  if (approval.item && !itemOptions.some((o) => o.value === approval.item?.id))
    itemOptions.push({
      value: approval.item.id,
      label: format.itemName(approval.item),
    });
  const people = configured.length ? configured : (everyone.data?.data ?? []);
  // A hand-picked approver, or the one the setting gives now (settled again at submission).
  const shown =
    approval.approverSource === 'manual' && approval.approver
      ? approval.approver
      : soleApprover(approval.approverChoices);
  const approverOptions = people.map((person) => ({
    value: person.id,
    label: person.name,
  }));
  if (shown && !approverOptions.some((o) => o.value === shown.id))
    approverOptions.push({ value: shown.id, label: shown.name });

  return (
    <>
      <PropertyRow
        htmlFor={`${ID}-item`}
        label={
          <RowLabel saving={saving === 'itemId' || items.loading}>
            {t('approvals.fields.item')}
          </RowLabel>
        }
      >
        <PropertySelect
          id={`${ID}-item`}
          aria-label={t('approvals.fields.item')}
          options={itemOptions}
          value={approval.item?.id ?? null}
          onChange={(value) => {
            if (value && value !== approval.item?.id)
              void save('itemId', value);
          }}
        />
        <RowError message={errors.itemId} />
      </PropertyRow>
      <PropertyRow
        htmlFor={`${ID}-approver`}
        label={
          <RowLabel saving={saving === 'approverId' || approversLoading}>
            {t('approvals.fields.approver')}
          </RowLabel>
        }
      >
        <PropertySelect
          id={`${ID}-approver`}
          aria-label={t('approvals.fields.approver')}
          options={withPersonMarks(approverOptions)}
          value={shown?.id ?? null}
          noneLabel={t('support.none')}
          onChange={(value) => {
            // Not set hands it back to the setting; a person is kept as picked.
            if (value === (shown?.id ?? null)) return;
            void save('approverId', value);
          }}
        />
        <RowError message={errors.approverId} />
      </PropertyRow>
    </>
  );
}
