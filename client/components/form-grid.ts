/**
 * Classes for a dialog's `FieldGroup` that set its fields two to a row from `sm` up, so a short form stays short.
 * A field takes the whole row when it holds long text (a textarea or a rich editor) or is marked `data-wide`, and so
 * does anything in the group that is not a field: an alert, a hint, a nested group. Below `sm` the group stays one
 * column.
 */
export const FIELD_GRID =
  'sm:grid sm:grid-cols-2 sm:gap-x-4 sm:[&>:not([data-slot=field])]:col-span-2 sm:[&>:has(textarea,[contenteditable])]:col-span-2 sm:[&>[data-wide]]:col-span-2';
