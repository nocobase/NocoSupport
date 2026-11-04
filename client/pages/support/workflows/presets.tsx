import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import {
  type ReactElement,
  type ReactNode,
  useCallback,
  useId,
  useState,
} from 'react';
import { Link, Outlet, useLocation, useResolvedPath } from 'react-router';

import { Button } from '#components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '#components/ui/card';
import { Skeleton } from '#components/ui/skeleton';
import { useListData } from '#hooks/use-list-data';

import { ConfirmSwitch } from '../confirm-switch.js';
import { UnknownLine } from './unknown-line.js';
import { LoadError } from '../load-error.js';
import { PortalImpactCard } from './portal-impact-card.js';
import {
  type Preset,
  type PresetKey,
  presetTitleKey,
  usePresetSwitch,
} from './presets-model.js';

/** Where each preset's Edit parameters goes on the ticket workflow's page (design §3.2). */
const ANCHOR: Readonly<Partial<Record<PresetKey, string>>> = {
  waitingCustomer: 'waiting-customer',
  taskReturn: 'task-return',
  reopening: 'reopening',
};

/** The consequence of turning a preset off, said before it happens (I2). */
const OFF_CONFIRM: Readonly<Partial<Record<PresetKey, string>>> = {
  autoAssignment: 'workflowPresets.assignment.offConfirm',
  waitingCustomer: 'workflowPresets.waiting.offConfirm',
  taskReturn: 'workflowPresets.taskReturn.offConfirm',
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
 * Tab `presets` of Workflow management (preset workflows design §3): every preset in one place, each with its switch (where it
 * has one), its current values in words, and the way to edit it. The ticket workflow's page opens under this tab
 * (`presets/:lifecycle`) and the reminder settings in a dialog over it (`presets/reminders`).
 */
export default function WorkflowPresetsPage(): ReactElement {
  const { t } = useTranslation();
  const location = useLocation();
  const own = useResolvedPath('.').pathname.replace(/\/$/u, '');
  const rest = location.pathname.slice(own.length).replace(/^\/+/u, '');
  const detail = rest !== '' && rest !== 'reminders';
  const request = useListData<{ data: Preset[] }>('workflows/presets', {
    active: !detail,
    keepPreviousData: true,
  });
  const rulesRead = useCan({
    resource: { type: 'settings', id: 'support.assignmentRules' },
    action: 'read',
  });
  const { reload } = request;
  // A switch save refused with 403: the permission is gone, so the overview turns read-only until the next visit.
  const [denied, setDenied] = useState(false);
  const forbidden = useCallback((key: PresetKey) => {
    setDenied(true);
    focusHeading(key);
  }, []);
  const { save, unknown } = usePresetSwitch(reload, forbidden);

  if (detail) return <Outlet />;

  const presets = denied
    ? request.data?.data.map((preset) => ({
        ...preset,
        can: { ...preset.can, update: false },
      }))
    : request.data?.data;
  const byKey = (key: PresetKey) => presets?.find((item) => item.key === key);
  let content: ReactNode;
  if (request.error && !presets)
    content = <LoadError error={request.error} onRetry={reload} />;
  else if (!presets) content = <PresetsSkeleton />;
  else
    content = (
      <>
        {presets.every((preset) => !preset.can.update) ? (
          <p className='text-sm text-muted-foreground'>
            {t('workflowPresets.readOnly')}
          </p>
        ) : null}
        <PresetCard
          preset={byKey('autoAssignment')}
          unknown={unknown}
          onSave={save}
          footer={
            rulesRead.can ? (
              <LinkButton to='/settings/assignment-rules'>
                {t('workflowPresets.manageRules')}
              </LinkButton>
            ) : null
          }
        />
        {(['waitingCustomer', 'taskReturn', 'reopening'] as const).map(
          (key) => (
            <PresetCard
              key={key}
              preset={byKey(key)}
              unknown={unknown}
              onSave={save}
              footer={
                <LinkButton
                  to={{
                    pathname: `${own}/tickets`,
                    hash: ANCHOR[key],
                  }}
                >
                  {t('workflowPresets.editParameters')}
                </LinkButton>
              }
            />
          ),
        )}
        {byKey('portalImpact') ? (
          <PortalImpactCard
            preset={byKey('portalImpact') as Preset}
            onSaved={reload}
          />
        ) : null}
        <RemindersCard
          presets={presets}
          unknown={unknown}
          onSave={save}
          editTo={`${own}/reminders`}
        />
      </>
    );

  return (
    <div className='flex max-w-4xl flex-col gap-4'>
      {/* A failed refresh keeps the values it could not refresh, so it has to say so. */}
      {request.error && presets ? (
        <LoadError error={request.error} onRetry={reload} />
      ) : null}
      {content}
      {/* Edit reminder settings opens over the overview (design §6). */}
      <Outlet context={{ reload }} />
    </div>
  );
}

function LinkButton({
  to,
  children,
}: {
  readonly to: string | { readonly pathname: string; readonly hash?: string };
  readonly children: ReactNode;
}): ReactElement {
  return (
    <Button
      variant='outline'
      size='sm'
      nativeButton={false}
      render={<Link to={to} />}
    >
      {children}
    </Button>
  );
}

function PresetsSkeleton(): ReactElement {
  const { t } = useTranslation();
  return (
    <div
      role='status'
      aria-label={t('status.loading')}
      className='flex flex-col gap-4'
    >
      {Array.from({ length: 5 }, (_, index) => (
        <div key={index} className='flex flex-col gap-3 rounded-xl border p-6'>
          <div className='flex items-center justify-between'>
            <Skeleton className='h-5 w-40' />
            <Skeleton className='h-5 w-8 rounded-full' />
          </div>
          <Skeleton className='h-4 w-2/3' />
          <Skeleton className='h-4 w-1/2' />
        </div>
      ))}
    </div>
  );
}

/** A preset's current values in words (design §11.2). */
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
        case 'autoAssignment':
          return Number(value('ruleCount') ?? 0) === 0
            ? t('workflowPresets.assignment.summaryNone')
            : t('workflowPresets.assignment.summary', {
                count: Number(value('ruleCount')),
                enabled: Number(value('enabledRuleCount') ?? 0),
              });
        case 'waitingCustomer':
          return t('workflowPresets.waiting.summary', {
            remind: value('remindAfterDays'),
            close: value('closeAfterDays'),
            remindText: days('remindAfterDays'),
            closeText: days('closeAfterDays'),
          });
        case 'taskReturn':
          return t('workflowPresets.taskReturn.summary');
        case 'reopening':
          return t('workflowPresets.reopen.summary', {
            days: value('reopenWithinDays'),
            daysText: days('reopenWithinDays'),
          });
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
        case 'portalImpact':
          // Its card lists every value itself.
          return '';
      }
    },
    [t],
  );
}

