import { randomUUID } from 'node:crypto';

import type { UserAdministrationService } from '@nocobase/app-plugin-authentication';
import {
  ApiError,
  apiErrorResponse,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  describeRoute,
  emptyResponse,
} from '@nocobase/app-server/router';
import {
  isUniqueConstraintViolation,
  type DatabaseConnection,
  type DatabaseManager,
} from '@nocobase/db';
import { companyLogos } from '../../support/files.js';
import { CompanySummary } from './schemas.js';
import { ACK_LANGUAGES } from '../../support/acknowledgements.js';
import {
  IM_REPLY_TEXTS,
  ImReplyTexts,
  ownImReplies,
  readImAutoReplies,
} from '../../support/im-auto-replies.js';
import { Hono, type MiddlewareHandler } from 'hono';
import { z } from 'zod';

import type { MessagingChannel } from '@nocobase/app-plugin-messaging/server';
import type { WechatChannel } from '@nocobase/app-plugin-wechat/server';
import {
  IM_CHAT_SUBJECT,
  setChatContact,
} from '../../providers/support-im/ticket-handler.js';
import { IM_CHAT_CONTACTS } from '../../providers/support-im/values.js';
import type { SupportWhatsapp } from '../../providers/support-whatsapp.js';
import { toDate } from '../../support/ticket-rows.js';
import { IM_GROUPS_SETTINGS } from '../../support/resources.js';
import { imThreadClosed } from '../../support/im-outbox.js';
import {
  SUPPORT_CHANNEL_CONNECTIONS,
  supportChannelApp,
} from '../../support/channel-connection.js';
import {
  requireAnySettings,
  requireSettings,
  Search,
  str,
  SUPPORT_DOMAIN,
  type SupportEnv,
} from './shared.js';
import {
  denied,
  reachesTicket,
  ticketNotFound,
  ticketPolicy,
} from './ticket-access.js';

// What every group channel offers alike: which group is which company, under each channel's own address and permission,
// and on a ticket, how its replies to the group fared.

type Row = Record<string, unknown>;

const iso = (value: unknown): string | null =>
  toDate(value)?.toISOString() ?? null;

const Id = z.string().min(1).max(64);
const GroupView = z
  .strictObject({
    id: z.string(),
    chatId: z.string(),
    name: z.string().nullable(),
    external: z.boolean(),
    company: CompanySummary.pick({ id: true, name: true, logo: true })
      .nullable()
      .meta({ description: 'The bound company, with its logo.' }),
    contact: z.object({ id: z.string(), name: z.string() }).nullable(),
    waiting: z.number().int().meta({
      description: 'Messages kept until the group is bound.',
    }),
    failed: z.number().int().meta({
      description: 'Messages that could not be handled.',
    }),
    tickets: z.number().int().meta({
      description: 'Tickets opened from the group, in any status.',
    }),
    openTickets: z.number().int().meta({
      description: 'Of those, the ones not yet done.',
    }),
    createdAt: z.string(),
  })
  .meta({ ref: 'SupportImGroup' });
const GroupParams = z.object({ groupId: Id });
const BindInput = z.strictObject({
  companyId: Id,
  // Only for someone the channel cannot name: everyone else's tickets go under the contact they are.
  contactId: Id.nullable().optional(),
});
const AutoRepliesView = z
  .strictObject({
    ackEnabled: z.boolean().meta({
      description: 'Whether a new ticket is acknowledged in its thread.',
    }),
    texts: z
      .record(
        z.enum(IM_REPLY_TEXTS),
        z.record(z.enum(ACK_LANGUAGES), z.string()),
      )
      .meta({
        description:
          'Each automatic text in each of the twelve languages: `ack` (`{{number}}` the ticket’s number), `finished`, `unbound` (only on WhatsApp and WeChat) and `filesNotSent` (`{{count}}`). The customer is sent the one in their language, English when theirs is not known.',
      }),
  })
  .meta({ ref: 'SupportImAutoReplies' });
