import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useRef, useState } from 'react';

import { RouteDialog } from '#components/route-dialog';

import { DiscardDialog } from '../tickets/discard-dialog.js';
import { useDiscardGuard } from '../tickets/use-discard-guard.js';
import { RuleFooter, RuleForm } from './rule-form.js';

const FORM_ID = 'channel-notification-new-form';

/**
 * Route `/settings/channel-notifications/new`: a new rule in a dialog over the list. The event (a new ticket, an SLA
 * breach, or a ticket nobody has taken after the minutes it names), a connection that can post (a Discord bot with notifications on, or a Discord webhook), and for a bot the
 * channel, from the servers it is in.
 */
export default function NewChannelNotificationPage(): ReactElement {
  const { t } = useTranslation();
  const [submitting, setSubmitting] = useState(false);
  const [ready, setReady] = useState(false);
  const submittingRef = useRef(false);
  const dirtyRef = useRef(false);
  const guard = useDiscardGuard(() => !submittingRef.current, dirtyRef);
  return (
    <RouteDialog
      title={t('channelNotifications.newTitle')}
      className='sm:max-w-md'
      beforeClose={guard.beforeClose}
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
        onSubmittingChange={(value) => {
          submittingRef.current = value;
          setSubmitting(value);
        }}
        onDirtyChange={(dirty) => {
          dirtyRef.current = dirty;
        }}
      />
      <DiscardDialog
        {...guard.dialog}
        title={t('supportEdit.discardTitle')}
        description={t('supportEdit.discardDescription')}
      />
    </RouteDialog>
  );
}
