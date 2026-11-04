// SLA computation in business time. Pure: everything a function needs is passed in, so the lifecycle, the routes
// and the tests share one implementation. Business time is either 7×24 or the service's working days and hours in
// its IANA time zone; offsets come from Intl, so day boundaries and daylight saving changes fall where the zone
// puts them.

import {
  type Priority,
  PRIORITIES,
  type SlaTargets,
  TARGET_KINDS,
  type TargetKind,
  type TicketState,
} from './values.js';

const MINUTE = 60_000;
/** Business time is never searched further than this many calendar days ahead. */
const MAX_DAYS = 7305;

export type HoursMode = 'always' | 'custom';

export interface BusinessHours {
  readonly hoursMode: HoursMode;
  /** ISO weekdays, 1 (Monday) to 7 (Sunday). */
  readonly workDays: readonly number[] | null;
  /** `HH:MM`, local to `timezone`. */
  readonly dayStart: string | null;
  readonly dayEnd: string | null;
  readonly timezone: string | null;
}

/** What a ticket keeps of its service and priority: the hours, its three targets and the warning before each. */
export interface SlaPolicy extends BusinessHours {
  /** Minutes before each target to warn, null for no warning. */
  readonly warnBefore?: Readonly<Record<TargetKind, number | null>>;
  /** What a ticket created before `warnBefore` keeps instead: warn when less than this share of a target is left. */
  readonly warnPercent?: number;
  /** Minutes, or null when the timer is not tracked. */
  readonly firstResponse: number | null;
  readonly nextResponse: number | null;
  readonly resolution: number | null;
}

export interface ServiceSlaSource extends BusinessHours {
  readonly warnBefore: SlaTargets;
  readonly targets: SlaTargets;
}

/**
 * A service's warnings: as saved, or from the share of each target a service saved before there were warnings per
 * target still holds (`warnPercent`), so it keeps warning when it did.
 */
export function serviceWarnBefore(
  stored: SlaTargets | null | undefined,
  warnPercent: number,
  targets: SlaTargets,
): SlaTargets {
  if (stored) return stored;
  const derive = (target: number | null | undefined) =>
    target ? Math.max(1, Math.round((target * warnPercent) / 100)) : null;
  return Object.fromEntries(
    PRIORITIES.map((priority) => [
      priority,
      Object.fromEntries(
        TARGET_KINDS.map((kind) => [kind, derive(targets[priority]?.[kind])]),
      ),
    ]),
  ) as SlaTargets;
}

export function slaPolicyOf(
  service: ServiceSlaSource,
  priority: Priority,
): SlaPolicy {
  const targets = service.targets[priority];
  const warnings = service.warnBefore[priority];
  const custom = service.hoursMode === 'custom';
  return {
    hoursMode: custom ? 'custom' : 'always',
    workDays: custom ? [...(service.workDays ?? [])] : null,
    dayStart: custom ? service.dayStart : null,
    dayEnd: custom ? service.dayEnd : null,
    timezone: custom ? service.timezone : null,
    warnBefore: {
      firstResponse: warnings?.firstResponse ?? null,
      nextResponse: warnings?.nextResponse ?? null,
      resolution: warnings?.resolution ?? null,
    },
    firstResponse: targets?.firstResponse ?? null,
    nextResponse: targets?.nextResponse ?? null,
    resolution: targets?.resolution ?? null,
  };
}

// Calendar arithmetic in a time zone.

interface Schedule {
  readonly days: ReadonlySet<number>;
  readonly start: number;
  readonly end: number;
  readonly zone: string;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(zone: string): Intl.DateTimeFormat {
  let format = formatters.get(zone);
  if (!format) {
    format = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatters.set(zone, format);
  }
  return format;
}

/** The wall-clock time `ms` shows in `zone`, read as if it were UTC. */
function wallClock(ms: number, zone: string): number {
  const parts: Record<string, number> = {};
  for (const part of formatter(zone).formatToParts(new Date(ms)))
    if (part.type !== 'literal') parts[part.type] = Number(part.value);
  return Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour % 24,
    parts.minute,
    parts.second,
  );
}

