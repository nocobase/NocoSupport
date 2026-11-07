import { useApiClient, useToaster } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useState } from 'react';
import { useHref } from 'react-router';

import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '#components/ui/field';
import { Switch } from '#components/ui/switch';
import { useListData } from '#hooks/use-list-data';

import { SecretField } from '../api-clients/secret-field.js';
import { statusOf } from '../errors.js';
import { LoadError } from '../load-error.js';
import { FormSkeleton } from '../skeletons.js';

interface Setting {
  readonly version: number;
  readonly values: { readonly enabled: boolean };
}

/** Route `/settings/help-center`: whether what the Public space holds is open to anyone. */
export default function HelpCenterSettingsPage(): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const can = useCan({
    resource: { type: 'settings', id: 'support.helpCenter' },
    action: 'update',
  });
  const href = useHref('/help');
  const setting = useListData<{ data: Setting }>('supportSettings/helpCenter');
  const [error, setError] = useState<string>();
  const current = setting.data?.data;

  async function turn(enabled: boolean): Promise<void> {
    if (!current) return;
    setError(undefined);
    try {
      await api.request({
        path: 'supportSettings/helpCenter',
        method: 'PUT',
        json: { version: current.version, values: { enabled } },
      });
      toaster.show({ type: 'success', title: t('helpCenter.saved') });
    } catch (failure: unknown) {
      setError(
        statusOf(failure) === 409
          ? t('helpCenter.changed')
          : statusOf(failure) === 403
            ? t('support.saveError.forbidden')
            : t('supportEdit.saveFailed'),
      );
    } finally {
      setting.reload();
    }
  }

  return (
    <PageContainer>
      <PageHeader
        title={t('helpCenter.title')}
        description={t('helpCenter.description')}
      />
      {setting.error ? (
        <LoadError error={setting.error} onRetry={setting.reload} />
      ) : current ? (
        <div className='flex max-w-xl flex-col gap-6'>
          <Field orientation='horizontal'>
            <Switch
              id='help-center-enabled'
              disabled={!can.can}
              checked={current.values.enabled}
              onCheckedChange={(checked) => void turn(checked)}
            />
            <div className='flex flex-col gap-1'>
              <FieldLabel htmlFor='help-center-enabled'>
                {t('helpCenter.enabled')}
              </FieldLabel>
              <FieldDescription>{t('helpCenter.enabledHint')}</FieldDescription>
            </div>
          </Field>
          {error ? <FieldError errors={[{ message: error }]} /> : null}
          <Field>
            <FieldLabel>{t('helpCenter.address')}</FieldLabel>
            <SecretField
              value={`${window.location.origin}${href}`}
              label={t('helpCenter.address')}
            />
          </Field>
        </div>
      ) : (
        <FormSkeleton />
      )}
    </PageContainer>
  );
}
