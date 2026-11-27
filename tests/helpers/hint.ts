import { waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect } from 'vitest';

/** The open tooltip's text, or null. */
function openHint(): string | null {
  return (
    document.querySelector('[data-slot="tooltip-content"][data-open]')
      ?.textContent ?? null
  );
}

/**
 * What a `Hint` (or another tooltip) says about `element`: hovers it, reads the tooltip it opens and moves away again,
 * as a person reads one. Where a native `title` was read before, this reads what replaced it.
 */
export async function hintOf(element: Element): Promise<string> {
  const user = userEvent.setup();
  await user.hover(element);
  let text: string | null = null;
  await waitFor(() => {
    text = openHint();
    expect(text).not.toBeNull();
  });
  await user.unhover(element);
  await waitFor(() => expect(openHint()).toBeNull());
  return text!;
}
