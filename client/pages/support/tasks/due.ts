// The due time's input rules (design §3.11), shared by New task and the task page's popover.

/** The time a due date gets when it is picked with the time empty (design §3.11 rule 1, confirmed by the user). */
export const DEFAULT_DUE_TIME = '18:00';

export interface DueValue {
  readonly date: Date | undefined;
  /** `HH:mm`, or empty. */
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
    time: `${pad(at.getHours())}:${pad(at.getMinutes())}`,
  };
}

/** The moment the inputs name, or null when they are incomplete. */
export function dueMoment(value: DueValue): Date | null {
  if (!value.date || !/^\d{2}:\d{2}$/u.test(value.time)) return null;
  const [hours, minutes] = value.time.split(':').map(Number);
  const at = new Date(value.date);
  at.setHours(hours ?? 0, minutes ?? 0, 0, 0);
  return at;
}

/**
 * The due time to send, or the field errors (design §3.11 rules 2–4): nothing at all is no due time; a time without a
 * date wants the date, a date without a time wants the time.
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
