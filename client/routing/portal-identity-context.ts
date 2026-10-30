import { createContext, useContext } from 'react';

/**
 * Who the signed-in person is to the customer portal (portal design §3.1): `portal` for a customer, `staff` for
 * everyone else. Presentation only — it picks the shell; the server alone decides what a person may do.
 */
export type PortalIdentityState =
  | { readonly status: 'loading' }
  | { readonly status: 'failed'; readonly retry: () => void }
  | { readonly status: 'portal' }
  | { readonly status: 'staff' };

export const PortalIdentityContext = createContext<PortalIdentityState>({
  status: 'staff',
});

export function usePortalIdentity(): PortalIdentityState {
  return useContext(PortalIdentityContext);
}

/** Where a customer lands, and where every non-portal route sends them. */
export const PORTAL_HOME = '/portal/tickets/mine';
