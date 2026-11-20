import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { SettingsModulePage } from '../../settings/settings-module-page.js';
import { RemindersSection } from './card.js';

/**
 * Route `/settings/reminders`, the Reminder rules tab of System settings' Notifications: the automatic reminders,
 * which decide for the whole team who is told what and when, between each colleague's own choices (My notifications)
 * and the record of what was sent (Delivery log). Shown to who may read the workflow settings, the settings item the
 * server checks; Edit opens the reminder settings over the page (child route `edit`).
 */
export default function ReminderRulesPage(): ReactElement {
  const { t } = useTranslation();
  return (
    // A view of the Notifications module: the module's title above its tabs, this view's own sentence under it.
    <SettingsModulePage
      description={t('workflowPresets.reminders.pageDescription')}
    >
      {/* A list of switches reads best at a column's width, as My notifications beside it does. */}
      <div className='flex max-w-3xl flex-col gap-6'>
        <RemindersSection />
      </div>
    </SettingsModulePage>
  );
}
