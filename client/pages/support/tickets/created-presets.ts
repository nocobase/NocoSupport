import { toDateOnly } from '../values.js';

/** The created-date filter's presets, as the URL's `created` parameter takes them. */
export const CREATED_PRESETS = ['today', '7d', '30d', 'month'] as const;
export type CreatedPreset = (typeof CREATED_PRESETS)[number];

/** The translation key of each preset's label, under `tickets.filters.createdPresets`. */
export const CREATED_PRESET_KEYS: Record<CreatedPreset, string> = {
  today: 'today',
  '7d': 'last7',
  '30d': 'last30',
  month: 'thisMonth',
};

/**
 * The calendar days a preset covers, both inclusive, as `YYYY-MM-DD` in the browser's time zone: the list's
 * `createdFrom` and `createdTo`. Worked out from `now` each time the list is requested, so "last 7 days" in the URL
 * stays relative to the day it is opened on.
 */
export function createdRange(
  preset: CreatedPreset,
  now: Date = new Date(),
): { readonly createdFrom: string; readonly createdTo: string } {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const from = new Date(today);
  if (preset === '7d') from.setDate(from.getDate() - 6);
  else if (preset === '30d') from.setDate(from.getDate() - 29);
  else if (preset === 'month') from.setDate(1);
  return { createdFrom: toDateOnly(from), createdTo: toDateOnly(today) };
}
