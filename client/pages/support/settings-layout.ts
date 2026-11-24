// How a settings page is laid out: a column of a width that reads well, centred in the page with the room left over at
// its sides, each part (connection, groups, automatic replies, anything a channel adds) a card of its own, and a form's
// fields two to a row.

/**
 * A settings page's container on its own page: a form is read down, not across, so on a wide screen it keeps to a
 * centred column and leaves the sides empty, where the page's full width drew every card and line of help text out.
 * Every page under System settings takes it from the shell without asking (`PageContainerClassContext`, provided by
 * `AppLayout`), lists included; the pages of the agents' section of the sidebar pass it themselves, the Agents
 * plugin's own through `inSettingsColumn` in `agent/plugin-page.tsx`. Elsewhere a list or a table keeps the full
 * width. In a drawer the drawer sets the width (`SETTINGS_IN_DRAWER`).
 */
export const settingsPage = 'mx-auto max-w-5xl';

/** One part of a channel's settings page, as a card across the page. */
export const settingsCard =
  'mb-6 flex flex-col gap-4 rounded-xl border bg-card p-4 sm:p-5';

/**
 * A form's fields two to a row from small screens up. Anything that is not a plain field, such as the setup guide, a
 * switch, an error or the buttons, takes a row of its own.
 */
export const twoColumnFields =
  'grid gap-x-6 gap-y-5 sm:grid-cols-2 sm:[&>*:not([data-slot=field])]:col-span-2 sm:[&>[data-orientation=horizontal]]:col-span-2';
