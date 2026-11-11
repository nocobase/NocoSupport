// The due time's input rules (design §3.11), shared by New task and the task page's popover.

/**
 * The time is optional: a date alone is due by the end of that day, stored as 23:59:59 local, which a time input never
 * gives (it has no seconds). That second is how a stored due time reads as a date alone, with no column of its own.
 */
const END_OF_DAY = [23, 59, 59, 999] as const;

/** Whether a stored due time is a date alone: the end of its day where it was set. */
export function isDateOnlyDue(iso: string): boolean {
  const at = new Date(iso);
  return (
    at.getHours() === END_OF_DAY[0] &&
    at.getMinutes() === END_OF_DAY[1] &&
    at.getSeconds() === END_OF_DAY[2]
  );
}

/** A due time as text: the date alone when it has no time, else the date and time. */
export function dueText(
  format: {
    dateTime: (iso: string) => string;
    date: (value: string) => string;
  },
  iso: string,
): string {
  return isDateOnlyDue(iso) ? format.date(iso) : format.dateTime(iso);
}

/** A due time in full, for a `title`: the full date alone when it has no time. */
export function dueTitle(
  format: {
    fullDateTime: (iso: string) => string;
    fullDate: (iso: string) => string;
  },
  iso: string,
): string {
  return isDateOnlyDue(iso) ? format.fullDate(iso) : format.fullDateTime(iso);
}

export interface DueValue {
  readonly date: Date | undefined;
  /** `HH:mm`, or empty for a date alone. */
  readonly time: string;
}

export interface DueErrors {
  readonly date?: string;
  readonly time?: string;
}

/** A stored due time as the two inputs show it, in local time. */
export function dueValueOf(iso: string | null): DueValue {
  if (!iso) return { date: undefined, time: '' };
  const at = new Date(iso);
  const pad = (value: number): string => String(value).padStart(2, '0');
  return {
    date: new Date(at.getFullYear(), at.getMonth(), at.getDate()),
    time: isDateOnlyDue(iso)
      ? ''
      : `${pad(at.getHours())}:${pad(at.getMinutes())}`,
  };
}

/** The moment the inputs name: the end of the day for a date alone; null without a date or with half a time. */
export function dueMoment(value: DueValue): Date | null {
  if (!value.date) return null;
  const at = new Date(value.date);
  if (!value.time) {
    at.setHours(...END_OF_DAY);
    return at;
  }
  if (!/^\d{2}:\d{2}$/u.test(value.time)) return null;
  const [hours, minutes] = value.time.split(':').map(Number);
  at.setHours(hours ?? 0, minutes ?? 0, 0, 0);
  return at;
}

/**
 * The due time to send, or the field errors (design §3.11 rules 2–4): nothing at all is no due time; a time without a
 * date wants the date, and a date without a time is due by the end of that day.
 */
export function readDue(
  value: DueValue,
  t: (key: string) => string,
): { readonly iso: string | null } | { readonly errors: DueErrors } {
  if (!value.date && !value.time) return { iso: null };
  if (!value.date)
    return { errors: { date: t('tasks.dueInput.dateRequired') } };
  const at = dueMoment(value);
  if (!at) return { errors: { time: t('tasks.dueInput.timeRequired') } };
  return { iso: at.toISOString() };
}

/** Checks the inputs again as they change after a failed submit (T3.3): the errors the value still has. */
export function dueErrorsOf(
  value: DueValue,
  t: (key: string) => string,
): DueErrors {
  const read = readDue(value, t);
  return 'errors' in read ? read.errors : {};
}