function offset(ms: number, zone: string): number {
  const whole = Math.floor(ms / 1000) * 1000;
  return wallClock(whole, zone) - whole;
}

/** The instant a wall-clock time (given as if UTC) happens in `zone`; a time a clock skips moves forward. */
function instantOf(wall: number, zone: string): number {
  const first = wall - offset(wall, zone);
  const second = wall - offset(first, zone);
  return offset(second, zone) === offset(first, zone) ? second : first;
}

function minutesOfDay(value: string): number {
  const [h, m] = value.split(':').map(Number) as [number, number];
  return h * 60 + m;
}

function isZone(zone: string): boolean {
  try {
    formatter(zone);
    return true;
  } catch {
    return false;
  }
}

/** The working schedule, or null for 7×24 — which is also what an incomplete schedule falls back to. */
function scheduleOf(hours: BusinessHours): Schedule | null {
  if (hours.hoursMode !== 'custom') return null;
  const days = new Set((hours.workDays ?? []).map(Number));
  if (!days.size || !hours.dayStart || !hours.dayEnd || !hours.timezone)
    return null;
  if (!isZone(hours.timezone)) return null;
  const start = minutesOfDay(hours.dayStart);
  const end = minutesOfDay(hours.dayEnd);
  if (!(end > start)) return null;
  return { days, start, end, zone: hours.timezone };
}

/** The working windows from the local day holding `from` onwards, as [start, end) instants. */
function* windows(
  schedule: Schedule,
  from: number,
): Generator<readonly [number, number]> {
  const wall = wallClock(from, schedule.zone);
  const day = new Date(wall);
  const base = Date.UTC(
    day.getUTCFullYear(),
    day.getUTCMonth(),
    day.getUTCDate(),
  );
  for (let index = 0; index < MAX_DAYS; index++) {
    const midnight = base + index * 86_400_000;
    const weekday = ((new Date(midnight).getUTCDay() + 6) % 7) + 1;
    if (!schedule.days.has(weekday)) continue;
    const start = instantOf(midnight + schedule.start * MINUTE, schedule.zone);
    const end = instantOf(midnight + schedule.end * MINUTE, schedule.zone);
    if (end > start) yield [start, end];
  }
}

/** The instant `minutes` of business time after `start`. */
export function addBusinessMinutes(
  start: Date,
  minutes: number,
  hours: BusinessHours,
): Date {
  const from = start.getTime();
  const schedule = scheduleOf(hours);
  if (!schedule) return new Date(from + minutes * MINUTE);
  let remaining = Math.max(0, minutes) * MINUTE;
  let last = from;
  for (const [windowStart, windowEnd] of windows(schedule, from)) {
    if (windowEnd <= from) continue;
    const begin = Math.max(windowStart, from);
    if (remaining === 0) return new Date(begin);
    const available = windowEnd - begin;
    if (available >= remaining) return new Date(begin + remaining);
    remaining -= available;
    last = windowEnd;
  }
  return new Date(last);
}

/** Business milliseconds between two instants; zero when `to` is not after `from`. */
function businessMs(from: number, to: number, hours: BusinessHours): number {
  if (to <= from) return 0;
  const schedule = scheduleOf(hours);
  if (!schedule) return to - from;
  let total = 0;
  for (const [windowStart, windowEnd] of windows(schedule, from)) {
    if (windowStart >= to) break;
    const begin = Math.max(windowStart, from);
    const end = Math.min(windowEnd, to);
    if (end > begin) total += end - begin;
  }
  return total;
}

/** Whole business minutes between two instants, rounded; zero when `b` is not after `a`. */
export function businessMinutesBetween(
  a: Date,
  b: Date,
  hours: BusinessHours,
): number {
  return Math.round(businessMs(a.getTime(), b.getTime(), hours) / MINUTE);
}

