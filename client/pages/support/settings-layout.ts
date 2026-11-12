// How a channel's settings page is laid out: the page's full width, each part (connection, groups, automatic replies,
// anything a channel adds) a card of its own, and a form's fields two to a row.

/** One part of a channel's settings page, as a card across the page. */
export const settingsCard =
  'mb-6 flex flex-col gap-4 rounded-xl border bg-card p-4 sm:p-5';

/**
 * A form's fields two to a row from small screens up. Anything that is not a plain field, such as the setup guide, a
 * switch, an error or the buttons, takes a row of its own.
 */
export const twoColumnFields =
  'grid gap-x-6 gap-y-5 sm:grid-cols-2 sm:[&>*:not([data-slot=field])]:col-span-2 sm:[&>[data-orientation=horizontal]]:col-span-2';
