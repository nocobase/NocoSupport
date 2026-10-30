import type { DatabaseManager } from '@nocobase/db';
import type { LifecycleRuntime } from '@nocobase/lifecycle';
import type { Hono, MiddlewareHandler } from 'hono';

import { TICKET_LIFECYCLE } from '../../lifecycles/tickets.js';
import { TICKETS_RESOURCE } from '../../support/resources.js';
import { recordLifecycleRoutes } from './lifecycle-routes.js';
import type { SupportEnv } from './shared.js';
import { handleDenied, ticketNotFound, ticketPolicy } from './ticket-access.js';

/** The lifecycle hook's routes for tickets, under `/lifecycles/tickets`. */
export function ticketLifecycleRoutes(
  database: DatabaseManager,
  runtime: () => LifecycleRuntime,
  authenticate: MiddlewareHandler,
  authorization: MiddlewareHandler,
): Hono<SupportEnv> {
  return recordLifecycleRoutes(
    {
      lifecycle: TICKET_LIFECYCLE,
      collection: 'tickets',
      resource: TICKETS_RESOURCE,
      noun: 'Ticket',
      policy: ticketPolicy,
      notFound: ticketNotFound,
      handleDenied,
      deniedCode: 'TICKET_HANDLE_DENIED',
    },
    database,
    runtime,
    authenticate,
    authorization,
  );
}
