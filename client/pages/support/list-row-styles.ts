import { cn } from 'cn';

// A list laid out as ruled rows under a title row (`list-rows.tsx`), as the company and contact lists are: the rows
// have no frame, a rule between them and the light blue-grey under the pointer, their content in line with the page's
// heading.

/**
 * A row's frame. Its content lines up with the page's heading; its rule and the fill under the pointer reach the page's
 * edges, as the title row's rule does.
 * Isolated, so the parts it lifts above its stretched link stay under the list's pinned title row.
 */
export const RULED_ROW =
  'relative isolate -mx-4 sm:-mx-6 flex flex-col gap-3 border-b px-4 sm:px-6 py-3 text-sm md:-mx-8 md:px-8 transition-colors hover:bg-tint md:flex-row md:items-center md:gap-5';

/**
 * A row whose parts sit in columns only where the list has room for them: from 60rem of the list's own width (a
 * container query, so an open sidebar counts), stacked below that. The list's wrapper is the `@container`.
 */
export const RULED_COLUMNS_ROW =
  'relative isolate -mx-4 sm:-mx-6 flex flex-col gap-3 border-b px-4 sm:px-6 py-3 text-sm md:-mx-8 md:px-8 transition-colors hover:bg-tint @[60rem]:flex-row @[60rem]:items-center @[60rem]:gap-5';

/** The stack the rows sit in. */
export const ROW_STACK = 'flex flex-col';

const UNITS: readonly (readonly [Intl.RelativeTimeFormatUnit, number])[] = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
];

/** "3 hours ago" in `locale`; "now" under a minute. */
export function relativeTime(
  at: string,
  locale: string,
  now = Date.now(),
): string {
  const seconds = Math.round((new Date(at).getTime() - now) / 1000);
  const format = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  for (const [unit, size] of UNITS)
    if (Math.abs(seconds) >= size)
      return format.format(Math.round(seconds / size), unit);
  return format.format(0, 'second');
}

/** A row's frame while the list first loads (guideline S1); `columns` as `RULED_COLUMNS_ROW` lays its parts out. */
export function rowSkeletonClass(className?: string, columns = false): string {
  return cn(
    '-mx-4 sm:-mx-6 flex flex-col gap-3 border-b px-4 sm:px-6 py-3 md:-mx-8 md:px-8',
    columns
      ? '@[60rem]:flex-row @[60rem]:items-center @[60rem]:gap-5'
      : 'md:flex-row md:items-center md:gap-5',
    className,
  );
}
