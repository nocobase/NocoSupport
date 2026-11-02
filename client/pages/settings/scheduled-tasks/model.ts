import { useApiClient, useToaster } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import {
  type ComponentProps,
  useCallback,
  useEffect,
  useMemo,
  useRef,
} from 'react';

import type { StatusBadge } from '#components/status-badge';

import { isUncertain, statusOf } from '../../support/errors.js';

// The scheduler plugin's management API (`/api/scheduler/schedules`, operations reference): each schedule's
// definition, state and counts, its firings newest first, and enable / disable. Every route checks the page grant
// `scheduler.schedules` / `access`.

type StatusBadgeTone = NonNullable<ComponentProps<typeof StatusBadge>['tone']>;

export const SCHEDULES_PATH = 'scheduler/schedules';
/** The most schedules one page of the API answers; the list sorts that page in the browser (T1.10). */
export const SCHEDULES_CAP = 100;

export type TargetState = 'ready' | 'disabled' | 'missing' | 'invalid';

export interface Schedule {
  readonly id: string;
  readonly appName: string;
  readonly key: string;
  readonly title: string;
  readonly description?: string;
  readonly cron: string;
  readonly timezone: string;
  readonly enabled: boolean;
  readonly targetType: string;
  readonly lifecycleState: 'active' | 'inactive';
  readonly inactiveReason?: string;
  readonly runCount: number;
  readonly completedCount: number;
  readonly nextRunAt?: string;
  readonly lastRunAt?: string;
  readonly scheduleStatus: 'active' | 'paused';
  readonly targetState: TargetState;
  readonly targetSummary: {
    readonly targetLabel: string;
    readonly description?: string;
    readonly href?: string;
    readonly state?: TargetState;
  };
}

export const OCCURRENCE_STATES = [
  'pending',
  'running',
  'waiting',
  'succeeded',
  'failed',
  'skipped',
  'cancelled',
  'timed_out',
  'triggered',
] as const;
export type OccurrenceState = (typeof OCCURRENCE_STATES)[number];

export interface Occurrence {
  readonly id: string;
  readonly scheduleId: string;
  readonly status: OccurrenceState;
  readonly reason?: string;
  readonly executionCount: number;
  readonly startedAt: string;
  readonly acceptedAt?: string;
  readonly finishedAt?: string;
  readonly resultSummary?: Readonly<Record<string, unknown>>;
}

/** What a schedule's status badge says, from its separate state dimensions (operations reference). */
export type ScheduleState = 'active' | 'paused' | 'inactive' | 'unavailable';

export function scheduleState(schedule: Schedule): ScheduleState {
  if (schedule.lifecycleState === 'inactive') return 'inactive';
  if (schedule.targetState !== 'ready') return 'unavailable';
  return schedule.scheduleStatus === 'active' ? 'active' : 'paused';
}

export const SCHEDULE_TONE: Readonly<Record<ScheduleState, StatusBadgeTone>> = {
  active: 'success',
  paused: 'neutral',
  inactive: 'neutral',
  unavailable: 'warning',
};

export const OCCURRENCE_TONE: Readonly<
  Record<OccurrenceState, StatusBadgeTone>
> = {
  pending: 'neutral',
  running: 'info',
  waiting: 'info',
  succeeded: 'success',
  failed: 'danger',
  skipped: 'neutral',
  cancelled: 'neutral',
  timed_out: 'danger',
  triggered: 'info',
};

/** Schedules, targets, result keys and reasons the application knows the words of (inbox design §11.5). */
// The attachments' hourly cleanup of uploads never attached (attachments server report).
const KNOWN_SCHEDULES = new Set(['support.reminders', 'support.fileCleanup']);
const KNOWN_TARGETS = new Set([
  'app.support-reminders',
  'app.support-file-cleanup',
]);
const RESULT_KEYS = [
  'sent',
  'slaWarnings',
  'slaBreaches',
  'tasksDueSoon',
  'servicesExpiring',
  'customerSilent',
  'deleted',
  'settled',
  'skippedByPreference',
  'skippedRecipient',
  'retrying',
  'failed',
] as const;
const REASONS = new Set([
  'target-disabled',
  'target-missing',
  'target-invalid',
  'target-not-found',
  'invalid-config',
  'dispatch-failed',
  'observer-failed',
  'observer-unavailable',
  // The support reminders' own (server report): the run threw, or its configuration failed its check.
  'support-reminders-failed',
  'attachment-cleanup-failed',
  'config-must-be-an-object',
]);

/** i18next reads dots as nesting; keys such as `support.reminders` are looked up with the dots replaced. */
function keyOf(value: string): string {
  return value.replaceAll('.', '_');
}

export interface ScheduleWords {
  readonly title: (schedule: Schedule) => string;
  readonly description: (schedule: Schedule) => string | null;
  /** The schedule in words ("Every 5 minutes (UTC)"), when the application knows it. */
  readonly plan: (schedule: Schedule) => string | null;
  readonly target: (schedule: Schedule) => string;
  readonly state: (schedule: Schedule) => string;
  readonly result: (summary: Occurrence['resultSummary']) => string | null;
  readonly reason: (reason: string | undefined) => {
    readonly text: string;
    readonly code: string | null;
  } | null;
  readonly dateTime: (iso: string) => string;
  readonly fullDateTime: (iso: string) => string;
  readonly count: (value: number) => string;
}