/** Business minutes from `now` until `due`, negative once it has passed. */
export function remainingMinutes(
  now: Date,
  due: Date,
  hours: BusinessHours,
): number {
  return now < due
    ? Math.round(businessMs(now.getTime(), due.getTime(), hours) / MINUTE)
    : -Math.round(businessMs(due.getTime(), now.getTime(), hours) / MINUTE);
}

// A ticket's SLA.

/** The ticket fields the SLA is computed from. */
export interface SlaRecord {
  readonly status: TicketState;
  readonly createdAt: Date;
  readonly firstRespondedAt: Date | null;
  readonly nextResponseStartedAt: Date | null;
  /** Business minutes the ticket spent paused or done, excluding a pause still running. */
  readonly pausedMinutes: number;
  /** When the current pause or completion started. */
  readonly pausedAt: Date | null;
  readonly completedAt: Date | null;
  /** A response or resolution already happened late. */
  readonly slaBreached: boolean;
}

/** The SLA fields a ticket stores, so lists filter and sort on them in SQL. */
export interface SlaSchedule {
  readonly firstResponseDueAt: Date | null;
  readonly nextResponseDueAt: Date | null;
  readonly resolutionDueAt: Date | null;
  /** The earliest instant an open timer enters its warning period. */
  readonly slaWarnAt: Date | null;
  /** The earliest due time among the open timers. */
  readonly slaDueAt: Date | null;
}

export type SlaChanges = Partial<SlaRecord> & SlaSchedule;

interface Timer {
  readonly target: number;
  readonly start: Date;
  /** Business minutes from `start` to the due time: the target plus what was excluded. */
  readonly span: number;
  /** Business minutes before the due time to warn, null for no warning. */
  readonly warn: number | null;
}

function earliest(values: readonly (Date | null)[]): Date | null {
  let best: Date | null = null;
  for (const value of values)
    if (value && (!best || value < best)) best = value;
  return best;
}

/** How long before a target it warns: its own period, or the older tickets' share of the target. */
function warnMinutes(
  policy: SlaPolicy,
  kind: TargetKind,
  target: number,
): number | null {
  if (policy.warnBefore) return policy.warnBefore[kind] ?? null;
  return (target * (policy.warnPercent ?? 20)) / 100;
}

function timersOf(
  policy: SlaPolicy,
  record: SlaRecord,
): Record<'firstResponse' | 'nextResponse' | 'resolution', Timer | null> {
  return {
    firstResponse:
      policy.firstResponse === null
        ? null
        : {
            target: policy.firstResponse,
            start: record.createdAt,
            span: policy.firstResponse,
            warn: warnMinutes(policy, 'firstResponse', policy.firstResponse),
          },
    nextResponse:
      policy.nextResponse === null || !record.nextResponseStartedAt
        ? null
        : {
            target: policy.nextResponse,
            start: record.nextResponseStartedAt,
            span: policy.nextResponse,
            warn: warnMinutes(policy, 'nextResponse', policy.nextResponse),
          },
    resolution:
      policy.resolution === null
        ? null
        : {
            target: policy.resolution,
            start: record.createdAt,
            span: policy.resolution + record.pausedMinutes,
            warn: warnMinutes(policy, 'resolution', policy.resolution),
          },
  };
}

const dueOf = (timer: Timer | null, policy: SlaPolicy): Date | null =>
  timer ? addBusinessMinutes(timer.start, timer.span, policy) : null;

const warnOf = (timer: Timer, policy: SlaPolicy): Date | null =>
  timer.warn === null
    ? null
    : addBusinessMinutes(
        timer.start,
        Math.max(0, timer.span - timer.warn),
        policy,
      );

/**
 * The due times a ticket stores. Response timers run while the ticket is paused and stop once it is done; the
 * resolution timer runs only while it is pending, its due time frozen while paused or done.
 */
