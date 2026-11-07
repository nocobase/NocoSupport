import { useApiClient, useToaster } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useId, useState } from 'react';

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '#components/ui/card';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#components/ui/select';
import { useListData } from '#hooks/use-list-data';

import { changedRecord } from '../errors.js';
import { PRIORITIES, TICKET_IMPACTS } from '../values.js';

interface ImpactSetting {
  readonly values: Readonly<Record<string, string>>;
  readonly version: number;
}

/**
 * The priority a ticket starts with by the impact its customer chose, for the two channels that ask for one: the portal's
 * form, and the customer API when a ticket carries `impact`. One setting for both, so it sits on the channels page beside
 * them rather than inside either. The customer says how far the problem reaches, the administrators decide what that
 * means for the queue. It belongs to the workflow settings item, as the portal's switch does; each change saves at once.
 */
export function ImpactPriorityCard(): ReactElement | null {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const id = useId();
  const [saving, setSaving] = useState(false);
  const editable = useCan({
    resource: { type: 'settings', id: 'support.workflows' },
    action: 'update',
  }).can;
  const request = useListData<{ data: ImpactSetting }>(
    'supportSettings/portalImpact',
  );
  const setting = request.data?.data;
  const items = PRIORITIES.map((value) => ({
    value,
    label: t(`services.priority.${value}`),
  }));
  if (!setting) return null;

  async function save(impact: string, priority: string): Promise<void> {
    if (!setting) return;
    setSaving(true);
    try {
      await api.request({
        path: 'supportSettings/portalImpact',
        method: 'PUT',
        json: {
          version: setting.version,
          values: { ...setting.values, [impact]: priority },
        },
      });
    } catch (error: unknown) {
      toaster.show({
        type: 'error',
        title: changedRecord(error)
          ? t('workflowPresets.portalImpact.changed')
          : t('workflowPresets.portalImpact.failed'),
      });
    } finally {
      setSaving(false);
      request.reload();
    }
  }

  return (
    <Card data-setting='impactPriority'>
      <CardHeader>
        <CardTitle>
          <h2>{t('workflowPresets.portalImpact.title')}</h2>
        </CardTitle>
        <CardDescription>
          {t('workflowPresets.portalImpact.description')}
        </CardDescription>
      </CardHeader>
      <CardContent className='flex flex-col divide-y'>
        {/* Not sure first, as the customer's form lists it. */}
        {(['unsure', ...TICKET_IMPACTS] as const).map((impact) => {
          const labelId = `${id}-${impact}`;
          return (
            <div
              key={impact}
              className='flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0'
            >
              <span id={labelId} className='text-sm'>
                {impact === 'unsure'
                  ? t('portal.new.impactNone')
                  : t(`tickets.impact.${impact}`)}
              </span>
              <Select
                items={items}
                value={setting.values[impact]}
                disabled={saving || !editable}
                onValueChange={(value: string | null) => {
                  if (value) void save(impact, value);
                }}
              >
                <SelectTrigger aria-labelledby={labelId} className='w-32'>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {items.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
