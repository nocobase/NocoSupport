// Reading a stored ticket row back into the values the SLA and the lifecycle compute with. Rows come from the
// Repository, the lifecycle store (which turns dates into ISO strings) or a test kit, so every reader is lenient
// about the encoding.

import type { SlaChanges, SlaPolicy, SlaRecord } from './sla.js';
import type { TicketState } from './values.js';

export function toDate(value: unknown): Date | null {
  if (value === null || value === undefined || value === '') return null;
  if (
    !(value instanceof Date) &&
    typeof value !== 'string' &&
    typeof value !== 'number'
  )
    return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * The time a `max()` or `min()` of a time column returned. The query layer decodes a selected column's time but not an
 * aggregate's, and MySQL's driver reads the UTC time stored there as local time, so on MySQL it is read again as UTC.
 */
export function aggregateInstant(
  connection: { readonly dialect: string },
  value: unknown,
): Date | null {
  if (connection.dialect !== 'mysql') return toDate(value);
  if (value instanceof Date)
    return toDate(
      Date.UTC(
        value.getFullYear(),
        value.getMonth(),
        value.getDate(),
        value.getHours(),
        value.getMinutes(),
        value.getSeconds(),
        value.getMilliseconds(),
      ),
    );
  if (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/u.test(value)
  )
    return toDate(`${value.replace(' ', 'T')}Z`);
  return toDate(value);
}

/** A JSON column, which some dialects hand back as text. */
export function parseJson<T>(value: unknown): T | null {
  let current = value;
  while (typeof current === 'string') {
    try {
      current = JSON.parse(current) as unknown;
    } catch {
      return null;
    }
  }
  return (current ?? null) as T | null;
}

export function slaPolicyOfRow(row: Record<string, unknown>): SlaPolicy | null {
  return parseJson<SlaPolicy>(row.slaPolicy);
}

export function slaRecordOf(row: Record<string, unknown>): SlaRecord {
  return {
    status: String(row.status) as TicketState,
    createdAt: toDate(row.createdAt) ?? new Date(0),
    firstRespondedAt: toDate(row.firstRespondedAt),
    nextResponseStartedAt: toDate(row.nextResponseStartedAt),
    pausedMinutes: Number(row.pausedMinutes ?? 0),
    pausedAt: toDate(row.pausedAt),
    completedAt: toDate(row.completedAt),
    slaBreached: Boolean(row.slaBreached),
  };
}

/** SLA changes as the values a ticket update writes. */
export function slaValues(changes: SlaChanges): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(changes))
    if (key !== 'status' && key !== 'createdAt' && value !== undefined)
      values[key] = value;
  return values;
}

let lastMs = 0;
let sequence = 0;

/**
 * An id that sorts in creation order within this process, so timeline entries written in the same millisecond —
 * a reply and the status change it caused — keep their order.
 */
export function sortableId(): string {
  const now = Date.now();
  if (now === lastMs) sequence += 1;
  else {
    lastMs = now;
    sequence = 0;
  }
  const random = Math.random().toString(36).slice(2, 12).padEnd(10, '0');
  return `${now.toString(36).padStart(9, '0')}${sequence
    .toString(36)
    .padStart(4, '0')}${random}`;
}