export function slaSchedule(
  policy: SlaPolicy | null,
  record: SlaRecord,
): SlaSchedule {
  if (!policy)
    return {
      firstResponseDueAt: null,
      nextResponseDueAt: null,
      resolutionDueAt: null,
      slaWarnAt: null,
      slaDueAt: null,
    };
  const timers = timersOf(policy, record);
  const firstResponseDueAt = dueOf(timers.firstResponse, policy);
  const nextResponseDueAt = dueOf(timers.nextResponse, policy);
  const resolutionDueAt = dueOf(timers.resolution, policy);
  const open: [Timer, Date][] = [];
  if (record.status !== 'done') {
    if (timers.firstResponse && !record.firstRespondedAt)
      open.push([timers.firstResponse, firstResponseDueAt!]);
    if (timers.nextResponse)
      open.push([timers.nextResponse, nextResponseDueAt!]);
  }
  if (record.status === 'pending' && timers.resolution)
    open.push([timers.resolution, resolutionDueAt!]);
  return {
    firstResponseDueAt,
    nextResponseDueAt,
    resolutionDueAt,
    slaWarnAt: earliest(open.map(([timer]) => warnOf(timer, policy))),
    slaDueAt: earliest(open.map(([, due]) => due)),
  };
}

const late = (at: Date, due: Date | null): boolean => Boolean(due && at > due);

/** A reply: the first one meets the first response, any one answers a pending next response. */
export function slaOnReply(
  policy: SlaPolicy | null,
  record: SlaRecord,
  now: Date,
): SlaChanges {
  const before = slaSchedule(policy, record);
  let breached = record.slaBreached;
  let firstRespondedAt = record.firstRespondedAt;
  if (!firstRespondedAt) {
    firstRespondedAt = now;
    if (late(now, before.firstResponseDueAt)) breached = true;
  }
  if (record.nextResponseStartedAt && late(now, before.nextResponseDueAt))
    breached = true;
  const next: SlaRecord = {
    ...record,
    firstRespondedAt,
    nextResponseStartedAt: null,
    slaBreached: breached,
  };
  return {
    firstRespondedAt,
    nextResponseStartedAt: null,
    slaBreached: breached,
    ...slaSchedule(policy, next),
  };
}

/** A customer message after the first reply starts the next response, unless one is already pending. */
export function slaOnCustomerMessage(
  policy: SlaPolicy | null,
  record: SlaRecord,
  now: Date,
): SlaChanges | null {
  if (
    record.status === 'done' ||
    !record.firstRespondedAt ||
    record.nextResponseStartedAt
  )
    return null;
  const next: SlaRecord = { ...record, nextResponseStartedAt: now };
  return { nextResponseStartedAt: now, ...slaSchedule(policy, next) };
}

/** The business minutes of the pause or completion that is ending now, added to what was excluded before. */
function excluded(
  policy: SlaPolicy | null,
  record: SlaRecord,
  now: Date,
): number {
  if (!record.pausedAt) return record.pausedMinutes;
  const hours: BusinessHours = policy ?? {
    hoursMode: 'always',
    workDays: null,
    dayStart: null,
    dayEnd: null,
    timezone: null,
  };
  return (
    record.pausedMinutes + businessMinutesBetween(record.pausedAt, now, hours)
  );
}

export function slaOnPause(
  policy: SlaPolicy | null,
  record: SlaRecord,
  now: Date,
): SlaChanges {
  const next: SlaRecord = { ...record, status: 'paused', pausedAt: now };
  return { pausedAt: now, ...slaSchedule(policy, next) };
}

/** Back to pending from a pause or from done: the time since `pausedAt` no longer counts towards resolution. */
export function slaOnResume(
  policy: SlaPolicy | null,
  record: SlaRecord,
  now: Date,
): SlaChanges {
  const next: SlaRecord = {
    ...record,
    status: 'pending',
    pausedMinutes: excluded(policy, record, now),
    pausedAt: null,
    completedAt: null,
  };
  return {
    pausedMinutes: next.pausedMinutes,
    pausedAt: null,
    completedAt: null,
    ...slaSchedule(policy, next),
  };
}

/**
 * Completion settles every timer: the resolution is met or breached, and a response still owed counts as given at
 * completion, breached when its due time had passed.
 */
