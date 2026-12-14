import { createContext } from 'react';

/**
 * Whether the form around a `TextField` has been submitted with required fields left empty: from then on each empty
 * required field says so under itself, in the interface language, until it is filled. A form provides it and checks
 * `emptyRequired` before it saves; outside such a form a required field is only marked so (`aria-required`).
 */
export const MissingRequiredContext = createContext(false);

/** The required fields of `form` that are empty and enabled, as the browser's own check would find them. */
export function emptyRequired(form: HTMLFormElement): HTMLInputElement[] {
  return [
    ...form.querySelectorAll<HTMLInputElement>('input[aria-required="true"]'),
  ].filter((input) => !input.disabled && input.value === '');
}
