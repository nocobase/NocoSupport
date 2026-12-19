import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useState } from 'react';

import { StatusBadge } from '#components/status-badge';
import { Field, FieldDescription, FieldLabel } from '#components/ui/field';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#components/ui/select';

import { feishuSteps } from '../setup-guides.js';
import type { FeishuApp } from './types.js';

import { ConnectionForm } from '../im-channel/connection-form.js';
import {
  ImChannelSettingsPage,
  type ConnectionProps,
  type ChannelSettingsProps,
} from '../im-channel/settings-page.js';

export default function FeishuPage(
  props: ChannelSettingsProps = {},
): ReactElement {
  const { t } = useTranslation();
  return (
    <ImChannelSettingsPage<FeishuApp>
      {...props}
      channel='feishu'
      steps={(app) => feishuSteps(t, app.domain)}
      formKey={(app) => app.appId ?? 'new'}
      form={AppForm}
    />
  );
}

function AppForm(props: ConnectionProps<FeishuApp>): ReactElement {
  const { t } = useTranslation();
  const { app, editable } = props;
  const [domain, setDomain] = useState(app.domain);
  return (
    <ConnectionForm
      {...props}
      badge={
        app.demo ? (
          <StatusBadge size='sm' tone='info'>
            {t('feishu.demo')}
          </StatusBadge>
        ) : null
      }
      summary={app.botName ? t('feishu.bot', { name: app.botName }) : null}
      refreshConnecting
      extraValues={{ domain }}
      beforeFields={
        app.demo ? (
          <FieldDescription>{t('feishu.demoHint')}</FieldDescription>
        ) : null
      }
      fields={[
        {
          name: 'appId',
          label: t('feishu.appId'),
          initial: app.appId,
          required: t('feishu.appIdRequired'),
        },
        {
          name: 'appSecret',
          label: t('feishu.appSecret'),
          required: t('feishu.appSecretRequired'),
          secretPlaceholder: t('feishu.appSecretSaved'),
        },
      ]}
    >
      {' '}
      <Field>
        <FieldLabel>{t('feishu.domain')}</FieldLabel>
        <Select
          value={domain}
          disabled={!editable}
          items={{
            feishu: t('feishu.domains.feishu'),
            lark: t('feishu.domains.lark'),
          }}
          onValueChange={(value) => {
            if (value === 'feishu' || value === 'lark') setDomain(value);
          }}
        >
          <SelectTrigger aria-label={t('feishu.domain')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value='feishu'>{t('feishu.domains.feishu')}</SelectItem>
            <SelectItem value='lark'>{t('feishu.domains.lark')}</SelectItem>
          </SelectContent>
        </Select>
      </Field>
    </ConnectionForm>
  );
}