const AutoRepliesInput = z.strictObject({
  ackEnabled: z.boolean(),
  texts: ImReplyTexts,
});
const ContactOptionsQuery = z.object({ companyId: Id, q: Search });
const TicketParams = z.object({ ticketId: Id });
const RetryParams = z.object({ ticketId: Id, deliveryId: Id });
const DeliveryView = z.object({
  id: z.string(),
  kind: z.string(),
  entryId: z.string().nullable().meta({
    description: 'The reply it sends; null for an acknowledgement.',
  }),
  state: z.enum(['pending', 'processing', 'sent', 'failed']),
  attempts: z.number().int(),
  error: z.string().nullable(),
  createdAt: z.string(),
  sentAt: z.string().nullable(),
  text: z.string().nullable().meta({
    description:
      'What an acknowledgement said in the chat; null for a reply, whose text is its message.',
  }),
});
const TicketThread = z
  .strictObject({
    group: z.object({ name: z.string().nullable() }).nullable(),
    replyWindowUntil: z.string().nullable().meta({
      description:
        'On WhatsApp and WeChat, until when a reply can reach the customer: 24 and 48 hours from their last message. Null elsewhere.',
    }),
    replyWindowHours: z.number().nullable().meta({
      description: 'How long that window is. Null elsewhere.',
    }),
    replyMessagesLeft: z.number().nullable().meta({
      description:
        'On WeChat, how many more messages can reach the customer before they write again. Null elsewhere.',
    }),
    replyWindowOpen: z.boolean().nullable().meta({
      description: 'Whether that time is still ahead. Null elsewhere.',
    }),
    deliveries: z.array(DeliveryView),
    closed: z.boolean().meta({
      description:
        'Whether the thread was closed in the chat (a Feishu topic), so a reply has nowhere to go until it opens again.',
    }),
    bot: z.string().nullable().meta({
      description:
        'The name the customer sees replies from: the channel’s bot, or WhatsApp’s business account. Null where the channel keeps none.',
    }),
    colleagues: z
      .array(z.object({ entryId: z.string(), name: z.string().nullable() }))
      .meta({
        description:
          'Replies a colleague wrote in the customer’s group rather than here, with the name the channel gives them.',
      }),
    refusedFiles: z
      .array(
        z.object({
          entryId: z.string().nullable(),
          files: z.array(z.object({ name: z.string(), reason: z.string() })),
        }),
      )
      .meta({
        description:
          'Files a message brought that the ticket did not take, and why; `entryId` null for the message that opened the ticket.',
      }),
  })
  .meta({ ref: 'SupportTicketImThread' });

const TemplateComponents = z.array(
  z.object({
    type: z.string().optional(),
    format: z.string().optional(),
    text: z.string().optional(),
  }),
);
const TicketTemplate = z
  .object({
    id: z.string(),
    name: z.string(),
    language: z.string(),
    variables: z.array(z.string()),
    components: TemplateComponents,
  })
  .meta({ ref: 'SupportTicketTemplate' });

const groupNotFound = () =>
  new ApiError({
    status: 'NOT_FOUND',
    reason: 'IM_GROUP_NOT_FOUND',
    domain: SUPPORT_DOMAIN,
    message: 'The group does not exist.',
  });
const bindRefused = (field: string, message: string) =>
  new ApiError({
    status: 'INVALID_ARGUMENT',
    reason: 'IM_BINDING_INVALID',
    domain: SUPPORT_DOMAIN,
    message,
    fieldViolations: [
      { field, reason: 'IM_BINDING_INVALID', description: message },
    ],
  });

export interface ImGroupRouteDeps {
  database: DatabaseManager;
  authenticate: MiddlewareHandler;
  authorization: MiddlewareHandler;
  accounts: UserAdministrationService;
  /** The channel's path under `/api`, such as `supportFeishu`. */
  base: string;
  /** What its operation ids are built from. */
  operation: string;
  /** Its settings item, such as `support.feishu`. */
  settings: string;
  service: () => MessagingChannel;
  tag: string;
}

