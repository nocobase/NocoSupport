import { createUuid, useApiClient, useToaster } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useCallback, useEffect, useRef, useState } from 'react';

import { changedRecord, isUncertain, reasonOf, statusOf } from '../errors.js';

// The preset workflows overview's data (`GET /workflows/presets`) and how each preset's switch saves (preset workflows
// design §3; server report): a lifecycle parameter group as a complete group with its revision and a request id kept
// for retries, or an app-owned settings record with its version.

export const PRESET_KEYS = [
  'autoAssignment',
  'waitingCustomer',
  'taskReturn',
  'reopening',
  'serviceExpiring',
  'slaReminders',
  'taskDueSoon',
  'portalImpact',
] as const;
export type PresetKey = (typeof PRESET_KEYS)[number];

export interface LifecycleGroupSource {
  readonly kind: 'lifecycleGroup';
  readonly workflow: string;
  readonly group: string;
  readonly revision: number;
  readonly values: Readonly<Record<string, unknown>>;
}

export interface SettingSource {
  readonly kind: 'setting';
  readonly key: 'reminders' | 'assignment' | 'portalImpact';
  readonly version: number;
  readonly values: Readonly<Record<string, unknown>>;
}

export interface Preset {
  readonly key: PresetKey;
  /** Null for a preset without a switch. */
  readonly enabled: boolean | null;
  readonly summary: Readonly<Record<string, unknown>>;
  readonly source: LifecycleGroupSource | SettingSource;
  readonly can: { readonly update: boolean };
}

/** The value each switch writes in its source. */
export const SWITCH_FIELD: Readonly<Partial<Record<PresetKey, string>>> = {
  autoAssignment: 'enabled',
  waitingCustomer: 'waitingCustomerEnabled',
  taskReturn: 'taskReturnEnabled',
  slaReminders: 'slaRemindersEnabled',
  taskDueSoon: 'taskDueSoonEnabled',
};

/** A preset's title as the overview and its toasts name it. */
export function presetTitleKey(key: PresetKey): string {
  switch (key) {
    case 'autoAssignment':
      return 'workflowPresets.assignment.title';
    case 'waitingCustomer':
      return 'workflowPresets.waiting.title';
    case 'taskReturn':
      return 'workflowPresets.taskReturn.title';
    case 'reopening':
      return 'workflowPresets.reopen.title';
    case 'serviceExpiring':
      return 'workflowPresets.reminders.serviceTitle';
    case 'slaReminders':
      return 'workflowPresets.reminders.slaTitle';
    case 'taskDueSoon':
      return 'workflowPresets.reminders.taskTitle';
    case 'portalImpact':
      return 'workflowPresets.portalImpact.title';
  }
}

interface Current {
  readonly stamp: number;
  readonly values: Readonly<Record<string, unknown>>;
}

/** What a lifecycle 409 says is current (`metadata.current`), or a settings 409's record (`metadata.record`). */
function currentOf(failure: unknown, source: Preset['source']): Current | null {
  if (source.kind === 'setting') {
    const record = changedRecord<{
      version: number;
      values: Record<string, unknown>;
    }>(failure);
    return record ? { stamp: record.version, values: record.values } : null;
  }
  if (reasonOf(failure) !== 'CONFIGURATION_CONFLICT') return null;
  const current = (
    failure as {
      payload?: {
        error?: {
          metadata?: {
            current?: { revision: number; values: Record<string, unknown> };
          };
        };
      };
    }
  ).payload?.error?.metadata?.current;
  return current ? { stamp: current.revision, values: current.values } : null;
}

/**
 * Saves a preset's switch (design §3.3): success toasts; a 409 applies the current values and re-sends once when the
 * wish still differs; an unknown outcome toasts with Retry (the same request id, or the same version) and marks the
 * preset so its Card shows an inline retry; 400 / 403 / 401 toast; `afterSave` re-reads the overview.
 */
