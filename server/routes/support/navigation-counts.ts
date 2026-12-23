import {
  apiErrorResponses,
  apiValidator,
  dataResponse,
  describeRoute,
} from '@nocobase/app-server/router';
import { Hono, type MiddlewareHandler } from 'hono';
import { z } from 'zod';

import {
  NAVIGATION_COUNTS,
  type NavigationCountName,
} from '../../support/navigation-counts.js';
import type { SupportEnv } from './shared.js';

const NAMES = Object.keys(NAVIGATION_COUNTS) as [
  NavigationCountName,
  ...NavigationCountName[],
];

/** What a count's own request does not pass on: it reads, and has no body. */
const DROPPED_HEADERS = ['content-length', 'content-type', 'idempotency-key'];

/**
 * `GET /supportNavigationCounts`: the sidebar's counts in one request, instead of one request each. Each count is read
 * by sending its list's own request inside the server with the caller's credentials, so it is that list's total under
 * that list's permissions and nothing else; a count the caller may not read, or that failed, is left out, as the
 * sidebar shows nothing for it.
 */
export function navigationCountRoutes(
  authenticate: MiddlewareHandler,
  fetch: (request: Request, env: unknown) => Response | Promise<Response>,
): Hono<SupportEnv> {
  const routes = new Hono<SupportEnv>();
  routes.get(
    '/supportNavigationCounts',
    authenticate,
    describeRoute({
      'x-agent-read-opt-out':
        'The staff sidebar’s counts: read by the pages, and the same as the lists they total.',
      tags: ['Support'],
      summary: "Read the sidebar's counts",
      operationId: 'getSupportNavigationCounts',
      description:
        "The totals of the lists the staff sidebar counts, by entry: `myTickets` and the tickets' views of work (`tickets-unassigned`, `tickets-awaitingReply`, `tickets-breached`, `tickets-warning`), `tasks` (the caller's), `approvals` (waiting on the caller), `pendingMail`, `formRequests` and `knowledgeGaps`. Each is its list's `meta.total` under that list's own permissions; one the caller may not read, or that failed, is left out. `names` asks for some of them, all by default.",
      responses: {
        '200': dataResponse(
          z
            .partialRecord(z.enum(NAMES), z.number().int())
            .meta({ ref: 'SupportNavigationCounts' }),
        ),
        ...apiErrorResponses,
      },
    }),
    apiValidator(
      'query',
      z.object({
        names: z.string().max(512).optional().meta({
          description: 'Comma-separated count names; all if left out.',
        }),
      }),
    ),
    async (c) => {
      const asked = c.req.valid('query').names;
      const names = asked
        ? NAMES.filter((name) => asked.split(',').includes(name))
        : NAMES;
      const url = new URL(c.req.url);
      // The lists are this route's siblings under the same `/api` mount, wherever the application is served.
      const base = url.pathname.slice(
        0,
        url.pathname.length - 'supportNavigationCounts'.length,
      );
      const headers = new Headers(c.req.raw.headers);
      for (const name of DROPPED_HEADERS) headers.delete(name);
      const counts = await Promise.all(
        names.map(async (name) => {
          const { path, query } = NAVIGATION_COUNTS[name];
          const target = new URL(`${base}${path}`, url);
          for (const [key, value] of Object.entries({
            ...query,
            // Only the total: the list counts under its own permissions and filters, and reads no rows.
            countOnly: 'true',
          }))
            target.searchParams.set(key, value);
          try {
            const response = await fetch(
              new Request(target, { headers, signal: c.req.raw.signal }),
              c.env,
            );
            if (!response.ok) {
              await response.body?.cancel();
              return [];
            }
            const total = (
              (await response.json()) as { meta?: { total?: unknown } }
            ).meta?.total;
            return typeof total === 'number' ? [[name, total] as const] : [];
          } catch {
            return [];
          }
        }),
      );
      return c.json({ data: Object.fromEntries(counts.flat()) });
    },
  );
  return routes;
}
