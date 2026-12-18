import type { Application } from '@nocobase/app-server/application';
import {
  type AppHttpMiddleware,
  defineHttpMiddleware,
} from '@nocobase/app-server/router';
import { normalizeBasePath } from '@nocobase/app-server/support';
import type { Context } from 'hono';

/**
 * The pages another site may show in a frame: the public web form, which the web form's settings hand out as embed
 * code for a customer's own site. Paths are below the application's base path.
 */
export const FRAMEABLE_PAGES: readonly string[] = ['/support-request'];

const FRAME_ANCESTORS = "frame-ancestors 'self'";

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

function applyHeaders(headers: Headers, frameable: boolean): void {
  // Browsers never guess a response's type from its bytes, so a file served as text cannot run as script.
  headers.set('X-Content-Type-Options', 'nosniff');
  if (frameable) return;
  // Every other response may be framed only by this application's own pages (clickjacking). A response that already
  // has a policy, such as a sandboxed file, keeps it and gains the directive unless it names its own.
  if (!headers.has('X-Frame-Options'))
    headers.set('X-Frame-Options', 'SAMEORIGIN');
  const policy = headers.get('Content-Security-Policy');
  if (!policy) headers.set('Content-Security-Policy', FRAME_ANCESTORS);
  else if (!/(?:^|;)\s*frame-ancestors\b/iu.test(policy))
    headers.set('Content-Security-Policy', `${policy}; ${FRAME_ANCESTORS}`);
}

/**
 * Application change: the security headers every response carries, which the template does not set — `nosniff` on
 * all of them, and `frame-ancestors 'self'` with `X-Frame-Options: SAMEORIGIN` on all but the frameable pages. It is
 * the one middleware installed on every path, because these headers belong to every response rather than to the
 * routes that own a path; it authenticates and authorizes nothing.
 */
export function securityHeaders(): AppHttpMiddleware<Application> {
  return defineHttpMiddleware({
    name: 'app/security-headers',
    register(router, app) {
      router.use('*', async (context, next) => {
        await next();
        // A WebSocket upgrade answers with no ordinary response to decorate.
        if (context.res.status === 101) return;
        const base = normalizeBasePath(
          app.config.get<string>('app.internalBasePath') ?? '',
        );
        // The path as the browser sent it, still encoded. Hono's `req.path` is decoded, so `/support%2Drequest`
        // would match the form there while the browser, and the client's router, see another page: only the form's
        // standard addresses may be framed.
        const path = rawPathOf(context.req.url);
        const below =
          base && (path === base || path.startsWith(`${base}/`))
            ? path.slice(base.length) || '/'
            : path;
        const frameable = isFrameablePath(below);
        try {
          applyHeaders(context.res.headers, frameable);
        } catch {
          // A response passed through from elsewhere, such as the Vite dev server's, has immutable headers: copy it.
          (context as Context).res = new Response(
            context.res.body,
            context.res,
          );
          applyHeaders(context.res.headers, frameable);
        }
      });
    },
  });
}
