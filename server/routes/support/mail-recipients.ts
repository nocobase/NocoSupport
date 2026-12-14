import {
  apiErrorResponse,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  describeRoute,
  executeIdempotentMutation,
} from '@nocobase/app-server/router';
import type { DatabaseManager } from '@nocobase/db';
import { Hono, type MiddlewareHandler } from 'hono';
import { z } from 'zod';

import {
  readMailRecipients,
  setMailCc,
} from '../../support/mail-recipients.js';
import { userIdOf, type SupportEnv } from './shared.js';
import { IdempotencyHeader } from './ticket-schemas.js';
import {
  denied,
  reachesTicket,
  ticketNotFound,
  ticketPolicy,
  type TicketAction,
} from './ticket-access.js';

const tags = ['Support mail'];
const Id = z.string().min(1).max(255);
const TicketParams = z.object({ ticketId: Id });
const Recipient = z.object({
  contactId: Id.nullable(),
  name: z.string(),
  address: z.string(),
});
const RecipientsView = z.object({
  mailbox: z
    .object({ name: z.string(), address: z.string(), enabled: z.boolean() })
    .nullable()
    .meta({
      description:
        'The mailbox replies go from; one not enabled keeps what is written and sends it once enabled again.',
    }),
  to: Recipient.nullable(),
  cc: z.array(Recipient),
  options: z.array(Recipient),
});
const CcInput = z.object({
  cc: z
    .array(
      z.object({
        address: z.string().trim().email().max(320),
        name: z.string().max(255).optional(),
      }),
    )
    .max(100),
});

/**
 * Who a ticket's mail replies go to and are copied to, read by anyone who may view the ticket and changed by anyone who
 * may handle it. A change holds for every later reply until the customer writes again.
 */
export function mailRecipientRoutes(
  database: DatabaseManager,
  authenticate: MiddlewareHandler,
  authorization: MiddlewareHandler,
  appName: string,
): Hono<SupportEnv> {
  const routes = new Hono<SupportEnv>();
  const ticketAccess =
    (action: TicketAction): MiddlewareHandler<SupportEnv> =>
    async (c, next) => {
      const ticketId = c.req.param('ticketId') ?? '';
      if (!(await ticketPolicy(c.get('authz'), action)))
        throw denied(
          'TICKET_MAIL_DENIED',
          'Access to ticket mail is not allowed.',
        );
      if (!(await reachesTicket(database, c.get('authz'), action, ticketId)))
        throw ticketNotFound(ticketId);
      return next();
    };

  routes.get(
    '/tickets/:ticketId/mailRecipients',
    authenticate,
    authorization,
    ticketAccess('view'),
    describeRoute({
      'x-agent-read-opt-out':
        'Channel and integration settings: administration only, closed to agent credentials.',
      tags,
      summary: "Read whom a ticket's mail replies go to and are copied to",
      operationId: 'getTicketMailRecipients',
      description:
        "Requires `support.tickets` `view` on the ticket. `cc` follows the customer's latest mail until a person changes it (`fromLatestMail`); `options` are the company's other contacts and the addresses its mail was copied to.",
      responses: {
        '200': dataResponse(RecipientsView),
        ...apiErrorResponses,
        '404': apiErrorResponse(404),
      },
    }),
    apiValidator('param', TicketParams),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      return c.json({
        data: await readMailRecipients(database.connection(), ticketId),
      });
    },
  );

  routes.put(
    '/tickets/:ticketId/mailRecipients/cc',
    authenticate,
    authorization,
    ticketAccess('handle'),
    describeRoute({
      tags,
      summary: "Set whom a ticket's mail replies are copied to",
      operationId: 'setTicketMailCc',
      description:
        'Requires `support.tickets` `handle` on the ticket. Any addresses, contact or not, copied until the customer writes again; copying never makes anyone a contact. A support mailbox is refused.',
      responses: {
        '200': dataResponse(RecipientsView),
        ...apiErrorResponses,
        '400': apiErrorResponse(400),
        '404': apiErrorResponse(404),
      },
    }),
    apiValidator('param', TicketParams),
    apiValidator('header', IdempotencyHeader),
    apiValidator('json', CcInput),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      const input = c.req.valid('json');
      const result = await executeIdempotentMutation({
        connection: database.connection(),
        key: c.req.valid('header')['idempotency-key'],
        principal: `${appName}:${userIdOf(c)}`,
        operation: `tickets:${ticketId}:mailCc`,
        input,
        authorize: () => undefined,
        authorizeReplay: async () => undefined,
        execute: (connection) => setMailCc(connection, ticketId, input),
      });
      return c.json({ data: result.data });
    },
  );

  return routes;
}
