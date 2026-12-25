// Keeps customer portal accounts out of what Better Auth offers every signed-in person: managing API keys (a key
// acts as its owner) and approving another device's sign-in (which issues that device a session). A customer signs
// in to the portal in a browser and does nothing else with their account.
//
// Better Auth's configuration is built before the application's services exist, so the check that tells a customer
// account from a colleague is a slot the support provider fills at boot, as the API keys plugin does for its own
// creation policy. While the slot is empty — a test scope without the provider — nobody is refused.

import {
  isDeviceApprovalPath,
  isKeyManagementPath,
} from '@nocobase/app-plugin-api-keys/server';
import type { BetterAuthPlugin } from 'better-auth';
import {
  APIError,
  createAuthMiddleware,
  getSessionFromCtx,
} from 'better-auth/api';

export const PORTAL_ACCOUNT_NOT_ALLOWED = 'PORTAL_ACCOUNT_NOT_ALLOWED';

/** Whether a user is a customer portal account; filled by the support provider. */
export const customerAccountCheck: {
  current: ((userId: string) => Promise<boolean>) | null;
} = { current: null };

/** Whether a user is the service account behind a company's API access; filled by the support provider. */
export const apiAccessCheck: {
  current: ((userId: string) => Promise<boolean>) | null;
} = { current: null };

/**
 * Refuses API key management and device approval to customer portal accounts with 403
 * `PORTAL_ACCOUNT_NOT_ALLOWED`. It runs before the `api-key` authenticator's plugin, so the
 * refusal comes before the key plugin's own hooks.
 */
export function portalAccountGuard(): BetterAuthPlugin {
  return {
    id: 'nocosupport-portal-account-guard',
    hooks: {
      before: [
        {
          matcher: (context) =>
            isKeyManagementPath(context.path ?? '') ||
            isDeviceApprovalPath(context.path ?? ''),
          handler: createAuthMiddleware(async (context) => {
            const check = customerAccountCheck.current;
            if (!check) return;
            const session = await getSessionFromCtx(context);
            if (session && (await check(session.user.id)))
              throw new APIError('FORBIDDEN', {
                code: PORTAL_ACCOUNT_NOT_ALLOWED,
                message:
                  'A customer portal account cannot manage API keys or approve device sign-ins.',
              });
          }),
        },
      ],
    },
  };
}
