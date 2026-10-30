import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useCallback } from 'react';

import {
  fetchNotificationLogs,
  NotificationLogsView,
} from '#extensions/nocobase-notification-logs-ui/index';
import { PageContainer } from '#components/page-container';

import { statusOf } from '../support/errors.js';

/**
 * Route `/settings/notification-logs` (inbox design §10): the UI Library's notification logs block, as shipped, for
 * administrators to see each notification's deliveries and provider attempts (message bodies and recipients are
 * redacted by the API). Behind the page grant `notification.logs` / `access`, which `/api/notifications/logs` checks.
 * The block shows a failure's `message`; this page hands it translated words instead of the server's.
 */
export default function NotificationLogsPage(): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const loadLogs = useCallback(
    async (signal: AbortSignal) => {
      try {
        return await fetchNotificationLogs(api, signal);
      } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') throw error;
        const status = statusOf(error);
        throw new Error(
          status === 401
            ? t('supportNotificationLogs.sessionExpired')
            : status === 403
              ? t('supportNotificationLogs.forbidden')
              : t('supportNotificationLogs.loadFailed'),
          { cause: error },
        );
      }
    },
    [api, t],
  );
  return (
    <PageContainer>
      <NotificationLogsView loadLogs={loadLogs} />
    </PageContainer>
  );
}
