import { useApiClient, useToaster } from '@nocobase/app-client';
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

import { changedRecord } from '../errors.js';
import { PRIORITIES, TICKET_IMPACTS } from '../values.js';
import type { Preset } from './presets-model.js';

/**
 * The priority a ticket submitted in the portal starts with, by the impact the customer chose: the customer says how far
 * the problem reaches, the administrators decide what that means for the queue. Each change saves at once.
 */
export function PortalImpactCard({
  preset,
  onSaved,
}: {
  readonly preset: Preset;
  /** Reads the overview again, for the new version and values. */
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const id = useId();
  const [saving, setSaving] = useState(false);
  const { values, version } =
    preset.source.kind === 'setting'
      ? preset.source
      : { values: {} as Readonly<Record<string, unknown>>, version: 0 };
  const items = PRIORITIES.map((value) => ({
    value,
    label: t(`services.priority.${value}`),
  }));

  async function save(impact: string, priority: string): Promise<void> {
    setSaving(true);
    try {
      await api.request({
        path: 'supportSettings/portalImpact',
        method: 'PUT',
        json: { version, values: { ...values, [impact]: priority } },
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
      onSaved();
    }
  }

  return (
    <Card data-preset='portalImpact'>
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
                value={values[impact] as string | undefined}
                disabled={saving || !preset.can.update}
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