export function slaOnComplete(
  policy: SlaPolicy | null,
  record: SlaRecord,
  now: Date,
): SlaChanges {
  const pausedMinutes =
    record.status === 'paused'
      ? excluded(policy, record, now)
      : record.pausedMinutes;
  const settled: SlaRecord = { ...record, pausedMinutes, pausedAt: null };
  const before = slaSchedule(policy, settled);
  const breached =
    record.slaBreached ||
    late(now, before.resolutionDueAt) ||
    (!record.firstRespondedAt && late(now, before.firstResponseDueAt)) ||
    (Boolean(record.nextResponseStartedAt) &&
      late(now, before.nextResponseDueAt));
  const next: SlaRecord = {
    ...settled,
    status: 'done',
    pausedAt: now,
    completedAt: now,
    nextResponseStartedAt: null,
    slaBreached: breached,
  };
  return {
    pausedMinutes,
    pausedAt: now,
    completedAt: now,
    nextResponseStartedAt: null,
    slaBreached: breached,
    ...slaSchedule(policy, next),
  };
}

// What a page shows.

export type TimerState =
  'none' | 'paused' | 'met' | 'breached' | 'warning' | 'ok';
export type SlaStatus = 'none' | 'ok' | 'warning' | 'breached';

export interface TimerView {
  readonly state: TimerState;
  /** Minutes, or null when the timer is not tracked. */
  readonly target: number | null;
  readonly dueAt: string | null;
  /** When it was met or settled: the first reply, the completion. */
  readonly at: string | null;
  /** Business minutes left, negative once overdue; frozen while paused; null once settled or not running. */
  readonly remainingMinutes: number | null;
  /** While it runs: how few minutes left make it `warning`; null when it never warns. */
  readonly warnMinutes?: number | null;
  /** The next response alone, which comes round many times: how the rounds already ended went. */
  readonly rounds?: { readonly total: number; readonly late: number };
}

/** How the ended rounds of a ticket's next response went. */
export interface NextResponseRounds {
  readonly total: number;
  readonly late: number;
  readonly lastAt: Date;
}

export interface SlaView {
  readonly status: SlaStatus;
  readonly dueAt: string | null;
  readonly hours: {
    readonly mode: HoursMode;
    readonly workDays: readonly number[] | null;
    readonly dayStart: string | null;
    readonly dayEnd: string | null;
    readonly timezone: string | null;
  } | null;
  readonly pausedMinutes: number;
  readonly timers: {
    readonly firstResponse: TimerView;
    readonly nextResponse: TimerView;
    readonly resolution: TimerView;
  };
}

const NONE: TimerView = {
  state: 'none',
  target: null,
  dueAt: null,
  at: null,
  remainingMinutes: null,
};

const iso = (value: Date | null): string | null =>
  value ? value.toISOString() : null;

function running(
  policy: SlaPolicy,
  timer: Timer,
  due: Date,
  now: Date,
): TimerView {
  const remaining = remainingMinutes(now, due, policy);
  const state: TimerState =
    now >= due
      ? 'breached'
      : timer.warn !== null && remaining < timer.warn
        ? 'warning'
        : 'ok';
  return {
    state,
    target: timer.target,
    dueAt: iso(due),
    at: null,
    remainingMinutes: remaining,
    warnMinutes: timer.warn,
  };
}

function settled(target: number, due: Date, at: Date): TimerView {
  return {
    state: at > due ? 'breached' : 'met',
    target,
    dueAt: iso(due),
    at: iso(at),
    remainingMinutes: null,
  };
}

