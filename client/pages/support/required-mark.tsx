import type { ReactElement } from 'react';

/** The `*` after a required field's label (guideline T3.2); `aria-required` on the control says it to assistive tech. */
export function RequiredMark(): ReactElement {
  return (
    <span aria-hidden='true' className='text-destructive'>
      *
    </span>
  );
}