type Save = (preset: Preset, wish: boolean) => Promise<void>;

/** One preset's switch, or nothing without one; read-only as text. */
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

const DESCRIPTION: Readonly<Record<string, string>> = {
  autoAssignment: 'workflowPresets.assignment.description',
  waitingCustomer: 'workflowPresets.waiting.description',
  taskReturn: 'workflowPresets.taskReturn.description',
  reopening: 'workflowPresets.reopen.description',
};

function PresetCard({
  preset,
  unknown,
  onSave,
  footer,
}: {
  readonly preset: Preset | undefined;
  readonly unknown: Partial<Record<PresetKey, boolean | undefined>>;
  readonly onSave: Save;
  readonly footer: ReactNode;
}): ReactElement | null {
  const { t } = useTranslation();
  const id = useId();
  if (!preset) return null;
  const titleId = `${id}-title`;
  const descriptionId = `${id}-description`;
  return (
    <Card data-preset={preset.key}>
      <CardHeader>
        <CardTitle>
          <h2
            id={titleId}
            data-preset-heading={preset.key}
            tabIndex={-1}
            className='outline-none'
          >
            {t(presetTitleKey(preset.key))}
          </h2>
        </CardTitle>
        <CardDescription id={descriptionId}>
          {t(DESCRIPTION[preset.key] ?? '')}
        </CardDescription>
        <CardAction>
          <PresetSwitch
            preset={preset}
            labelledBy={titleId}
            describedBy={descriptionId}
            onSave={onSave}
          />
        </CardAction>
      </CardHeader>
      <CardContent className='flex flex-col gap-2'>
        <SummaryLine preset={preset} />
        <UnknownLine preset={preset} unknown={unknown} onSave={onSave} />
      </CardContent>
      {footer ? <CardFooter>{footer}</CardFooter> : null}
    </Card>
  );
}

/** Reminders: three presets in rows, the two with switches carrying theirs (design §3.2). */
function RemindersCard({
  presets,
  unknown,
  onSave,
  editTo,
}: {
  readonly presets: readonly Preset[];
  readonly unknown: Partial<Record<PresetKey, boolean | undefined>>;
  readonly onSave: Save;
  readonly editTo: string;
}): ReactElement {
  const { t } = useTranslation();
  const id = useId();
  const rows = (['serviceExpiring', 'slaReminders', 'taskDueSoon'] as const)
    .map((key) => presets.find((preset) => preset.key === key))
    .filter((preset): preset is Preset => preset !== undefined);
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
        <LinkButton to={editTo}>{t('workflowPresets.edit')}</LinkButton>
      </CardFooter>
    </Card>
  );
}
