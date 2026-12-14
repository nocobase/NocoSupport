import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useState } from 'react';
import { useParams } from 'react-router';

import { RouteDialog } from '#components/route-dialog';
import { Spinner } from '#components/ui/spinner';
import { useListData } from '#hooks/use-list-data';

import { statusOf } from '../errors.js';
import { LoadError } from '../load-error.js';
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
        onSubmittingChange={setSubmitting}
        onGone={() => setGoneOnSave(true)}
      />
    );

  return (
    // Leaving with a change asks first, by every way out: the dialog's own question, from the form's values.
    <RouteDialog
      title={t('channelNotifications.editTitle')}
      className='sm:max-w-md'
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
    </RouteDialog>
  );
}
