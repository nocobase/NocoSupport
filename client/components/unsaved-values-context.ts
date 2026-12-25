import { createContext } from 'react';

/**
 * Provided by a route overlay so a `FeedbackForm` inside can report unsaved values (`values` and `savedValues`). The
 * overlay reads every registered form when the user tries to leave. Apart from the form, which the application's entry
 * would otherwise load for the overlay alone.
 */
export const UnsavedValuesContext = createContext<{
  readonly register: (unsaved: () => boolean) => () => void;
} | null>(null);
