import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useCallback, useId, useState } from 'react';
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

import { ConfirmSwitch } from '../confirm-switch.js';
import { LoadError } from '../load-error.js';
import {
  type Preset,
  type PresetKey,
  presetTitleKey,
  usePresetSwitch,
} from '../workflows/presets-model.js';
import { UnknownLine } from '../workflows/unknown-line.js';

// The automatic reminders on the Notifications page: they decide who is told what and when, so they sit beside the
// record of what was sent rather than among the workflows. Each other preset is set where it acts: auto-assignment on
// the assignment rules page, waiting for the customer and reopening on the ticket workflow's diagram, the priority by
// impact on the channels page. They all belong to the workflow settings item, which the server checks.

const REMINDER_KEYS = [
  'serviceExpiring',
  'slaReminders',
  'taskDueSoon',
] as const;

/** The consequence of turning a reminder off, said before it happens (I2). */
const OFF_CONFIRM: Readonly<Partial<Record<PresetKey, string>>> = {
  slaReminders: 'workflowPresets.reminders.slaOffConfirm',
  taskDueSoon: 'workflowPresets.reminders.taskOffConfirm',
};

/** A heading to move focus to when the switch beside it turns into text (a 403). */
function focusHeading(key: PresetKey): void {
  requestAnimationFrame(() =>
    document
      .querySelector<HTMLElement>(`[data-preset-heading="${key}"]`)
      ?.focus(),
  );
}

/**
 * The reminders card, with Edit opening the reminder settings over the page (its child route `reminders`, which
 * reads `reload` from this outlet's context).
 */
export function RemindersSection(): ReactElement {
  const { t } = useTranslation();
  const request = useListData<{ data: Preset[] }>('workflows/presets', {
    keepPreviousData: true,
  });
  const { reload } = request;
  // A switch save refused with 403: the permission is gone, so the card turns read-only until the next visit.
  const [denied, setDenied] = useState(false);
  const forbidden = useCallback((key: PresetKey) => {
    setDenied(true);
    focusHeading(key);
  }, []);
  const { save, unknown } = usePresetSwitch(reload, forbidden);
  const presets = (
    denied
      ? request.data?.data.map((preset) => ({
          ...preset,
          can: { ...preset.can, update: false },
        }))
      : request.data?.data
  )?.filter((preset) =>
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
          <RemindersCard presets={presets} unknown={unknown} onSave={save} />
        </>
      ) : request.error ? null : (
        <Skeleton className='h-64 w-full rounded-xl' />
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
        case 'slaReminders':
          return t('workflowPresets.reminders.slaSummary');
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

type Save = (preset: Preset, wish: boolean) => Promise<void>;

/** One reminder's switch, or nothing without one; read-only as text. */
function PresetSwitch({
  preset,
  labelledBy,
  describedBy,
  onSave,
}: {
  readonly preset: Preset;
  readonly labelledBy: string;
  readonly describedBy: string;
  readonly onSave: Save;
}): ReactElement | null {
  const { t } = useTranslation();
  if (preset.enabled === null) return null;
  const confirm = OFF_CONFIRM[preset.key];
  const name = t(presetTitleKey(preset.key));
  return (
    <ConfirmSwitch
      checked={preset.enabled}
      editable={preset.can.update}
      labelledBy={labelledBy}
      describedBy={describedBy}
      confirmOff={
        confirm
          ? {
              title: t('workflowPresets.offTitle', { preset: name }),
              description: t(confirm),
              action: t('workflowPresets.offButton'),
            }
          : undefined
      }
      onChange={(next) => onSave(preset, next)}
    />
  );
}

function SummaryLine({
  preset,
  id,
}: {
  readonly preset: Preset;
  readonly id?: string;
}): ReactElement {
  const { t } = useTranslation();
  const summary = useSummary();
  const off = preset.enabled === false;
  return (
    <p id={id} className={off ? 'text-sm text-muted-foreground' : 'text-sm'}>
      {off ? `${t('workflowPresets.offPrefix')} ` : null}
      {summary(preset)}
    </p>
  );
}

/** Three reminders in rows, the two with switches carrying theirs (design §3.2). */
function RemindersCard({
  presets,
  unknown,
  onSave,
}: {
  readonly presets: readonly Preset[];
  readonly unknown: Partial<Record<PresetKey, boolean | undefined>>;
  readonly onSave: Save;
}): ReactElement {
  const { t } = useTranslation();
  const id = useId();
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
        {rows.map((preset) => {
          const titleId = `${id}-${preset.key}-title`;
          const summaryId = `${id}-${preset.key}-summary`;
          return (
            <div
              key={preset.key}
              className='flex flex-col gap-2 py-3 first:pt-0 last:pb-0'
            >
              <div className='flex items-start justify-between gap-4'>
                <div className='flex min-w-0 flex-col gap-0.5'>
                  <h3
                    id={titleId}
                    data-preset-heading={preset.key}
                    tabIndex={-1}
                    className='text-sm font-medium outline-none'
                  >
                    {t(presetTitleKey(preset.key))}
                  </h3>
                  <SummaryLine preset={preset} id={summaryId} />
                </div>
                <PresetSwitch
                  preset={preset}
                  labelledBy={titleId}
                  describedBy={summaryId}
                  onSave={onSave}
                />
              </div>
              <UnknownLine preset={preset} unknown={unknown} onSave={onSave} />
            </div>
          );
        })}
      </CardContent>
      <CardFooter>
        <Button
          variant='outline'
          size='sm'
          nativeButton={false}
          render={<Link to='reminders' />}
        >
          {t('workflowPresets.edit')}
        </Button>
      </CardFooter>
    </Card>
  );
}
