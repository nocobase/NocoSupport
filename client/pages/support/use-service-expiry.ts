import { useTranslation } from '@nocobase/i18n/client';
import { useCallback } from 'react';

/** Whole days from today (the browser's calendar day) to `day`, a `YYYY-MM-DD` date. */
function daysUntil(day: string, now = new Date()): number {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((Date.UTC(y, m - 1, d) - today) / 86_400_000);
}

/** How long a service about to end has left, in words. */
export function useServiceExpiry(): (endsAt: string) => string {
  const { t } = useTranslation();
  return useCallback(
    (endsAt) => {
      const days = Math.max(0, daysUntil(endsAt));
      return days === 0
        ? t('companies.card.service.expiresToday')
        : t('companies.card.service.expiresIn', { count: days });
    },
    [t],
  );
}
