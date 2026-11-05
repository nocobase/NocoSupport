import type { TicketStatusKey } from '../tickets/ticket-statuses.js';

export type FlowTransition =
  'customerReplied' | 'wake' | 'autoClose' | 'reopen' | 'customerResolved';

/** Who makes each change, by the colour of its line. */
export const FLOW_TONES: Readonly<Record<FlowTransition, 'info' | 'warning'>> =
  {
    customerReplied: 'info',
    reopen: 'info',
    customerResolved: 'info',
    wake: 'warning',
    autoClose: 'warning',
  };

/** The parameter group a line's chip opens, when the change has one. */
export const FLOW_PARAMETER_GROUPS: Readonly<
  Partial<Record<FlowTransition, string>>
> = {
  autoClose: 'waitingCustomer',
  reopen: 'reopening',
};

export interface FlowRoute {
  readonly transition: FlowTransition;
  readonly from: readonly TicketStatusKey[];
  readonly to: TicketStatusKey;
}

/**
 * Every change no person makes by choosing a status. This restates `server/lifecycles/tickets.ts` and the portal's reply
 * route (`server/routes/support/portal.ts`) by hand, at the level of statuses, where the lifecycle only knows its states;
 * `tests/client/support-ticket-settings.test.tsx` fails when a transition only server code fires is missing here.
 */
export function ticketFlowRoutes(
  parameters: Readonly<Record<string, unknown>>,
): readonly FlowRoute[] {
  return [
    {
      transition: 'customerReplied',
      from: ['waitingCustomer', 'scheduled'],
      to: 'pending',
    },
    { transition: 'wake', from: ['scheduled'], to: 'pending' },
    { transition: 'reopen', from: ['resolved', 'closed'], to: 'pending' },
    ...(parameters.waitingCustomerEnabled === false
      ? []
      : [
          {
            transition: 'autoClose' as const,
            from: ['waitingCustomer' as const],
            to: 'closed' as const,
          },
        ]),
    {
      transition: 'customerResolved',
      from: ['pending', 'waitingCustomer', 'scheduled'],
      to: 'resolved',
    },
  ];
}
