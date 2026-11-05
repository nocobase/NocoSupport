// What the customer is told about where a ticket stands: the portal, the API and webhooks all say the same.

export const CUSTOMER_STATUSES = [
  'inProgress',
  'waitingForYou',
  'resolved',
  'closed',
] as const;
export type CustomerStatus = (typeof CUSTOMER_STATUSES)[number];

/** What the customer is told about where the ticket stands. */
export function customerStatus(
  status: unknown,
  substatusKey: string | undefined,
): CustomerStatus {
  if (status === 'done')
    return substatusKey === 'closed' ? 'closed' : 'resolved';
  if (status === 'paused' && substatusKey === 'waitingCustomer')
    return 'waitingForYou';
  return 'inProgress';
}
