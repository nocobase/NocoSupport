import { authenticationToken } from '@nocobase/app-plugin-authentication/server';
import type { Application } from '@nocobase/app-server/application';
import type { Context } from 'hono';
import {
  ApiError,
  apiErrorHandler,
  type AppHttpMiddleware,
  defineHttpMiddleware,
} from '@nocobase/app-server/router';

import { SUPPORT_DOMAIN } from './portal.js';
import {
  customerAccountCheck,
  PORTAL_ACCOUNT_NOT_ALLOWED,
} from './portal-guard.js';

/**
 * Keeps customer portal accounts out of the colleagues' plugin APIs that admit every signed-in person, such as the
 * Agents panel's models, chat settings and conversations: a customer's account is an ordinary person with no
 * permission set, and those routes check a session, not a role. A customer only uses the portal. A request from a
 * customer account under `paths` answers 403 `PORTAL_ACCOUNT_NOT_ALLOWED` before the plugin's handler; anyone else,
 * and every request while the support provider has not filled the account check, goes through.
 */
export function portalAccountRoutesGuard(
  paths: readonly string[],
): AppHttpMiddleware<Application> {
  return defineHttpMiddleware({
    name: 'app/support-portal-account-routes',
    register(router, app) {
      for (const path of paths)
        router.use(path, async (context, next) => {
          const check = customerAccountCheck.current;
          if (!check || !app.container.has(authenticationToken)) return next();
          const session = await app.container
            .resolve(authenticationToken)
            .getSession(context.req.raw.headers);
          // Application middleware runs outside the API router's error handler, so it answers the error itself.
          if (session && (await check(session.user.id)))
            return apiErrorHandler(
              new ApiError({
                status: 'PERMISSION_DENIED',
                reason: PORTAL_ACCOUNT_NOT_ALLOWED,
                domain: SUPPORT_DOMAIN,
                message: 'A customer portal account can only use the portal.',
              }),
              context as Context,
            );
          return next();
        });
    },
  });
}
