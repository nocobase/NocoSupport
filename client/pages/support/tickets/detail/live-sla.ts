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

/** The SLA as it stands at `now`, from what the server said at `readAt`; a breach already settled stays. */
export function liveSla(sla: Sla, readAt: number, now: number): LiveSla {
  const timers = {
    firstResponse: liveTimer(sla.timers.firstResponse, readAt, now),
    nextResponse: liveTimer(sla.timers.nextResponse, readAt, now),
    resolution: liveTimer(sla.timers.resolution, readAt, now),
  };
  const states = SLA_KINDS.map((kind) => timers[kind].state);
  const status =
    sla.status === 'breached' || states.includes('breached')
      ? 'breached'
      : states.includes('warning')
        ? 'warning'
        : sla.status;
  return { ...sla, status, timers };
}

const pad = (value: number) => String(value).padStart(2, '0');

/** How a whole number of days reads, in the current language. */
export type DayLabel = (count: number) => string;

const withDays = (days: number, time: string, dayLabel: DayLabel): string =>
  days > 0 ? `${dayLabel(days)} ${time}` : time;

/** `47:12`, or `03:47:12` past an hour, as the time left counts down once a ticket is at risk. */
export function secondsClock(seconds: number, dayLabel: DayLabel): string {
  const hours = Math.floor(seconds / 3600);
  const rest = `${pad(Math.floor((seconds % 3600) / 60))}:${pad(seconds % 60)}`;
  return withDays(
    Math.floor(hours / 24),
    hours > 0 ? `${pad(hours % 24)}:${rest}` : rest,
    dayLabel,
  );
}

/** `01:39`, a time on a tag; `1 day 04:00` past a day, the days said only when there are some. */
export function hoursMinutes(minutes: number, dayLabel: DayLabel): string {
  const hours = Math.floor(minutes / 60);
  return withDays(
    Math.floor(hours / 24),
    `${pad(hours % 24)}:${pad(minutes % 60)}`,
    dayLabel,
  );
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
