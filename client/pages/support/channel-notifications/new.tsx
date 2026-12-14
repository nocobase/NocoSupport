import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useState } from 'react';

import { RouteDialog } from '#components/route-dialog';

import { RuleFooter, RuleForm } from './rule-form.js';

const FORM_ID = 'channel-notification-new-form';

/**
 * Route `/settings/channel-notifications/new`: a new rule in a dialog over the list. The event (a new ticket, an SLA
 * breach, or a ticket nobody has taken after the minutes it names), a connection that can post (a Discord, Feishu or
 * Slack bot with notifications on), and the channel or group it posts in.
 */
export default function NewChannelNotificationPage(): ReactElement {
  const { t } = useTranslation();
  const [submitting, setSubmitting] = useState(false);
  const [ready, setReady] = useState(false);
  return (
    // Leaving with a choice changed asks first, by every way out: the dialog's own question, from the form's values.
    <RouteDialog
      title={t('channelNotifications.newTitle')}
      className='sm:max-w-md'
      footer={
        <RuleFooter
          formId={FORM_ID}
          submitting={submitting}
          ready={ready}
          submitLabel={t('actions.create')}
        />
      }
    >
      <RuleForm
        formId={FORM_ID}
        onReadyChange={setReady}
        onSubmittingChange={setSubmitting}
      />
    </RouteDialog>
  );
}