export function usePresetSwitch(
  afterSave: () => void,
  onForbidden: (key: PresetKey) => void,
) {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const { refresh } = useAuthentication();
  // The wish whose save's outcome is unknown, per preset: its Card offers Retry until a save settles.
  const [unknown, setUnknown] = useState<
    Partial<Record<PresetKey, boolean | undefined>>
  >({});
  // One request id per logical lifecycle save; a retry of the same wish reuses it (lifecycle.md §5).
  const requestRef = useRef<
    Partial<Record<PresetKey, { wish: boolean; id: string }>>
  >({});
  const retryRef = useRef<(preset: Preset, wish: boolean) => Promise<void>>(
    async () => undefined,
  );
  // The unknown outcome per preset as a save sees it (state lags a render), and its toast, closed by the next save.
  const unknownRef = useRef<Partial<Record<PresetKey, boolean>>>({});
  const unknownToastRef = useRef<Partial<Record<PresetKey, string>>>({});

  const send = useCallback(
    async (
      preset: Preset,
      wish: boolean,
      source: Preset['source'],
    ): Promise<void> => {
      const field = SWITCH_FIELD[preset.key];
      if (!field) return;
      const values = { ...source.values, [field]: wish };
      if (source.kind === 'setting') {
        await api.request({
          path: `supportSettings/${encodeURIComponent(source.key)}`,
          method: 'PUT',
          json: { version: source.version, values },
        });
        return;
      }
      const kept = requestRef.current[preset.key];
      const id = kept?.wish === wish ? kept.id : createUuid();
      requestRef.current[preset.key] = { wish, id };
      await api.request({
        path: `workflows/${encodeURIComponent(source.workflow)}/parameters/${encodeURIComponent(source.group)}`,
        method: 'PUT',
        json: { revision: source.revision, requestId: id, values },
      });
    },
    [api],
  );

  const save = useCallback(
    async (preset: Preset, wish: boolean): Promise<void> => {
      const name = t(presetTitleKey(preset.key));
      const field = SWITCH_FIELD[preset.key];
      // Retrying the wish whose outcome was unknown: a 409 already showing that wish means the first save landed.
      const retrying = unknownRef.current[preset.key] === wish;
      const shownToast = unknownToastRef.current[preset.key];
      if (shownToast) toaster.close(shownToast);
      delete unknownToastRef.current[preset.key];
      const done = () => {
        delete requestRef.current[preset.key];
        delete unknownRef.current[preset.key];
        setUnknown((current) => ({ ...current, [preset.key]: undefined }));
        toaster.show({
          type: 'success',
          title: t(
            wish ? 'workflowPresets.turnedOn' : 'workflowPresets.turnedOff',
            { preset: name },
          ),
        });
      };
      // 401 / 403 / an unknown outcome / anything else: for the first try and for the one re-send after a 409.
      const fail = (failure: unknown): void => {
        const status = statusOf(failure);
        if (status === 401)
          toaster.show({
            type: 'error',
            title: t('status.sessionExpired'),
            action: {
              label: t('actions.signInAgain'),
              onClick: () => void refresh(),
            },
          });
        else if (status === 403) {
          toaster.show({
            type: 'error',
            title: t('workflowPresets.forbidden'),
          });
          onForbidden(preset.key);
        } else if (isUncertain(failure)) {
          unknownRef.current[preset.key] = wish;
          setUnknown((now) => ({ ...now, [preset.key]: wish }));
          unknownToastRef.current[preset.key] = toaster.show({
            type: 'error',
            title: t('workflowPresets.unknown', { preset: name }),
            action: {
              label: t('status.retry'),
              onClick: () => void retryRef.current(preset, wish),
            },
          });
        } else
          toaster.show({
            type: 'error',
            title: t('workflowPresets.invalid', { preset: name }),
          });
      };
      try {
        await send(preset, wish, preset.source);
        done();
      } catch (failure: unknown) {
        const current = currentOf(failure, preset.source);
        if (current && field) {
          delete requestRef.current[preset.key];
          if (current.values[field] === wish && retrying) done();
          else if (current.values[field] === wish) {
            delete unknownRef.current[preset.key];
            setUnknown((now) => ({ ...now, [preset.key]: undefined }));
            toaster.show({
              type: 'info',
              title: t('workflowPresets.changedElsewhere', { preset: name }),
            });
          } else {
            const next: Preset['source'] =
              preset.source.kind === 'setting'
                ? {
                    ...preset.source,
                    version: current.stamp,
                    values: current.values,
                  }
                : {
                    ...preset.source,
                    revision: current.stamp,
                    values: current.values,
                  };
            try {
              await send(preset, wish, next);
              done();
            } catch (again: unknown) {
              if (currentOf(again, next))
                toaster.show({
                  type: 'info',
                  title: t('workflowPresets.changedElsewhere', {
                    preset: name,
                  }),
                });
              else fail(again);
            }
          }
        } else fail(failure);
      } finally {
        afterSave();
      }
    },
    [afterSave, onForbidden, refresh, send, t, toaster],
  );
  useEffect(() => {
    retryRef.current = save;
  }, [save]);

  return { save, unknown };
}