/** Each timer's state at `now`, and the worst of them. */
export function slaView(
  policy: SlaPolicy | null,
  record: SlaRecord,
  now: Date,
  rounds: NextResponseRounds | null = null,
): SlaView {
  if (!policy)
    return {
      status: 'none',
      dueAt: null,
      hours: null,
      pausedMinutes: record.pausedMinutes,
      timers: { firstResponse: NONE, nextResponse: NONE, resolution: NONE },
    };
  const timers = timersOf(policy, record);
  const schedule = slaSchedule(policy, record);

  let firstResponse = NONE;
  if (timers.firstResponse) {
    const due = schedule.firstResponseDueAt!;
    const target = timers.firstResponse.target;
    if (record.firstRespondedAt)
      firstResponse = settled(target, due, record.firstRespondedAt);
    else if (record.status === 'done' && record.completedAt)
      firstResponse = settled(target, due, record.completedAt);
    else firstResponse = running(policy, timers.firstResponse, due, now);
  }

  const ended = rounds ? { total: rounds.total, late: rounds.late } : undefined;
  let nextResponse: TimerView =
    policy.nextResponse === null
      ? NONE
      : { ...NONE, target: policy.nextResponse };
  if (timers.nextResponse && record.status !== 'done')
    nextResponse = {
      ...running(policy, timers.nextResponse, schedule.nextResponseDueAt!, now),
      ...(ended ? { rounds: ended } : {}),
    };
  // None running: what is left to say is how the rounds went.
  else if (rounds)
    nextResponse = {
      ...nextResponse,
      state: rounds.late > 0 ? 'breached' : 'met',
      at: iso(rounds.lastAt),
      rounds: ended,
    };

  let resolution = NONE;
  if (timers.resolution) {
    const due = schedule.resolutionDueAt!;
    const target = timers.resolution.target;
    if (record.status === 'done' && record.completedAt)
      resolution = settled(target, due, record.completedAt);
    else if (record.status === 'paused')
      resolution = {
        state: 'paused',
        target,
        dueAt: iso(due),
        at: null,
        remainingMinutes: remainingMinutes(record.pausedAt ?? now, due, policy),
      };
    else resolution = running(policy, timers.resolution, due, now);
  }

  const states = [firstResponse.state, nextResponse.state, resolution.state];
  // An open ticket stands by what is still owed: a reply given late is over, and only its own timer still says so. A
  // done ticket owes nothing, so all there is left to say of it is whether it kept to its targets.
  const breached =
    record.status === 'done'
      ? record.slaBreached || states.includes('breached')
      : [firstResponse, nextResponse, resolution].some(
          (timer) => timer.state === 'breached' && timer.at === null,
        );
  const status: SlaStatus = breached
    ? 'breached'
    : states.includes('warning')
      ? 'warning'
      : policy.firstResponse !== null ||
          policy.nextResponse !== null ||
          policy.resolution !== null
        ? 'ok'
        : 'none';
  return {
    status,
    dueAt: iso(schedule.slaDueAt),
    hours: {
      mode: policy.hoursMode,
      workDays: policy.workDays,
      dayStart: policy.dayStart,
      dayEnd: policy.dayEnd,
      timezone: policy.timezone,
    },
    pausedMinutes: record.pausedMinutes,
    timers: { firstResponse, nextResponse, resolution },
  };
}

/** The overall status a list row shows, from the stored fields alone. */
export function storedSlaStatus(
  stored: {
    readonly done: boolean;
    readonly slaBreached: boolean;
    readonly slaDueAt: Date | null;
    readonly slaWarnAt: Date | null;
    readonly tracked: boolean;
  },
  now: Date,
): SlaStatus {
  if (
    (stored.done && stored.slaBreached) ||
    (stored.slaDueAt && stored.slaDueAt <= now)
  )
    return 'breached';
  if (stored.slaWarnAt && stored.slaWarnAt <= now) return 'warning';
  return stored.tracked ? 'ok' : 'none';
}

/** Whether a stored policy tracks any timer. */
export function tracksAny(policy: SlaPolicy | null): boolean {
  return Boolean(
    policy &&
    (policy.firstResponse !== null ||
      policy.nextResponse !== null ||
      policy.resolution !== null),
  );
}

/** The first instant of a calendar day (`YYYY-MM-DD`) in `zone`, or in the server's zone without one. */
export function startOfLocalDay(day: string, zone?: string | null): Date {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  if (!zone || !isZone(zone)) return new Date(y, m - 1, d);
  return new Date(instantOf(Date.UTC(y, m - 1, d), zone));
}
