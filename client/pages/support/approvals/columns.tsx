/**
 * What the approvals list may sort by, by the server's sort names: the URL keeps one of these (`sort=submittedAt`). The
 * list offers its orders from a menu (`list.tsx`); the amount stays sortable for an address that still asks for it.
 */
export const APPROVAL_SORTABLE = [
  'number',
  'amount',
  'status',
  'submittedAt',
  'updatedAt',
] as const;
