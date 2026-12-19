import { lazy, Suspense, type ComponentProps, type ReactElement } from 'react';

import { Spinner } from '#components/ui/spinner';

// The trigger formats its own date. Only the open popover needs DayPicker.
const Calendar = lazy(async () => ({
  default: (await import('#components/ui/calendar')).Calendar,
}));

export function PopoverCalendar(
  props: ComponentProps<typeof Calendar>,
): ReactElement {
  return (
    <Suspense fallback={<Spinner />}>
      <Calendar {...props} />
    </Suspense>
  );
}
