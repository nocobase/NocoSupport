import { useApiClient, useToaster } from '@nocobase/app-client';
import { useApprovalApi } from '@nocobase/app-plugin-approvals/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useState } from 'react';

import { statusOf } from '../errors.js';
import type { ApprovalDetail } from './types.js';

/** Reads an approval as its page shows it. */
export async function readApproval(
  api: ReturnType<typeof useApiClient>,
  id: string,
): Promise<ApprovalDetail> {
  const { data } = await api.request<{ data: ApprovalDetail }>({
    path: `approvals/${encodeURIComponent(id)}`,
  });
  return data;
}

/**
 * Saves one value of an approval in place, through the approvals plugin, then reads the approval again. The plugin
 * keeps no version of a draft: only its applicant may change it. Resolves `false` when the value was refused, which
 * keeps it in editing.
 */
export function useApprovalSave({
  approval,
  onSaved,
  onNotFound,
}: {
  readonly approval: ApprovalDetail;
  readonly onSaved: (approval: ApprovalDetail) => void;
  readonly onNotFound: () => void;
}): {
  readonly saving: string | null;
  readonly save: (field: string, value: unknown) => Promise<boolean>;
} {
  const { t } = useTranslation();
  const api = useApiClient();
  const approvals = useApprovalApi();
  const toaster = useToaster();
  const [saving, setSaving] = useState<string | null>(null);
  async function save(field: string, value: unknown): Promise<boolean> {
    setSaving(field);
    try {
      await approvals.updateDocument(approval.id, { [field]: value });
      onSaved(await readApproval(api, approval.id));
      return true;
    } catch (error: unknown) {
      const status = statusOf(error);
      if (status === 404) onNotFound();
      else
        toaster.show({
          type: 'error',
          title:
            status === 401
              ? t('status.sessionExpired')
              : status === 403
                ? t('support.saveError.forbidden')
                : t('support.saveError.failed'),
        });
      return false;
    } finally {
      setSaving(null);
    }
  }
  return { saving, save };
}
