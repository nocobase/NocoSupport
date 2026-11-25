import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';

import { RemindersSection } from './card.js';

/**
 * Route `/settings/reminders`, Reminder rules, a page of System settings' Automation: the automatic reminders, which
 * decide for the whole team who is told what and when. Shown to who may read the workflow settings, the settings item
 * the server checks; the rules are edited on the page itself (`card.tsx`).
 */
export default function ReminderRulesPage(): ReactElement {
  const { t } = useTranslation();
  return (
    <PageContainer>
      <PageHeader
        title={t('navigation.notificationReminders')}
        description={t('workflowPresets.reminders.description')}
      />
      {/* As wide as the settings column, as every settings page's cards are. */}
      <div className='flex flex-col gap-6'>
        <RemindersSection />
      </div>
    </PageContainer>
  );
}
