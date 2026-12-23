import { nameLimit, nameWidth, REQUEST_TEXT_MAX } from '../name-width.js';
import { MAX_DESCRIPTION } from './types.js';

/** Held as a ticket's description is, by width, and to what the approval takes. */
export function descriptionProblem(
  value: string,
  t: (key: string, options?: Record<string, unknown>) => string,
): string | undefined {
  if (nameWidth(value) > REQUEST_TEXT_MAX)
    return t('support.nameTooLong', nameLimit(REQUEST_TEXT_MAX));
  return value.length > MAX_DESCRIPTION
    ? t('support.tooLong', { max: MAX_DESCRIPTION })
    : undefined;
}
