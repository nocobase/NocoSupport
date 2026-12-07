import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useRef, useState } from 'react';
import { useParams } from 'react-router';

import { RouteDialog } from '#components/route-dialog';
import { Spinner } from '#components/ui/spinner';
import { useListData } from '#hooks/use-list-data';

import { statusOf } from '../errors.js';
import { LoadError } from '../load-error.js';
import { DiscardDialog } from '../tickets/discard-dialog.js';
import { useDiscardGuard } from '../tickets/use-discard-guard.js';
import { RuleFooter, RuleForm } from './rule-form.js';
import { RULES_PATH, type ChannelNotificationRule } from './types.js';

const FORM_ID = 'channel-notification-edit-form';

/**
 * Route `/settings/channel-notifications/:ruleId/edit`: a rule changed in the add dialog's form over the list. Its
 * event, its minutes, its connection and, for a bot, its channel start as they are. A rule deleted meanwhile, on
 * opening or on saving, shows as gone with only Close.
 */
export default function EditChannelNotificationPage(): ReactElement {
  const { t } = useTranslation();
  const { ruleId = '' } = useParams();
  const request = useListData<{ data: ChannelNotificationRule }>(
    `${RULES_PATH}/${encodeURIComponent(ruleId)}`,
  );
  const [submitting, setSubmitting] = useState(false);
  const [ready, setReady] = useState(false);
  const [goneOnSave, setGoneOnSave] = useState(false);
  const submittingRef = useRef(false);
  const dirtyRef = useRef(false);
  const guard = useDiscardGuard(() => !submittingRef.current, dirtyRef);
  const rule = request.data?.data;
  const gone = goneOnSave || statusOf(request.error) === 404;

  let body: ReactElement;
  if (gone || (request.error && !rule))
    body = (
      <LoadError
        error={gone ? undefined : request.error}
        notFound={gone}
        notFoundMessage={t('channelNotifications.gone')}
        onRetry={request.reload}
      />
    );
  else if (!rule)
    body = (
      <div className='flex min-h-24 items-center justify-center'>
        <Spinner aria-label={t('status.loading')} />
      </div>
    );
  else
    body = (
      <RuleForm
        formId={FORM_ID}
        rule={rule}
        onReadyChange={setReady}
        onSubmittingChange={(value) => {
          submittingRef.current = value;
          setSubmitting(value);
        }}
        onDirtyChange={(dirty) => {
          dirtyRef.current = dirty;
        }}
        onGone={() => {
          dirtyRef.current = false;
          setGoneOnSave(true);
        }}
      />
    );

  return (
    <RouteDialog
      title={t('channelNotifications.editTitle')}
      className='sm:max-w-md'
      beforeClose={guard.beforeClose}
      footer={
        <RuleFooter
          formId={FORM_ID}
          submitting={submitting}
          ready={ready && Boolean(rule)}
          gone={gone}
          submitLabel={t('actions.save')}
        />
      }
    >
      {body}
      <DiscardDialog
        {...guard.dialog}
        title={t('supportEdit.discardTitle')}
        description={t('supportEdit.discardDescription')}
      />
    </RouteDialog>
  );
}
