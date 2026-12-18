// Older rows may contain JSON strings where the query adapter now returns objects and arrays.

export type Row = Record<string, unknown>;

export function jsonValue<T>(value: unknown): T | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string') return value as T;
  try {
    return JSON.parse(value) as T;
  } catch {
    return null;
  }
}

export function dateValue(value: unknown): Date | null {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date) return value;
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function boolValue(value: unknown): boolean {
  return value === true || value === 1 || value === '1' || value === 'true';
}

export function numberValue(value: unknown): number {
  const number = typeof value === 'number' ? value : Number(value ?? 0);
  return Number.isFinite(number) ? number : 0;
}

export function stringValue(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'bigint') return `${value}`;
  return '';
}

export function nullableString(value: unknown): string | null {
  return value === null || value === undefined ? null : stringValue(value);
}
