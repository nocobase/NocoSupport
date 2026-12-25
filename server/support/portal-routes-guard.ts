import { createHash } from 'node:crypto';

import {
  authenticationToken,
  isServiceAccount,
} from '@nocobase/app-plugin-authentication/server';
import type { Application } from '@nocobase/app-server/application';
import {
  ApiError,
  apiErrorHandler,
  type AppHttpMiddleware,
  defineHttpMiddleware,
} from '@nocobase/app-server/router';
import { normalizeBasePath } from '@nocobase/app-server/support';
import { APIError } from 'better-auth/api';
import type { Context } from 'hono';

import { SUPPORT_DOMAIN } from './portal.js';
import {
  apiAccessCheck,
  customerAccountCheck,
  PORTAL_ACCOUNT_NOT_ALLOWED,
} from './portal-guard.js';

/**
 * What a customer's portal session or a company's API key may ask for under `/api`, each with everything below it: the
 * portal, the help center and the web form, and what the pages need to sign in and to keep the person's language and
 * appearance. Each of these decides for itself who may call it; the API channel's own routes admit only its keys.
 */
const OPEN_API_PATHS: readonly string[] = [
  '/api/portal',
  '/api/integration',
  '/api/uploadPolicy',
  '/api/supportFiles',
  '/api/publicHelp',
  '/api/publicForm',
  '/api/auth',
  '/api/authentication/capabilities',
  // The page reads its own permissions while starting; a customer has none.
  '/api/authorization/permissions',
  '/api/users/me/preferences',
  '/api/i18n',
  '/api/demoMode/accounts',
  '/api/demoMode/status',
  '/api/healthz',
];

const isOpen = (path: string): boolean =>
  OPEN_API_PATHS.some((open) => path === open || path.startsWith(`${open}/`));

/** How long a credential found to be a colleague's is not looked up again, and how many are remembered. */
const REMEMBER_MS = 60_000;
const MOST_REMEMBERED = 5_000;

/**
 * Keeps the two kinds of outside account to their own routes: a customer's portal account and the service account behind
 * a company's API key. To the framework and the plugins both are signed-in people, and what checks a session and not a
 * permission, such as the API document, the command manifest or the notification lists, would answer them. So
 * everything under `/api` but `OPEN_API_PATHS` is refused before its handler: a customer with 403
 * `PORTAL_ACCOUNT_NOT_ALLOWED`, that service account with 403 `SCOPED_KEY_FORBIDDEN`, as `auth.required()` answers it. A
 * colleague, a key issued under System settings › API keys, which its own grants hold, a visitor, and every request while the support provider has not filled the account check go through.
 *
 * A credential belongs to one account for its whole life and a colleague's account never becomes a customer's, so one
 * found to be a colleague's is remembered for a minute rather than read from the database on every request.
 */
export function portalAccountRoutesGuard(): AppHttpMiddleware<Application> {
  return defineHttpMiddleware({
    name: 'app/support-portal-account-routes',
    register(router, app) {
      const colleagues = new Map<string, number>();
      const base = normalizeBasePath(
        app.config.get<string>('app.internalBasePath') ?? '',
      );
      const refused = (context: Context, reason: string, message: string) =>
        // Application middleware runs outside the API router's error handler, so it answers the error itself.
        apiErrorHandler(
          new ApiError({
            status: 'PERMISSION_DENIED',
            reason,
            domain: SUPPORT_DOMAIN,
            message,
          }),
          context,
        );
      router.use('/api/*', async (context: Context, next) => {
        const { path } = context.req;
        const check = customerAccountCheck.current;
        if (
          !check ||
          isOpen(
            base && path.startsWith(`${base}/`)
              ? path.slice(base.length)
              : path,
          ) ||
          !app.container.has(authenticationToken)
        )
          return next();
        const { headers } = context.req.raw;
        const credential = ['cookie', 'authorization', 'x-api-key']
          .map((name) => headers.get(name) ?? '')
          .join('\n');
        if (!credential.trim()) return next();
        const key = createHash('sha256').update(credential).digest('base64');
        const now = Date.now();
        if ((colleagues.get(key) ?? 0) > now) return next();
        const session = await app.container
          .resolve(authenticationToken)
          .getSession(headers, { disableRefresh: true })
          .catch((error: unknown) => {
            // A credential that is not valid: the route answers it.
            if (error instanceof APIError) return null;
            throw error;
          });
        if (!session) return next();
        if (
          isServiceAccount(session.user) &&
          (await apiAccessCheck.current?.(session.user.id))
        )
          return refused(
            context,
            'SCOPED_KEY_FORBIDDEN',
            'An API access key can only use the integration API.',
          );
        if (await check(session.user.id))
          return refused(
            context,
            PORTAL_ACCOUNT_NOT_ALLOWED,
            'A customer portal account can only use the portal.',
          );
        colleagues.delete(key);
        // The oldest is first: a Map keeps the order of insertion.
        if (colleagues.size >= MOST_REMEMBERED)
          colleagues.delete(colleagues.keys().next().value!);
        colleagues.set(key, now + REMEMBER_MS);
        return next();
      });
    },
  });
}
