import { useMemo, useState, useSyncExternalStore } from 'react';

import {
  SLA_KINDS,
  type Sla,
  type SlaKind,
  type SlaStatus,
  type TicketSummary,
  type Timer,
} from '../types.js';

export interface LiveTimer extends Timer {
  /** The seconds left as they pass; null when the wall clock does not tell this timer's time. */
  readonly secondsLeft: number | null;
}

export interface LiveSla extends Omit<Sla, 'timers'> {
  readonly timers: Readonly<Record<SlaKind, LiveTimer>>;
}

/** Off from the minutes the server read by more than rounding, non-working time lies before the due time. */
const TOGETHER_MINUTES = 2;

function liveTimer(timer: Timer, readAt: number, now: number): LiveTimer {
  const { state, at, dueAt, remainingMinutes, warnMinutes } = timer;
  const dueMs = dueAt ? Date.parse(dueAt) : null;
  if (
    (state !== 'ok' && state !== 'warning' && state !== 'breached') ||
    at !== null ||
    remainingMinutes === null ||
    dueMs === null ||
    Math.abs((dueMs - readAt) / 60_000 - remainingMinutes) > TOGETHER_MINUTES
  )
    return { ...timer, secondsLeft: null };
  const secondsLeft = Math.ceil((dueMs - now) / 1000);
  const warns =
    warnMinutes !== null &&
    warnMinutes !== undefined &&
    secondsLeft < warnMinutes * 60;
  return {
    ...timer,
    secondsLeft,
    // Up to the next minute, so "1 minute" lasts until the time is up.
    remainingMinutes:
      secondsLeft >= 0
        ? Math.ceil(secondsLeft / 60)
        : -Math.ceil(-secondsLeft / 60),
    state:
      secondsLeft < 0
        ? 'breached'
        : state === 'warning' || warns
          ? 'warning'
          : state,
  };
}

/**
 * The SLA as it stands at `now`, from what the server said at `readAt`. A timer it answered late stays breached on its
 * own, without making the whole SLA so: that takes one still overdue.
 */
export function liveSla(sla: Sla, readAt: number, now: number): LiveSla {
  const timers = {
    firstResponse: liveTimer(sla.timers.firstResponse, readAt, now),
    nextResponse: liveTimer(sla.timers.nextResponse, readAt, now),
    resolution: liveTimer(sla.timers.resolution, readAt, now),
  };
  const states = SLA_KINDS.map((kind) => timers[kind].state);
  const status =
    sla.status === 'breached' ||
    SLA_KINDS.some(
      (kind) => timers[kind].state === 'breached' && timers[kind].at === null,
    )
      ? 'breached'
      : states.includes('warning')
        ? 'warning'
        : sla.status;
  return { ...sla, status, timers };
}

const pad = (value: number) => String(value).padStart(2, '0');

const SECONDS_PER_HOUR = 3600;

/**
 * The time left as a clock, `47:12`, in the last hour of a timer at risk: only then do the seconds matter. Null earlier,
 * or where the wall clock does not tell this timer's time, which is said in words instead.
 */
export function lastHourClock(seconds: number | null): string | null {
  if (seconds === null || seconds >= SECONDS_PER_HOUR) return null;
  const left = Math.max(0, seconds);
  return `${pad(Math.floor(left / 60))}:${pad(left % 60)}`;
}

// One clock for the whole page: everything showing the SLA changes in the same instant.
const listeners = new Set<() => void>();
let interval: number | undefined;

function subscribeToSeconds(listener: () => void): () => void {
  listeners.add(listener);
  interval ??= window.setInterval(() => {
    for (const notify of listeners) notify();
  }, 250);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      window.clearInterval(interval);
      interval = undefined;
    }
  };
}

/** The current second: the same for everyone reading within it. */
const currentSecond = (): number => Math.floor(Date.now() / 1000) * 1000;

const subscribeToNothing = () => () => undefined;

/** When this reading came, which the clock is compared with; a new `value` is a new reading. */
function useReadAt(value: unknown, now: number): number {
  const [reading, setReading] = useState({ value, at: now });
  if (reading.value !== value) setReading({ value, at: now });
  return reading.at;
}

/** A ticket's SLA, kept current by the second while the page is open, so nothing on it waits to be read again. */
export function useLiveSla(sla: Sla): LiveSla {
  const now = useSyncExternalStore(subscribeToSeconds, currentSecond);
  const readAt = useReadAt(sla, now);
  return useMemo(() => liveSla(sla, readAt, now), [sla, readAt, now]);
}

export interface LiveSummarySla {
  readonly status: SlaStatus;
  /** The seconds left as they pass; null when the wall clock does not tell this SLA's time. */
  readonly secondsLeft: number | null;
  readonly remainingMinutes: number | null;
}

/** A row of a list: where its SLA stands at `now`, from what the server said at `readAt`. */
export function liveSummarySla(
  sla: TicketSummary['sla'],
  readAt: number,
  now: number,
): LiveSummarySla {
  const dueMs = sla.dueAt ? Date.parse(sla.dueAt) : null;
  const warnMs = sla.warnAt ? Date.parse(sla.warnAt) : null;
  const remaining = sla.remainingMinutes ?? null;
  // Both instants count the service's hours already, so reaching them holds whether or not the clock can count down.
  const status =
    sla.status === 'none'
      ? 'none'
      : sla.status === 'breached' || (dueMs !== null && now >= dueMs)
        ? 'breached'
        : sla.status === 'warning' || (warnMs !== null && now >= warnMs)
          ? 'warning'
          : sla.status;
  if (
    dueMs === null ||
    remaining === null ||
    Math.abs((dueMs - readAt) / 60_000 - remaining) > TOGETHER_MINUTES
  )
    return { status, secondsLeft: null, remainingMinutes: remaining };
  const secondsLeft = Math.ceil((dueMs - now) / 1000);
  return {
    status,
    secondsLeft,
    remainingMinutes:
      secondsLeft >= 0
        ? Math.ceil(secondsLeft / 60)
        : -Math.ceil(-secondsLeft / 60),
  };
}

/** The same for a row of a list; only one still running needs the clock. */
export function useLiveSummarySla(sla: TicketSummary['sla']): LiveSummarySla {
  const now = useSyncExternalStore(
    sla.status === 'ok' || sla.status === 'warning'
      ? subscribeToSeconds
      : subscribeToNothing,
    currentSecond,
  );
  const readAt = useReadAt(sla, now);
  return useMemo(() => liveSummarySla(sla, readAt, now), [sla, readAt, now]);
}