export function imGroupRoutes(deps: ImGroupRouteDeps): Hono<SupportEnv> {
  const { database, authenticate, authorization, base, operation, settings } =
    deps;
  const root = (): DatabaseConnection => database.connection();
  const routes = new Hono<SupportEnv>();
  const tags = [deps.tag];
  const provider = () => deps.service().platform;
  const connectionId = () => deps.service().connectionId;
  // The groups themselves are daily work, on the channel's page under Support > Channels: the channel's settings item
  // or the group chats item admits it. A person channel's (WhatsApp, WeChat) are its customers, managed the same way.
  const requireGroups = (action: 'read' | 'update') =>
    requireAnySettings([settings, IM_GROUPS_SETTINGS], action);
  const requires = (action: 'read' | 'update') =>
    `Requires \`${settings}\` or \`${IM_GROUPS_SETTINGS}\` \`${action}\`.`;

  const groupView = async (row: Row) => {
    const companyId =
      row.subjectType === IM_CHAT_SUBJECT && row.subjectId
        ? str(row.subjectId)
        : null;
    const [company, contact, counts, tickets] = await Promise.all([
      companyId
        ? root()
            .query.selectFrom('companies')
            .select(['id', 'name', 'logoFileId'])
            .where('id', '=', companyId)
            .executeTakeFirst()
        : undefined,
      // Its default contact, kept by support beside the chat.
      root()
        .query.selectFrom(`${IM_CHAT_CONTACTS} as d`)
        .innerJoin('contacts', 'contacts.id', 'd.contactId')
        .select(['contacts.id', 'contacts.name'])
        .where('d.id', '=', str(row.id))
        .executeTakeFirst(),
      root()
        .query.selectFrom('messagingInbound')
        .select('state')
        .where('platform', '=', provider())
        .where('connectionId', '=', connectionId())
        .where('chatId', '=', str(row.chatId))
        .where('state', 'in', ['waiting', 'failed'])
        .execute(),
      // The tickets its threads opened, each once however many threads it has.
      root()
        .query.selectFrom('messagingThreads')
        .innerJoin('tickets', 'tickets.id', 'messagingThreads.subjectId')
        .select(['tickets.id', 'tickets.status'])
        .where('messagingThreads.subjectType', '=', 'ticket')
        .where('messagingThreads.platform', '=', provider())
        .where('messagingThreads.connectionId', '=', connectionId())
        .where('messagingThreads.chatId', '=', str(row.chatId))
        .execute(),
    ]);
    const ticketStatus = new Map(
      tickets.map((ticket) => [str(ticket.id), str(ticket.status)]),
    );
    const named = (value: Row | undefined) =>
      value ? { id: str(value.id), name: str(value.name) } : null;
    const logos = company ? await companyLogos(root(), [company]) : null;
    return {
      id: str(row.id),
      chatId: str(row.chatId),
      name: row.name ? str(row.name) : null,
      external: Boolean(row.external),
      company: company
        ? { ...named(company)!, logo: logos?.get(str(company.id)) ?? null }
        : null,
      contact: named(contact),
      waiting: counts.filter(({ state }) => state === 'waiting').length,
      failed: counts.filter(({ state }) => state === 'failed').length,
      tickets: ticketStatus.size,
      openTickets: [...ticketStatus.values()].filter(
        (status) => status !== 'done',
      ).length,
      createdAt: iso(row.createdAt) ?? '',
    };
  };

  const readGroup = async (groupId: string): Promise<Row> => {
    const row = await root()
      .query.selectFrom('messagingChats')
      .selectAll()
      .where('id', '=', groupId)
      .where('platform', '=', provider())
      .where('connectionId', '=', connectionId())
      .executeTakeFirst();
    if (!row) throw groupNotFound();
    return row;
  };

  routes.get(
    `/${base}/groups`,
    authenticate,
    authorization,
    requireGroups('read'),
    describeRoute({
      'x-agent-read-opt-out':
        'Channel and integration settings: administration only, closed to agent credentials.',
      tags,
      summary: 'List the groups the bot was mentioned in',
      operationId: `list${operation}Groups`,
      description: `A group appears the first time someone mentions the bot in it. A bounded configuration list, newest first. ${requires('read')}`,
      responses: {
        '200': dataResponse(z.array(GroupView)),
        ...apiErrorResponses,
      },
    }),
    async (c) => {
      const rows = await root()
        .query.selectFrom('messagingChats')
        .selectAll()
        .where('platform', '=', provider())
        .where('connectionId', '=', connectionId())
        .orderBy('createdAt', 'desc')
        .orderBy('id', 'asc')
        .limit(500)
        .execute();
      return c.json({
        data: await Promise.all(rows.map(groupView)),
        meta: { total: rows.length },
      });
    },
  );

  routes.get(
    `/${base}/companyOptions`,
    authenticate,
    authorization,
    requireGroups('update'),
    describeRoute({
      'x-agent-read-opt-out':
        'Channel and integration settings: administration only, closed to agent credentials.',
      tags,
      summary: 'List companies to bind a group to',
      operationId: `list${operation}CompanyOptions`,
      description: `One short page of active companies, by name. ${requires('update')}`,
      responses: {
        '200': dataResponse(
          CompanySummary.pick({ id: true, name: true, logo: true }).array(),
        ),
        ...apiErrorResponses,
      },
    }),
    apiValidator('query', z.object({ q: Search })),
    async (c) => {
      const { q } = c.req.valid('query');
      let query = root()
        .query.selectFrom('companies')
        .select(['id', 'name', 'logoFileId'])
        .where('status', '=', 'active');
      // Lower-cased on both sides: LIKE ignores case on SQLite and MySQL but not on PostgreSQL.
      if (q)
        query = query.where((eb) =>
          eb(eb.fn.lower('name'), 'like', `%${q.toLowerCase()}%`),
        );
      const rows = await query.orderBy('name', 'asc').limit(20).execute();
      // With its logo, as every company picker shows one.
      const logos = await companyLogos(root(), rows);
      return c.json({
        data: rows.map((row) => ({
          id: str(row.id),
          name: str(row.name),
          logo: logos.get(str(row.id)) ?? null,
        })),
        meta: { total: rows.length },
      });
    },
  );

  routes.get(
    `/${base}/contactOptions`,
    authenticate,
    authorization,
    requireGroups('update'),
    describeRoute({
      'x-agent-read-opt-out':
        'Channel and integration settings: administration only, closed to agent credentials.',
      tags,
      summary: 'List a company’s contacts',
      operationId: `list${operation}ContactOptions`,
      description: `One short page of the people who work there, by name. ${requires('update')}`,
      responses: {
        '200': dataResponse(
          z.array(z.object({ id: z.string(), name: z.string() })),
        ),
        ...apiErrorResponses,
      },
    }),
    apiValidator('query', ContactOptionsQuery),
    async (c) => {
      const { companyId, q } = c.req.valid('query');
      let query = root()
        .query.selectFrom('contacts')
        .select(['id', 'name'])
        .where('companyId', '=', companyId)
        .where('employed', '=', true);
      // Lower-cased on both sides: LIKE ignores case on SQLite and MySQL but not on PostgreSQL.
      if (q)
        query = query.where((eb) =>
          eb(eb.fn.lower('name'), 'like', `%${q.toLowerCase()}%`),
        );
      const rows = await query.orderBy('name', 'asc').limit(20).execute();
      return c.json({
        data: rows.map((row) => ({ id: str(row.id), name: str(row.name) })),
        meta: { total: rows.length },
      });
    },
  );

  routes.put(
    `/${base}/groups/:groupId/binding`,
    authenticate,
    authorization,
    requireGroups('update'),
    describeRoute({
      tags,
      summary: 'Bind a group to a company',
      operationId: `bind${operation}Group`,
      description: `Tickets from this group belong to this company and this contact, and what waited for the binding is picked up. ${requires('update')}`,
      responses: {
        '200': dataResponse(GroupView),
        ...apiErrorResponses,
        '404': apiErrorResponse(404),
        '400': apiErrorResponse(
          400,
          'The company is not active, or the contact does not work there (`IM_BINDING_INVALID`).',
        ),
      },
    }),
    apiValidator('param', GroupParams),
    apiValidator('json', BindInput),
    async (c) => {
      const { groupId } = c.req.valid('param');
      const input = c.req.valid('json');
      const group = await readGroup(groupId);
      const [company, contact] = await Promise.all([
        root()
          .query.selectFrom('companies')
          .select('status')
          .where('id', '=', input.companyId)
          .executeTakeFirst(),
        input.contactId
          ? root()
              .query.selectFrom('contacts')
              .select(['companyId', 'employed'])
              .where('id', '=', input.contactId)
              .executeTakeFirst()
          : null,
      ]);
      if (company?.status !== 'active')
        throw bindRefused('companyId', 'Choose an active company.');
      // A group names each writer's contact itself; a one-to-one conversation is its contact.
      if (
        (input.contactId || !deps.service().byPerson) &&
        (contact?.companyId !== input.companyId || !contact.employed)
      )
        throw bindRefused('contactId', 'Choose a contact of this company.');
      await root().transaction(async (connection) => {
        await deps.service().bindChat(connection, str(group.chatId), {
          type: IM_CHAT_SUBJECT,
          id: input.companyId,
        });
        await setChatContact(connection, groupId, input.contactId ?? null);
      });
      await deps.service().requeueChat(str(group.chatId));
      return c.json({ data: await groupView(await readGroup(groupId)) });
    },
  );

  routes.get(
    `/${base}/autoReplies`,
    authenticate,
    authorization,
    requireSettings(settings, 'read'),
    describeRoute({
      'x-agent-read-opt-out':
        'Channel and integration settings: administration only, closed to agent credentials.',
      tags,
      summary: 'Read what the bot says by itself',
      operationId: `get${operation}AutoReplies`,
      description: `Requires \`${settings}\` \`read\`.`,
      responses: {
        '200': dataResponse(AutoRepliesView),
        ...apiErrorResponses,
      },
    }),
    async (c) => c.json({ data: await readImAutoReplies(root(), provider()) }),
  );

  routes.put(
    `/${base}/autoReplies`,
    authenticate,
    authorization,
    requireSettings(settings, 'update'),
    describeRoute({
      tags,
      summary: 'Change what the bot says by itself',
      operationId: `update${operation}AutoReplies`,
      description: `A text left out, emptied or as shipped follows NocoSupport's. Requires \`${settings}\` \`update\`.`,
      responses: {
        '200': dataResponse(AutoRepliesView),
        ...apiErrorResponses,
      },
    }),
    apiValidator('json', AutoRepliesInput),
    async (c) => {
      const input = c.req.valid('json');
      const now = new Date();
      const values = {
        ackEnabled: input.ackEnabled,
        texts: ownImReplies(input.texts),
        updatedAt: now,
      };
      const update = async (): Promise<boolean> => {
        const updated = await root()
          .query.updateTable('supportImAutoReplies')
          .set(values)
          .where('provider', '=', provider())
          .execute();
        return Number(updated.updatedCount ?? 0) > 0;
      };
      if (!(await update()))
        try {
          await root()
            .query.insertInto('supportImAutoReplies')
            .values({
              id: randomUUID(),
              provider: provider(),
              createdAt: now,
              ...values,
            })
            .execute();
        } catch (error) {
          // Someone saved the first one at the same time: this one is the later of the two.
          if (!isUniqueConstraintViolation(error)) throw error;
          await update();
        }
      return c.json({ data: await readImAutoReplies(root(), provider()) });
    },
  );

  routes.delete(
    `/${base}/groups/:groupId`,
    authenticate,
    authorization,
    requireGroups('update'),
    describeRoute({
      tags,
      summary: 'Remove a group',
      operationId: `remove${operation}Group`,
      description: `For a group that is gone. What waits or failed in it and replies not yet sent there are dropped, and its tickets no longer reply into it; the tickets, their timelines and the replies already sent stay. Mentioned again, the group comes back unbound. ${requires('update')}`,
      responses: {
        '204': emptyResponse('The group is removed.'),
        ...apiErrorResponses,
        '404': apiErrorResponse(404),
      },
    }),
    apiValidator('param', GroupParams),
    async (c) => {
      const { groupId } = c.req.valid('param');
      const group = await readGroup(groupId);
      await deps.service().removeChat(str(group.chatId));
      return c.body(null, 204);
    },
  );

  routes.delete(
    `/${base}/groups/:groupId/binding`,
    authenticate,
    authorization,
    requireGroups('update'),
    describeRoute({
      tags,
      summary: 'Unbind a group',
      operationId: `unbind${operation}Group`,
      description: `New messages wait again; its tickets stay as they are, and replies on them still reach the group. ${requires('update')}`,
      responses: {
        '204': emptyResponse('The group is unbound.'),
        ...apiErrorResponses,
        '404': apiErrorResponse(404),
      },
    }),
    apiValidator('param', GroupParams),
    async (c) => {
      const { groupId } = c.req.valid('param');
      const group = await readGroup(groupId);
      await root().transaction(async (connection) => {
        await deps.service().bindChat(connection, str(group.chatId), null);
        await setChatContact(connection, groupId, null);
      });
      return c.body(null, 204);
    },
  );

  routes.post(
    `/${base}/groups/:groupId/retry`,
    authenticate,
    authorization,
    requireGroups('update'),
    describeRoute({
      tags,
      summary: 'Try a group’s failed messages again',
      operationId: `retry${operation}Group`,
      description: `${requires('update')}`,
      responses: {
        '200': dataResponse(GroupView),
        ...apiErrorResponses,
        '404': apiErrorResponse(404),
      },
    }),
    apiValidator('param', GroupParams),
    async (c) => {
      const { groupId } = c.req.valid('param');
      const group = await readGroup(groupId);
      await deps.service().requeueChat(str(group.chatId));
      return c.json({ data: await groupView(await readGroup(groupId)) });
    },
  );

  return routes;
}

