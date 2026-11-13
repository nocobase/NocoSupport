import { useTranslation } from '@nocobase/i18n/client';

import { useListData } from '#hooks/use-list-data';

/**
 * The group or chat a group ticket came from, by the name the channel gives it, or that the group was removed; null
 * until the ticket's thread is read, or where the ticket came by no group (`active` false).
 */
export function useImGroupPlace(
  ticketId: string,
  active = true,
): string | null {
  const { t } = useTranslation();
  const request = useListData<{
    data: { group: { name: string | null } | null };
  }>(`tickets/${encodeURIComponent(ticketId)}/imThread`, { active });
  const data = active ? request.data?.data : undefined;
  // Once read, a ticket with no thread lost it when its group was removed: removing one forgets its threads.
  return data
    ? data.group
      ? (data.group.name ?? t('imChannel.unnamed'))
      : t('imChannel.groupRemoved')
    : null;
}
