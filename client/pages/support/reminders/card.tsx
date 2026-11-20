import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useCallback } from 'react';
import { Link, Outlet } from 'react-router';

import { Button } from '#components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '#components/ui/card';
import { Skeleton } from '#components/ui/skeleton';
import { useListData } from '#hooks/use-list-data';

import { LoadError } from '../load-error.js';
import { type Preset, presetTitleKey } from '../workflows/presets-model.js';

// The automatic reminders, the Reminder rules tab of Notifications (`page.tsx`): when the team is reminded, so they
// sit between each colleague's own choices and the record of what was sent rather than among the workflows. They say
// how long ahead and carry no switch: whether a person receives a reminder is that person's choice (My notifications),
// and the SLA reminders, which follow each service's own targets, have nothing to set here. Each other preset is set
// where it acts: auto-assignment on the assignment rules page, waiting for the customer and reopening on the ticket
// workflow's diagram, the priority by impact on the channels page. They all belong to the workflow settings item,
// which the server checks.

const REMINDER_KEYS = ['serviceExpiring', 'taskDueSoon'] as const;

/**
 * The reminders card, with Edit opening the reminder settings over the page (its child route `edit`, which
 * reads `reload` from this outlet's context).
 */
export function RemindersSection(): ReactElement {
  const { t } = useTranslation();
  const request = useListData<{ data: Preset[] }>('workflows/presets', {
    keepPreviousData: true,
  });
  const { reload } = request;
  const presets = request.data?.data.filter((preset) =>
    (REMINDER_KEYS as readonly string[]).includes(preset.key),
  );

  return (
    <>
      {/* A failed refresh keeps the values it could not refresh, so it has to say so. */}
      {request.error ? (
        <LoadError error={request.error} onRetry={reload} />
      ) : null}
      {presets ? (
        <>
          {presets.every((preset) => !preset.can.update) ? (
            <p className='text-sm text-muted-foreground'>
              {t('workflowPresets.readOnly')}
            </p>
          ) : null}
          <RemindersCard presets={presets} />
        </>
      ) : request.error ? null : (
        <Skeleton className='h-48 w-full rounded-xl' />
      )}
      <Outlet context={{ reload }} />
    </>
  );
}

/** A reminder's current values in words (design §11.2). */
function useSummary(): (preset: Preset) => string {
  const { t } = useTranslation();
  return useCallback(
    (preset: Preset) => {
      const value = (key: string) => preset.summary[key];
      // "1 day" / "3 days" in English (C2); the Chinese copy uses the bare numbers.
      const days = (key: string) =>
        t('services.duration.days', { count: Number(value(key) ?? 0) });
      const hours = (key: string) =>
        t('services.duration.hours', { count: Number(value(key) ?? 0) });
      switch (preset.key) {
        case 'serviceExpiring':
          return t('workflowPresets.reminders.serviceSummary', {
            days: value('serviceExpiringDays'),
            daysText: days('serviceExpiringDays'),
          });
        case 'taskDueSoon':
          return t('workflowPresets.reminders.taskSummary', {
            hours: value('taskDueSoonHours'),
            hoursText: hours('taskDueSoonHours'),
          });
        default:
          return '';
      }
    },
    [t],
  );
}

/** The reminders in rows, each with how long ahead it is sent. */
function RemindersCard({
  presets,
}: {
  readonly presets: readonly Preset[];
}): ReactElement {
  const { t } = useTranslation();
  const summary = useSummary();
  const rows = REMINDER_KEYS.map((key) =>
    presets.find((preset) => preset.key === key),
  ).filter((preset): preset is Preset => preset !== undefined);
  return (
    <Card data-preset='reminders'>
      <CardHeader>
        <CardTitle>
          <h2>{t('workflowPresets.reminders.title')}</h2>
        </CardTitle>
        <CardDescription>
          {t('workflowPresets.reminders.description')}
        </CardDescription>
      </CardHeader>
      <CardContent className='flex flex-col divide-y'>
        {rows.map((preset) => (
          <div
            key={preset.key}
            className='flex flex-col gap-0.5 py-3 first:pt-0 last:pb-0'
          >
            <h3 className='text-sm font-medium'>
              {t(presetTitleKey(preset.key))}
            </h3>
            <p className='text-sm'>{summary(preset)}</p>
          </div>
        ))}
      </CardContent>
      <CardFooter>
        <Button
          variant='outline'
          size='sm'
          nativeButton={false}
          render={<Link to='edit' />}
        >
          {t('workflowPresets.edit')}
        </Button>
      </CardFooter>
    </Card>
  );
}