const REPLY_WINDOW_HOURS: Readonly<Record<string, number>> = {
  whatsapp: 24,
  wechat: 48,
};

/** Files a message kept as left out, as stored: a JSON list, read as one whatever the dialect gives back. */
function refusedFilesOf(value: unknown): { name: string; reason: string }[] {
  let list: unknown = value;
  if (typeof value === 'string') {
    try {
      list = JSON.parse(value) as unknown;
    } catch {
      return [];
    }
  }
  return Array.isArray(list)
    ? list.flatMap((item: unknown) => {
        const file = item as { name?: unknown; reason?: unknown } | null;
        return typeof file?.name === 'string' && typeof file.reason === 'string'
          ? [{ name: file.name, reason: file.reason }]
          : [];
      })
    : [];
}

export interface ImTicketRouteDeps {
  database: DatabaseManager;
  authenticate: MiddlewareHandler;
  authorization: MiddlewareHandler;
  /** The channels by their ticket source. */
  services: () => Readonly<Record<string, MessagingChannel>>;
  whatsapp: () => SupportWhatsapp;
  wechat: () => WechatChannel;
}

/** A ticket's group, and how its replies fared, whichever channel it came through. */
export function imTicketRoutes(deps: ImTicketRouteDeps): Hono<SupportEnv> {
  const { database, authenticate, authorization } = deps;
  const root = (): DatabaseConnection => database.connection();
  const routes = new Hono<SupportEnv>();
  const tags = ['Group channels'];

  const ticketAccess =
    (action: 'view' | 'handle'): MiddlewareHandler<SupportEnv> =>
    async (c, next) => {
      const ticketId = c.req.param('ticketId') ?? '';
      if (!(await ticketPolicy(c.get('authz'), action)))
        throw denied(
          'TICKET_IM_DENIED',
          'Access to this ticket’s group thread is not allowed.',
        );
      if (!(await reachesTicket(database, c.get('authz'), action, ticketId)))
        throw ticketNotFound(ticketId);
      return next();
    };

  routes.get(
    '/tickets/:ticketId/imThread',
    authenticate,
    authorization,
    ticketAccess('view'),
    describeRoute({
      'x-agent-read-opt-out':
        'Channel and integration settings: administration only, closed to agent credentials.',
      tags,
      summary: 'Read a ticket’s group and what was sent to it',
      operationId: 'getTicketImThread',
      responses: {
        '200': dataResponse(TicketThread),
        ...apiErrorResponses,
        '404': apiErrorResponse(404),
      },
    }),
    apiValidator('param', TicketParams),
    async (c) => {
      const { ticketId } = c.req.valid('param');
      const thread = await root()
        .query.selectFrom('messagingThreads')
        .select(['platform as provider', 'connectionId', 'chatId'])
        .where('subjectType', '=', 'ticket')
        .where('subjectId', '=', ticketId)
        .executeTakeFirst();
      // The group's name as the channel says it now, read now and then: a renamed group reads as renamed here even
      // where its events do not say so. Not reaching the channel leaves the name it had.
      if (thread)
        await deps
          .services()
          [str(thread.provider)]?.refreshChat(str(thread.chatId))
          .catch(() => undefined);
      const [group, deliveries] = await Promise.all([
        thread
          ? root()
              .query.selectFrom('messagingChats')
              .select('name')
              .where('platform', '=', str(thread.provider))
              .where('connectionId', '=', str(thread.connectionId))
              .where('chatId', '=', str(thread.chatId))
              .executeTakeFirst()
          : undefined,
        root()
          .query.selectFrom('messagingOutbound')
          .select([
            'id',
            'kind',
            'resultId as entryId',
            'state',
            'attempts',
            'lastError',
            'createdAt',
            'sentAt',
            'content',
          ])
          .where('subjectType', '=', 'ticket')
          .where('subjectId', '=', ticketId)
          // The ticket's replies and the confirmation its creation was sent.
          .where('kind', 'in', ['reply', 'ack'])
          .orderBy('createdAt', 'desc')
          .limit(20)
          .execute(),
      ]);
      // Who wrote what in the group, for the messages that say more than their words: a colleague's reply, and files left
      // out.
      const said = await root()
        .query.selectFrom('messagingInbound as m')
        .leftJoin('ticketEntries as e', 'e.id', 'm.resultId')
        .select([
          'm.resultId as entryId',
          'm.senderName',
          'm.refusedFiles',
          'e.type',
        ])
        .where('m.subjectType', '=', 'ticket')
        .where('m.subjectId', '=', ticketId)
        .where('m.state', '=', 'handled')
        .where((w) =>
          w.or([
            w('e.type', '=', 'reply'),
            w('m.refusedFiles', 'is not', null),
          ]),
        )
        .orderBy('m.createdAt', 'asc')
        .limit(200)
        .execute();
      // These let a business answer freely only for a while after the customer's last message.
      // A connection names its bot by what its last test found.
      const botName = SUPPORT_CHANNEL_CONNECTIONS[str(thread?.provider)]
        ? ((await supportChannelApp(root(), str(thread?.provider)))?.botName ??
          null)
        : null;
      const windowHours = REPLY_WINDOW_HOURS[str(thread?.provider)] ?? null;
      const lastInbound =
        windowHours !== null
          ? await root()
              .query.selectFrom('messagingInbound')
              .select('createdAt')
              .where('platform', '=', str(thread?.provider))
              .where('connectionId', '=', str(thread?.connectionId))
              .where('chatId', '=', str(thread?.chatId))
              .orderBy('createdAt', 'desc')
              .limit(1)
              .executeTakeFirst()
          : undefined;
      const lastAt = toDate(lastInbound?.createdAt);
      const windowUntil =
        lastAt && windowHours !== null
          ? new Date(lastAt.getTime() + windowHours * 60 * 60_000)
          : null;
      return c.json({
        data: {
          replyWindowUntil: windowUntil?.toISOString() ?? null,
          bot: typeof botName === 'string' && botName.trim() ? botName : null,
          closed: thread ? await imThreadClosed(root(), ticketId) : false,
          replyWindowOpen: windowUntil ? windowUntil > new Date() : null,
          replyWindowHours: windowUntil ? windowHours : null,
          replyMessagesLeft:
            thread?.provider === 'wechat'
              ? await deps.wechat().messagesLeft(str(thread.chatId))
              : null,
          group: thread ? { name: group?.name ? str(group.name) : null } : null,
          deliveries: deliveries.map((row) => ({
            id: str(row.id),
            kind: str(row.kind),
            entryId: row.entryId ? str(row.entryId) : null,
            state: str(row.state) as
              'pending' | 'processing' | 'sent' | 'failed',
            attempts: Number(row.attempts),
            error: row.lastError ? str(row.lastError) : null,
            createdAt: iso(row.createdAt) ?? '',
            sentAt: iso(row.sentAt),
            text: row.kind === 'ack' && row.content ? str(row.content) : null,
          })),
          colleagues: said
            .filter((row) => row.type === 'reply' && row.entryId)
            .map((row) => ({
              entryId: str(row.entryId),
              name: row.senderName ? str(row.senderName) : null,
            })),
          refusedFiles: said.flatMap((row) => {
            const files = refusedFilesOf(row.refusedFiles);
            return files.length
              ? [{ entryId: row.entryId ? str(row.entryId) : null, files }]
              : [];
          }),
        },
      });
    },
  );

  routes.get(
    '/tickets/:ticketId/imThread/templates',
    authenticate,
    authorization,
    ticketAccess('handle'),
    describeRoute({
      'x-agent-read-opt-out':
        'Channel and integration settings: administration only, closed to agent credentials.',
      tags,
      summary: 'List the templates a reply may use',
      operationId: 'listTicketImTemplates',
      description:
        'On WhatsApp, the approved utility templates that need only body variables. A bounded list.',
      responses: {
        '200': dataResponse(z.array(TicketTemplate)),
        ...apiErrorResponses,
        '404': apiErrorResponse(404),
      },
    }),
    apiValidator('param', TicketParams),
    async (c) => {
      const usable = (await deps.whatsapp().templates()).filter(
        ({ obstacle }) => !obstacle,
      );
      return c.json({
        data: usable.map(({ id, name, language, variables, components }) => ({
          id,
          name,
          language,
          variables,
          components,
        })),
        meta: { total: usable.length },
      });
    },
  );

  routes.post(
    '/tickets/:ticketId/imThread/deliveries/:deliveryId/retry',
    authenticate,
    authorization,
    ticketAccess('handle'),
    describeRoute({
      tags,
      summary: 'Send a failed reply to the group again',
      operationId: 'retryTicketImDelivery',
      responses: {
        '204': emptyResponse('It is queued again.'),
        ...apiErrorResponses,
        '404': apiErrorResponse(404),
        '409': apiErrorResponse(
          409,
          'It has not failed (`IM_DELIVERY_NOT_FAILED`).',
        ),
      },
    }),
    apiValidator('param', RetryParams),
    async (c) => {
      const { ticketId, deliveryId } = c.req.valid('param');
      const delivery = await root()
        .query.selectFrom('messagingOutbound')
        .select('platform')
        .where('id', '=', deliveryId)
        .where('subjectType', '=', 'ticket')
        .where('subjectId', '=', ticketId)
        .executeTakeFirst();
      const service = delivery
        ? deps.services()[str(delivery.platform)]
        : undefined;
      if (
        !service ||
        !(await service.retry(deliveryId, { type: 'ticket', id: ticketId }))
      )
        throw new ApiError({
          status: 'ABORTED',
          reason: 'IM_DELIVERY_NOT_FAILED',
          domain: SUPPORT_DOMAIN,
          message: 'Only a failed reply can be sent again.',
        });
      return c.body(null, 204);
    },
  );

  return routes;
}
