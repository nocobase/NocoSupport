import { useApiClient } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useCallback } from 'react';

import {
  fetchNotificationLogs,
  NotificationLogsView,
} from '#extensions/nocobase-notification-logs-ui/index';

import { statusOf } from '../support/errors.js';
import { SettingsModulePage } from './settings-module-page.js';

/**
 * Route `/settings/notification-logs`, the Delivery log tab of System settings' Notifications: the UI Library's
 * notification logs block (inbox design §10), for each notification's deliveries and provider attempts (message bodies
 * and recipients are redacted by the API), behind the page grant `notification.logs` / `access` that
 * `/api/notifications/logs` checks. The block shows a failure's `message`; this page hands it translated words instead
 * of the server's.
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
    // A view of the Notifications module: the module's title above its tabs, the block's own heading under them.
    <SettingsModulePage>
      <NotificationLogsView loadLogs={loadLogs} embedded />
    </SettingsModulePage>
  );
}
