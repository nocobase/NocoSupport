import { useTranslation } from '@nocobase/i18n/client';
import { useMemo } from 'react';

import type { PropertyFieldLabels } from '#components/property-fields';

/** The words `property-fields` shows itself, from the application's copy; `{label}` and `{name}` it fills in. */
export function usePropertyLabels(): PropertyFieldLabels {
  const { t } = useTranslation();
  return useMemo(
    () => ({
      saving: t('actions.saving'),
      createNamed: t('support.property.createNamed'),
      noOptions: t('support.property.noOptions'),
      search: t('support.property.search'),
      copy: t('support.property.copy'),
      copied: t('support.copied'),
      edit: t('support.property.edit'),
      open: t('support.property.open'),
      empty: t('support.none'),
      loadFailed: t('support.error.requestFailed'),
      retry: t('status.retry'),
    }),
    [t],
  );
}