export function useScheduleWords(): ScheduleWords {
  const { t, i18n } = useTranslation();
  const language = i18n.language;
  return useMemo(() => {
    const short = new Intl.DateTimeFormat(language, {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
    const full = new Intl.DateTimeFormat(language, {
      dateStyle: 'full',
      timeStyle: 'medium',
    });
    const numbers = new Intl.NumberFormat(language);
    return {
      title: (schedule) =>
        KNOWN_SCHEDULES.has(schedule.key)
          ? t(`scheduledTasks.titles.${keyOf(schedule.key)}`)
          : schedule.title,
      description: (schedule) =>
        KNOWN_SCHEDULES.has(schedule.key)
          ? t(`scheduledTasks.descriptions.${keyOf(schedule.key)}`)
          : (schedule.description ?? null),
      plan: (schedule) =>
        KNOWN_SCHEDULES.has(schedule.key)
          ? t(`scheduledTasks.schedules.${keyOf(schedule.key)}`)
          : null,
      target: (schedule) =>
        KNOWN_TARGETS.has(schedule.targetType)
          ? t(`scheduledTasks.targets.${keyOf(schedule.targetType)}`)
          : schedule.targetSummary.targetLabel,
      state: (schedule) =>
        t(`scheduledTasks.status.${scheduleState(schedule)}`),
      result: (summary) => {
        if (!summary) return null;
        const parts: string[] = [];
        for (const key of RESULT_KEYS) {
          const value = summary[key];
          if (typeof value === 'number' && value > 0)
            parts.push(t(`scheduledTasks.results.${key}`, { count: value }));
        }
        const known = new Set<string>(RESULT_KEYS);
        const others = Object.keys(summary).filter(
          (key) => !known.has(key),
        ).length;
        if (others > 0)
          parts.push(t('scheduledTasks.results.other', { count: others }));
        return parts.length > 0 ? parts.join(' · ') : null;
      },
      reason: (reason) => {
        if (!reason) return null;
        return REASONS.has(reason)
          ? { text: t(`scheduledTasks.reasons.${reason}`), code: null }
          : { text: t('scheduledTasks.reasons.unknown'), code: reason };
      },
      dateTime: (iso) => short.format(new Date(iso)),
      fullDateTime: (iso) => full.format(new Date(iso)),
      count: (value) => numbers.format(value),
    };
  }, [language, t]);
}

/**
 * Enables or pauses a schedule (inbox design §9.4): the answer replaces the record; failures by status. Both calls are
 * idempotent, so an unknown outcome offers Retry.
 */
export function useScheduleToggle(
  onAnswer: (schedule: Schedule) => void,
  onGone: (schedule: Schedule) => void,
  onReload: () => void,
) {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const { refresh } = useAuthentication();
  const words = useScheduleWords();
  // A toast's Retry calls the toggle again; it is declared below, so the toast reaches it through a ref.
  const retryRef = useRef<(schedule: Schedule, enabled: boolean) => void>(
    () => undefined,
  );
  const toggle = useCallback(
    async (schedule: Schedule, enabled: boolean): Promise<void> => {
      const title = words.title(schedule);
      try {
        const answer = await api.request<{ data: Schedule }>({
          path: `${SCHEDULES_PATH}/${encodeURIComponent(schedule.id)}/${enabled ? 'enable' : 'disable'}`,
          method: 'POST',
        });
        onAnswer(answer.data);
        toaster.show({
          type: 'success',
          title: t(
            enabled ? 'scheduledTasks.resumed' : 'scheduledTasks.paused',
            { title },
          ),
        });
      } catch (error: unknown) {
        const status = statusOf(error);
        if (status === 404) {
          toaster.show({
            type: 'info',
            title: t('scheduledTasks.gone', { title }),
          });
          onGone(schedule);
        } else if (status === 403) {
          toaster.show({ type: 'error', title: t('scheduledTasks.forbidden') });
          onReload();
        } else if (status === 401)
          toaster.show({
            type: 'error',
            title: t('status.sessionExpired'),
            action: {
              label: t('actions.signInAgain'),
              onClick: () => void refresh(),
            },
          });
        else
          toaster.show({
            type: 'error',
            title: isUncertain(error)
              ? t(
                  enabled
                    ? 'scheduledTasks.unknownResume'
                    : 'scheduledTasks.unknownPause',
                  { title },
                )
              : t('support.saveError.failed'),
            ...(isUncertain(error)
              ? {
                  action: {
                    label: t('status.retry'),
                    onClick: () => retryRef.current(schedule, enabled),
                  },
                }
              : {}),
          });
      }
    },
    [api, onAnswer, onGone, onReload, refresh, t, toaster, words],
  );
  useEffect(() => {
    retryRef.current = (schedule, enabled) => void toggle(schedule, enabled);
  }, [toggle]);
  return toggle;
}
