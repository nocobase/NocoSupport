import { createContext, useContext } from 'react';

import { statusOf, reasonOf } from '../pages/support/errors.js';

/** `GET /portal/me`: who the customer is, for the header, the list and the account page (portal design §3.1). */
export interface PortalMe {
  readonly contact: {
    readonly id: string;
    readonly name: string;
    readonly email: string | null;
  };
  readonly company: {
    readonly id: string;
    readonly name: string;
    readonly shareTickets: boolean;
  };
}

export interface PortalContextValue {
  /** Undefined while loading or after a failure. */
  readonly me: PortalMe | undefined;
  readonly meError: unknown;
  readonly reloadMe: () => void;
  /** A portal call answered 403 `PORTAL_ACCESS_DENIED`: the layout shows the access-ended page (§3.5). */
  readonly accessEnded: () => void;
}

export const PortalContext = createContext<PortalContextValue>({
  me: undefined,
  meError: undefined,
  reloadMe: () => undefined,
  accessEnded: () => undefined,
});

export function usePortal(): PortalContextValue {
  return useContext(PortalContext);
}

/** Whether an error is the portal as a whole being off. */
export function isPortalClosed(error: unknown): boolean {
  return statusOf(error) === 403 && reasonOf(error) === 'PORTAL_CLOSED';
}

/** Whether an error is the portal refusing this person altogether (access off, company inactive, or the portal off). */
export function isAccessDenied(error: unknown): boolean {
  return (
    isPortalClosed(error) ||
    (statusOf(error) === 403 && reasonOf(error) === 'PORTAL_ACCESS_DENIED')
  );
}

/** Whether an error is the company no longer sharing tickets (the My company's tab, §3.2). */
export function isSharingOff(error: unknown): boolean {
  return statusOf(error) === 403 && reasonOf(error) === 'PORTAL_SHARING_OFF';
}
