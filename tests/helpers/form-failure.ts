import { expect } from 'vitest';

/** A failed save is said above the form's first field, and takes the focus so it is in view (guideline T3.6). */
export function expectFailureAbove(
  message: HTMLElement,
  firstField: HTMLElement,
): void {
  expect(
    message.compareDocumentPosition(firstField) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(document.activeElement?.contains(message)).toBe(true);
}
