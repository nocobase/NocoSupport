import { useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useCallback } from 'react';

import {
  fetchNotificationLogs,
  NotificationLogsView,
} from '#extensions/nocobase-notification-logs-ui/index';

import { statusOf } from '../support/errors.js';
import { RemindersSection } from '../support/reminders/card.js';
import { SettingsModulePage } from './settings-module-page.js';

/**
 * Route `/settings/notification-logs`, the Reminders and delivery log tab of Notifications: the automatic reminders, which decide who is told what and
 * when, above the record of what was sent. The reminders show to who may read the workflow settings, their settings
 * item; Edit opens them over the page (child route `reminders`). The logs are the UI Library's notification logs
 * block (inbox design §10), for each notification's deliveries and provider attempts (message bodies and recipients
 * are redacted by the API), behind the page grant `notification.logs` / `access` that `/api/notifications/logs`
 * checks. The block shows a failure's `message`; this page hands it translated words instead of the server's.
 */
export default function NotificationLogsPage(): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const reminders = useCan({
    resource: { type: 'settings', id: 'support.workflows' },
    action: 'read',
  });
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
    // A view of the Notifications module: the module's title above its tabs, this view's own sentence under it.
    <SettingsModulePage description={t('supportNotificationLogs.description')}>
      {reminders.can ? <RemindersSection /> : null}
      <NotificationLogsView loadLogs={loadLogs} embedded />
    </SettingsModulePage>
  );
}
