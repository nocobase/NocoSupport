import type { Application } from '@nocobase/app-server/application';
import {
  type AppHttpMiddleware,
  defineHttpMiddleware,
} from '@nocobase/app-server/router';
import { normalizeBasePath } from '@nocobase/app-server/support';
import type { Context } from 'hono';

import type { SecurityConfig } from '../config/security.js';

/**
 * The pages another site may show in a frame whatever `security.frameAncestors` says: the public web form, which the
 * web form's settings hand out as embed code for a customer's own site. Paths are below the application's base path.
 */
export const FRAMEABLE_PAGES: readonly string[] = ['/support-request'];

/**
 * Whether a path below the base path, as sent and not decoded, is a page another site may frame, with or without a
 * trailing slash. Only the standard spelling counts: an encoded one such as `/support%2Drequest` is not the form.
 */
export function isFrameablePath(path: string): boolean {
  return FRAMEABLE_PAGES.some((page) => path === page || path === `${page}/`);
}

/** A request URL's path exactly as sent, percent-encoding and all; the WHATWG parser decodes nothing in it. */
function rawPathOf(url: string): string {
  try {
    return new URL(url).pathname;
  } catch {
    return url;
  }
}

/** The `frame-ancestors` sources of `security.frameAncestors`, or null when embedding is unrestricted. */
function frameSourcesOf(app: Application): string[] | null {
  const ancestors = app.config.get<SecurityConfig>('security')?.frameAncestors;
  if (!ancestors?.length) return null;
  return ancestors.map((source) =>
    source === 'self' || source === "'self'"
      ? "'self'"
      : new URL(source).origin,
  );
}

function applyHeaders(headers: Headers, sources: string[] | null): void {
  // Browsers never guess a response's type from its bytes, so a file served as text cannot run as script.
  headers.set('X-Content-Type-Options', 'nosniff');
  // Another site learns which site a link came from, never the page: its address can name a ticket.
  if (!headers.has('Referrer-Policy'))
    headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (!sources) return;
  // A response that names its own framing rule keeps it. One with another policy, such as a sandboxed file, keeps
  // that and gains the directive.
  const policy = headers.get('Content-Security-Policy');
  if (
    headers.has('X-Frame-Options') ||
    (policy && /(?:^|[;,])\s*frame-ancestors(?:\s|[;,]|$)/iu.test(policy))
  )
    return;
  const directive = `frame-ancestors ${sources.join(' ')}`;
  headers.set(
    'Content-Security-Policy',
    policy ? `${policy}; ${directive}` : directive,
  );
  // The older header can only say "this site"; with other sites allowed it would shut them out.
  if (sources.every((source) => source === "'self'"))
    headers.set('X-Frame-Options', 'SAMEORIGIN');
}

/**
 * Application change: the security headers every response carries, which the template does not set — `nosniff` and
 * a referrer policy on all of them and, when `security.frameAncestors` lists the sites that may embed the application, a `frame-ancestors`
 * policy on all but the frameable pages. Without that setting any site may embed it, as in NocoCRM and NocoITAM. It is
 * the one middleware installed on every path, because these headers belong to every response rather than to the
 * routes that own a path; it authenticates and authorizes nothing.
 */
export function securityHeaders(): AppHttpMiddleware<Application> {
  return defineHttpMiddleware({
    name: 'app/security-headers',
    register(router, app) {
      const sources = frameSourcesOf(app);
      router.use('*', async (context, next) => {
        await next();
        // A WebSocket upgrade answers with no ordinary response to decorate.
        if (context.res.status === 101) return;
        const base = normalizeBasePath(
          app.config.get<string>('app.internalBasePath') ?? '',
        );
        // The path as the browser sent it, still encoded. Hono's `req.path` is decoded, so `/support%2Drequest`
        // would match the form there while the browser, and the client's router, see another page: only the form's
        // standard addresses are exempt.
        const path = rawPathOf(context.req.url);
        const below =
          base && (path === base || path.startsWith(`${base}/`))
            ? path.slice(base.length) || '/'
            : path;
        const allowed = isFrameablePath(below) ? null : sources;
        try {
          applyHeaders(context.res.headers, allowed);
        } catch {
          // A response passed through from elsewhere, such as the Vite dev server's, has immutable headers: copy it.
          (context as Context).res = new Response(
            context.res.body,
            context.res,
          );
          applyHeaders(context.res.headers, allowed);
        }
      });
    },
  });
}
