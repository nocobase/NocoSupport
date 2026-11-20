import type { ReactElement } from 'react';

import { SettingsModulePage } from '../../settings/settings-module-page.js';
import { RemindersSection } from './card.js';

/**
 * Route `/settings/reminders`, the Reminder rules tab of System settings' Notifications: the automatic reminders,
 * which decide for the whole team who is told what and when, between each colleague's own choices (My notifications)
 * and the record of what was sent (Delivery log). Shown to who may read the workflow settings, the settings item the
 * server checks; the rules are edited on the page itself (`card.tsx`).
 */
export default function ReminderRulesPage(): ReactElement {
  return (
    // A view of the Notifications module: the module's title above its tabs. What this view is for is said once, on
    // its card, not under the title, where it would read as the whole module's.
    <SettingsModulePage>
      {/* A short form reads best at a column's width, as My notifications beside it does. */}
      <div className='flex max-w-3xl flex-col gap-6'>
        <RemindersSection />
      </div>
    </SettingsModulePage>
  );
}
