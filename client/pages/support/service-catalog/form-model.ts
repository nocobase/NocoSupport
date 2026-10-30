import { z } from 'zod';

import type { Service } from '../types.js';
import {
  PRIORITIES,
  type Priority,
  type SlaTargets,
  TARGET_KINDS,
  type TargetKind,
} from '../values.js';
import {
  type DurationUnit,
  splitMinutes,
  toMinutes,
} from './use-service-format.js';

// What the service form edits, and how it turns into the body `POST /services` and `PATCH /services/:id` take: the
// whole service every time (the PATCH replaces it), targets in minutes, null where a target is not tracked.

export const DURATION_UNITS = ['minutes', 'hours', 'days'] as const;
/** The longest target the server takes: 366 days. */
const MAX_MINUTES = 366 * 24 * 60;

export interface TargetDraft {
  /** What the input holds; empty is "not tracked". */
  readonly value: string;
  readonly unit: DurationUnit;
}

export type TargetsDraft = Record<Priority, Record<TargetKind, TargetDraft>>;

/** The browser's own time zone, the default of a custom schedule (design §2). */
export function browserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function isTimeZone(zone: string): boolean {
  if (!zone) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** Every IANA time zone the browser knows, the browser's own first when it is missing from the list. */
export function timeZones(): string[] {
  const own = browserTimeZone();
  let zones: string[];
  try {
    zones = Intl.supportedValuesOf('timeZone');
  } catch {
    zones = [];
  }
  return zones.includes(own) ? zones : [own, ...zones];
}

function targetsDraft(targets: SlaTargets | undefined): TargetsDraft {
  const draft = {} as Record<Priority, Record<TargetKind, TargetDraft>>;
  for (const priority of PRIORITIES) {
    const row = {} as Record<TargetKind, TargetDraft>;
    for (const kind of TARGET_KINDS) {
      const minutes = targets?.[priority][kind] ?? null;
      if (minutes === null) row[kind] = { value: '', unit: 'hours' };
      else {
        const { value, unit } = splitMinutes(minutes);
        row[kind] = { value: String(value), unit };
      }
    }
    draft[priority] = row;
  }
  return draft;
}

/** The form's starting values: the service read, or a new one's defaults. */
export function serviceDefaults(service: Service | undefined) {
  return {
    name: service?.name ?? '',
    description: service?.description ?? '',
    sort: String(service?.sort ?? 0),
    enabled: service?.enabled ?? true,
    isDefault: service?.isDefault ?? false,
    warnPercent: String(service?.warnPercent ?? 20),
    hoursMode: service?.hoursMode ?? 'always',
    workDays: service?.workDays ?? [1, 2, 3, 4, 5],
    dayStart: service?.dayStart ?? '09:00',
    dayEnd: service?.dayEnd ?? '18:00',
    timezone: service?.timezone ?? browserTimeZone(),
    targets: targetsDraft(service?.targets),
  };
}

export type ServiceFormValues = ReturnType<typeof serviceDefaults>;

export interface ServiceFormMessages {
  readonly nameRequired: string;
  readonly nameTooLong: string;
  readonly descriptionTooLong: string;
  readonly sortInvalid: string;
  readonly warnInvalid: string;
  readonly workDaysRequired: string;
  readonly dayStartRequired: string;
  readonly dayEndRequired: string;
  readonly dayEndBeforeStart: string;
  readonly timezoneInvalid: string;
  readonly targetInvalid: string;
  readonly targetTooLong: string;
}

/** The checks run on submit (design I-10), with messages in the current language. */
export function serviceSchema(messages: ServiceFormMessages) {
  const target = z
    .object({ value: z.string().trim(), unit: z.enum(DURATION_UNITS) })
    .superRefine((draft, context) => {
      if (draft.value === '') return;
      if (!/^\d+$/u.test(draft.value) || Number(draft.value) <= 0) {
        context.addIssue({
          code: 'custom',
          message: messages.targetInvalid,
          path: ['value'],
        });
        return;
      }
      if (toMinutes(Number(draft.value), draft.unit) > MAX_MINUTES)
        context.addIssue({
          code: 'custom',
          message: messages.targetTooLong,
          path: ['value'],
        });
    });
  const targetRow = z.object({
    firstResponse: target,
    nextResponse: target,
    resolution: target,
  });
  return z
    .object({
      name: z
        .string()
        .trim()
        .min(1, messages.nameRequired)
        .max(64, messages.nameTooLong),
      description: z.string().trim().max(255, messages.descriptionTooLong),
      sort: z
        .string()
        .trim()
        .refine(
          (value) =>
            /^-?\d+$/u.test(value) && Math.abs(Number(value)) <= 100000,
          messages.sortInvalid,
        ),
      enabled: z.boolean(),
      isDefault: z.boolean(),
      warnPercent: z
        .string()
        .trim()
        .refine(
          (value) =>
            /^\d+$/u.test(value) && Number(value) >= 1 && Number(value) <= 99,
          messages.warnInvalid,
        ),
      hoursMode: z.enum(['always', 'custom']),
      workDays: z.array(z.number().int()),
      dayStart: z.string(),
      dayEnd: z.string(),
      timezone: z.string(),
      targets: z.object({
        urgent: targetRow,
        high: targetRow,
        normal: targetRow,
        low: targetRow,
      }),
    })
    .superRefine((values, context) => {
      // Working hours are checked only for a custom schedule; 24×7 clears them.
      if (values.hoursMode !== 'custom') return;
      if (values.workDays.length === 0)
        context.addIssue({
          code: 'custom',
          message: messages.workDaysRequired,
          path: ['workDays'],
        });
      if (!values.dayStart)
        context.addIssue({
          code: 'custom',
          message: messages.dayStartRequired,
          path: ['dayStart'],
        });
      if (!values.dayEnd)
        context.addIssue({
          code: 'custom',
          message: messages.dayEndRequired,
          path: ['dayEnd'],
        });
      else if (values.dayStart && values.dayEnd <= values.dayStart)
        context.addIssue({
          code: 'custom',
          message: messages.dayEndBeforeStart,
          path: ['dayEnd'],
        });
      if (!isTimeZone(values.timezone))
        context.addIssue({
          code: 'custom',
          message: messages.timezoneInvalid,
          path: ['timezone'],
        });
    });
}

/** The body the endpoints take, from values the schema accepted. */
export function serviceBody(values: ServiceFormValues) {
  const targets = {} as Record<Priority, Record<TargetKind, number | null>>;
  for (const priority of PRIORITIES) {
    const row = {} as Record<TargetKind, number | null>;
    for (const kind of TARGET_KINDS) {
      const draft = values.targets[priority][kind];
      const text = draft.value.trim();
      row[kind] = text === '' ? null : toMinutes(Number(text), draft.unit);
    }
    targets[priority] = row;
  }
  const custom = values.hoursMode === 'custom';
  return {
    name: values.name.trim(),
    description: values.description.trim() || null,
    sort: Number(values.sort),
    // The default service is always enabled (design §3).
    enabled: values.isDefault ? true : values.enabled,
    isDefault: values.isDefault,
    hoursMode: values.hoursMode,
    workDays: custom ? [...values.workDays].sort((a, b) => a - b) : null,
    dayStart: custom ? values.dayStart : null,
    dayEnd: custom ? values.dayEnd : null,
    timezone: custom ? values.timezone : null,
    warnPercent: Number(values.warnPercent),
    targets,
  };
}

/** The form field a server field error names: `targets.urgent.firstResponse` is that target's number. */
export function formFieldOf(path: string): string {
  return path.startsWith('targets.') && path.split('.').length === 3
    ? `${path}.value`
    : path;
}
