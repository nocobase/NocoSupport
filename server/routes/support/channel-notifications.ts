import { randomUUID } from 'node:crypto';

import type {
  ConnectionRecord,
  ConnectionsService,
} from '@nocobase/app-plugin-connections/server';
import {
  DiscordApiError,
  isDiscordError,
  type DiscordService,
} from '@nocobase/app-plugin-discord/server';
import {
  FeishuApiError,
  type FeishuService,
} from '@nocobase/app-plugin-feishu/server';
import {
  SlackApiError,
  type SlackService,
} from '@nocobase/app-plugin-slack/server';
import {
  ApiError,
  apiErrorResponse,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  describeRoute,
  emptyResponse,
  listResponse,
} from '@nocobase/app-server/router';
import {
  isUniqueConstraintViolation,
  type DatabaseConnection,
  type DatabaseManager,
} from '@nocobase/db';
import { Hono, type MiddlewareHandler } from 'hono';
import { z } from 'zod';

import type { SupportChannelNotifications } from '../../providers/support-channel-notifications.js';
import {
  CHANNEL_ID,
  CHANNEL_NOTIFICATION_EVENTS,
  CHANNEL_NOTIFICATION_PLATFORMS,
  DISCORD_BOT_PLATFORM,
  DISCORD_CHANNEL_ID,
  DISCORD_WEBHOOK_PLATFORM,
  FEISHU_CHAT_ID,
  FEISHU_PLATFORM,
  SLACK_CHANNEL_ID,
  SLACK_PLATFORM,
  NOTIFICATIONS_CAPABILITY,
  removeRules,
  RULES_TABLE,
  UNASSIGNED_DELAY,
  type ChannelNotificationEvent,
  type ChannelNotificationPlatform,
} from '../../support/channel-notifications.js';
import { CHANNEL_NOTIFICATIONS_SETTINGS } from '../../support/resources.js';
import {
  fieldError,
  iso,
  notFound,
  requireSettings,
  str,
  SUPPORT_DOMAIN,
  type SupportEnv,
} from './shared.js';

// The channel notification rules: which team chat channels the support business posts an event to, such as a new
// ticket, an SLA breach or a ticket nobody has taken (server/support/channel-notifications.ts). A settings dictionary: the settings item's `read` lists the rules
// and what they can post through, its `update` changes them and sends a test.

type Row = Record<string, unknown>;

const Id = z.string().min(1).max(64);
const Instant = z.iso.datetime();
const Event = z.enum(CHANNEL_NOTIFICATION_EVENTS).meta({
  description:
    '`ticketCreated` when a ticket is created; `ticketSlaBreached` when an unfinished ticket’s SLA timer (first response, next response or resolution) goes past its due time, owned or not; `ticketUnassigned` when an unfinished ticket still has no owner `delayMinutes` after it was created. Each fact is posted once per rule.',
});
const DelayMinutes = z
  .number()
  .int()
  .nullable()
  .meta({
    description: `For \`ticketUnassigned\` only, and required for it: how many minutes after a ticket is created it is posted when it still has no owner, ${UNASSIGNED_DELAY.min} to ${UNASSIGNED_DELAY.max}. Null for the other events.`,
  });
const Platform = z.enum(CHANNEL_NOTIFICATION_PLATFORMS);
const ChannelId = z.string().regex(CHANNEL_ID).meta({
  description:
    'A Discord channel’s id, a Feishu group’s (`oc_…`) or a Slack channel’s (`C…`).',
});

const ConnectionView = z
  .object({
    id: z.string(),
    platform: Platform,
    name: z.string().meta({ description: 'The connection’s name.' }),
    account: z.string().nullable().meta({
      description:
        'Who the connection posts as, as its last test found it (the bot’s or the webhook’s name); null before a test.',
    }),
    channelName: z.string().nullable().meta({
      description:
        'For a webhook connection, the channel it posts in by name, as its last test found it through a bot in the same server; null otherwise.',
    }),
    enabled: z.boolean(),
    usable: z.boolean().meta({
      description:
        'Whether it can post now: enabled and, for a Discord bot, a Feishu or a Slack connection, with `notifications` switched on.',
    }),
  })
  .meta({ ref: 'SupportChannelNotificationConnection' });

const RuleView = z
  .object({
    id: z.string(),
    event: Event,
    connectionId: z.string(),
    channelId: z.string().nullable().meta({
      description:
        'The Discord or Slack channel or Feishu group a bot posts in; null for a Discord webhook connection, which posts in its own.',
    }),
    delayMinutes: DelayMinutes,
    enabled: z.boolean(),
    connection: ConnectionView.nullable().meta({
      description: 'The connection; null once it is gone.',
    }),
    createdAt: Instant,
    updatedAt: Instant,
  })
  .meta({ ref: 'SupportChannelNotificationRule' });

const PostableServer = z
  .object({
    serverId: z.string(),
    serverName: z.string(),
    channels: z.array(z.object({ id: z.string(), name: z.string() })),
  })
  .meta({ ref: 'SupportChannelNotificationServer' });

const TestResult = z
  .object({
    notificationId: z.string().nullable(),
    status: z.enum(['accepted', 'failed', 'pending', 'unknown']).meta({
      description:
        '`accepted` when the platform took the message, `failed` when it was refused (with `error`), `pending` when it had not settled after a few seconds, `unknown` when its outcome cannot be told.',
    }),
    error: z
      .object({ code: z.string().nullable(), message: z.string() })
      .nullable(),
  })
  .meta({ ref: 'SupportChannelNotificationTest' });

const RuleParams = z.object({ ruleId: Id });
const ConnectionParams = z.object({ connectionId: Id });

const CreateRuleInput = z.strictObject({
  event: Event.default('ticketCreated'),
  connectionId: Id,
  channelId: ChannelId.nullable().optional(),
  delayMinutes: DelayMinutes.optional(),
  enabled: z.boolean().default(true),
});

const UpdateRuleInput = z.strictObject({
  enabled: z.boolean().optional(),
  event: Event.optional(),
  connectionId: Id.optional(),
  channelId: ChannelId.nullable().optional(),
  delayMinutes: DelayMinutes.optional(),
});

const TestHeaders = z.object({
  'idempotency-key': z.string().min(1).max(128).optional(),
});

const isPlatform = (value: string): value is ChannelNotificationPlatform =>
  (CHANNEL_NOTIFICATION_PLATFORMS as readonly string[]).includes(value);

const identityText = (
  connection: ConnectionRecord,
  key: string,
): string | null => {
  const value = connection.identity?.[key];
  return typeof value === 'string' && value.trim() ? value.trim() : null;
};

function connectionView(
  connection: ConnectionRecord,
): z.infer<typeof ConnectionView> | null {
  if (!isPlatform(connection.platform)) return null;
  return {
    id: connection.id,
    platform: connection.platform,
    name: connection.name,
    account: identityText(connection, 'name'),
    channelName:
      connection.platform === DISCORD_WEBHOOK_PLATFORM
        ? identityText(connection, 'channelName')
        : null,
    enabled: connection.enabled,
    usable:
      connection.enabled &&
      (connection.platform === DISCORD_WEBHOOK_PLATFORM ||
        connection.capabilities.includes(NOTIFICATIONS_CAPABILITY)),
  };
}

function ruleView(
  row: Row,
  connections: ReadonlyMap<string, ConnectionRecord>,
): z.infer<typeof RuleView> {
  const connection = connections.get(str(row.connectionId));
  return {
    id: str(row.id),
    event: str(row.event) as z.infer<typeof Event>,
    connectionId: str(row.connectionId),
    channelId: row.channelId ? str(row.channelId) : null,
    delayMinutes:
      row.delayMinutes === null || row.delayMinutes === undefined
        ? null
        : Number(row.delayMinutes),
    enabled: Boolean(row.enabled),
    connection: connection ? connectionView(connection) : null,
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
  };
}

const ruleNotFound = (id: string) =>
  notFound(
    'CHANNEL_NOTIFICATION_RULE_NOT_FOUND',
    `Channel notification rule ${id} was not found.`,
  );
const ruleExists = (field: 'channelId' | 'connectionId') =>
  fieldError(
    field,
    'CHANNEL_NOTIFICATION_RULE_EXISTS',
    'This event is already posted there.',
    'ALREADY_EXISTS',
  );

/**
 * The minutes a rule stores for its event: required and within range for `ticketUnassigned`, none for the others.
 */
function checkDelay(
  event: ChannelNotificationEvent,
  delayMinutes: number | null | undefined,
): number | null {
  if (event !== 'ticketUnassigned') {
    if (delayMinutes !== undefined && delayMinutes !== null)
      throw fieldError(
        'delayMinutes',
        'DELAY_NOT_ALLOWED',
        'Only an unassigned-ticket rule waits a number of minutes.',
      );
    return null;
  }
  if (delayMinutes === undefined || delayMinutes === null)
    throw fieldError(
      'delayMinutes',
      'DELAY_REQUIRED',
      'An unassigned-ticket rule needs the minutes it waits after a ticket is created.',
    );
  if (
    delayMinutes < UNASSIGNED_DELAY.min ||
    delayMinutes > UNASSIGNED_DELAY.max
  )
    throw fieldError(
      'delayMinutes',
      'DELAY_OUT_OF_RANGE',
      `The minutes must be between ${UNASSIGNED_DELAY.min} and ${UNASSIGNED_DELAY.max}.`,
    );
  return delayMinutes;
}

/**
 * The connection a rule posts through, checked for the channel the rule names: a Discord bot with `notifications`
 * switched on needs a channel, a Feishu connection with it on a group, a Slack connection with it on a channel, a Discord
 * channel webhook takes none.
 */
async function checkTarget(
  connections: ConnectionsService,
  connectionId: string,
  channelId: string | null,
): Promise<ConnectionRecord> {
  const connection = await connections.get(connectionId);
  if (!connection)
    throw fieldError(
      'connectionId',
      'CONNECTION_NOT_FOUND',
      'The connection does not exist.',
    );
  if (connection.platform === DISCORD_BOT_PLATFORM) {
    if (!connection.capabilities.includes(NOTIFICATIONS_CAPABILITY))
      throw fieldError(
        'connectionId',
        'NOTIFICATIONS_OFF',
        'The connection has notifications switched off.',
        'FAILED_PRECONDITION',
      );
    if (!channelId || !DISCORD_CHANNEL_ID.test(channelId))
      throw fieldError(
        'channelId',
        'CHANNEL_REQUIRED',
        'A Discord bot connection posts in the channel the rule names.',
      );
    return connection;
  }
  if (connection.platform === FEISHU_PLATFORM) {
    if (!connection.capabilities.includes(NOTIFICATIONS_CAPABILITY))
      throw fieldError(
        'connectionId',
        'NOTIFICATIONS_OFF',
        'The connection has notifications switched off.',
        'FAILED_PRECONDITION',
      );
    if (!channelId || !FEISHU_CHAT_ID.test(channelId))
      throw fieldError(
        'channelId',
        'CHANNEL_REQUIRED',
        'A Feishu connection posts in the group the rule names.',
      );
    return connection;
  }
  if (connection.platform === SLACK_PLATFORM) {
    if (!connection.capabilities.includes(NOTIFICATIONS_CAPABILITY))
      throw fieldError(
        'connectionId',
        'NOTIFICATIONS_OFF',
        'The connection has notifications switched off.',
        'FAILED_PRECONDITION',
      );
    if (!channelId || !SLACK_CHANNEL_ID.test(channelId))
      throw fieldError(
        'channelId',
        'CHANNEL_REQUIRED',
        'A Slack connection posts in the channel the rule names.',
      );
    return connection;
  }
  if (connection.platform === DISCORD_WEBHOOK_PLATFORM) {
    if (channelId)
      throw fieldError(
        'channelId',
        'CHANNEL_NOT_ALLOWED',
        'A Discord webhook connection posts in its own channel.',
      );
    return connection;
  }
  throw fieldError(
    'connectionId',
    'CONNECTION_NOT_SUPPORTED',
    'Channel notifications post through Discord bot, Discord webhook, Feishu or Slack connections only.',
  );
}

/** Whether another rule posts the event to the same target. */
async function targetTaken(
  connection: DatabaseConnection,
  target: { event: string; connectionId: string; channelId: string | null },
  exceptId?: string,
): Promise<boolean> {
  let query = connection.query
    .selectFrom(RULES_TABLE)
    .select('id')
    .where('event', '=', target.event)
    .where('connectionId', '=', target.connectionId);
  query = target.channelId
    ? query.where('channelId', '=', target.channelId)
    : query.where('channelId', 'is', null);
  if (exceptId) query = query.where('id', '!=', exceptId);
  return Boolean(await query.executeTakeFirst());
}

export interface ChannelNotificationRoutesOptions {
  readonly database: DatabaseManager;
  readonly authenticate: MiddlewareHandler;
  readonly authorization: MiddlewareHandler;
  readonly connections: () => ConnectionsService;
  readonly discord: () => Pick<DiscordService, 'postableChannels'>;
  readonly feishu: () => Pick<FeishuService, 'postableGroups'>;
  readonly slack: () => Pick<SlackService, 'postableChannels'>;
  readonly notifications: () => SupportChannelNotifications;
}

export function channelNotificationRoutes({
  database,
  authenticate,
  authorization,
  connections,
  discord,
  feishu,
  slack,
  notifications,
}: ChannelNotificationRoutesOptions): Hono<SupportEnv> {
  const routes = new Hono<SupportEnv>();
  const root = () => database.connection();
  const read = requireSettings(CHANNEL_NOTIFICATIONS_SETTINGS, 'read');
  const update = requireSettings(CHANNEL_NOTIFICATIONS_SETTINGS, 'update');
  const tags = ['Channel notifications'];
  const requires = (action: 'read' | 'update') =>
    `Requires the \`${CHANNEL_NOTIFICATIONS_SETTINGS}\` settings item's \`${action}\`.`;

  /** The connections a rule can post through, by id. */
  const connectionsById = async (): Promise<Map<string, ConnectionRecord>> => {
    const all = await Promise.all(
      CHANNEL_NOTIFICATION_PLATFORMS.map((platform) =>
        connections().list(platform),
      ),
    );
    return new Map(all.flat().map((connection) => [connection.id, connection]));
  };

  const readRule = async (id: string): Promise<Row | undefined> =>
    root()
      .query.selectFrom(RULES_TABLE)
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirst();

  const viewOf = async (row: Row) => {
    const connection = await connections().get(str(row.connectionId));
    return ruleView(
      row,
      new Map(connection ? [[connection.id, connection]] : []),
    );
  };

  routes.get(
    '/channelNotificationRules',
    authenticate,
    authorization,
    read,
    describeRoute({
      tags,
      summary: 'List the channel notification rules',
      operationId: 'listChannelNotificationRules',
      description: `${requires('read')} Every rule, oldest first, with its connection as it is now.`,
      responses: {
        '200': listResponse(RuleView),
        ...apiErrorResponses,
      },
    }),
    async (c) => {
      const rows = await root()
        .query.selectFrom(RULES_TABLE)
        .selectAll()
        .orderBy('createdAt', 'asc')
        .orderBy('id', 'asc')
        .execute();
      const byId = await connectionsById();
      const data = rows.map((row) => ruleView(row, byId));
      return c.json({ data, meta: { total: data.length } });
    },
  );

  routes.get(
    '/channelNotificationConnections',
    authenticate,
    authorization,
    read,
    describeRoute({
      tags,
      summary: 'List the connections a channel notification can post through',
      operationId: 'listChannelNotificationConnections',
      description: `${requires('read')} The Discord bot, Discord webhook, Feishu and Slack connections, each saying whether it can post now (\`usable\`).`,
      responses: {
        '200': listResponse(ConnectionView),
        ...apiErrorResponses,
      },
    }),
    async (c) => {
      const data = [...(await connectionsById()).values()]
        .map(connectionView)
        .filter((view) => view !== null);
      return c.json({ data, meta: { total: data.length } });
    },
  );

  routes.get(
    '/channelNotificationConnections/:connectionId/channels',
    authenticate,
    authorization,
    read,
    describeRoute({
      tags,
      summary: 'List the channels a bot connection can post in',
      operationId: 'listChannelNotificationChannels',
      description: `${requires('read')} For a Discord bot, the channels of each server the bot is in where it may post, grouped by server, as Discord says now. For a Feishu connection, the groups its bot is in, and for a Slack connection the channels its bot is a member of, as one entry without a server (\`serverId\` the connection's id, \`serverName\` empty).`,
      responses: {
        '200': listResponse(PostableServer),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'The connection is not a Discord bot, a Feishu or a Slack connection (`CONNECTION_NOT_SUPPORTED`), has notifications switched off (`NOTIFICATIONS_OFF`) or no bot token (`BOT_TOKEN_MISSING`).',
        ),
        '404': apiErrorResponse(
          404,
          'The connection does not exist (`CONNECTION_NOT_FOUND`).',
        ),
        '503': apiErrorResponse(
          503,
          'Discord, Feishu or Slack refused or could not be reached (`DISCORD_UNAVAILABLE`, `FEISHU_UNAVAILABLE`, `SLACK_UNAVAILABLE`).',
        ),
      },
    }),
    apiValidator('param', ConnectionParams),
    async (c) => {
      const { connectionId } = c.req.valid('param');
      const connection = await connections().get(connectionId);
      if (!connection)
        throw notFound(
          'CONNECTION_NOT_FOUND',
          `Connection ${connectionId} was not found.`,
        );
      if (connection.platform === FEISHU_PLATFORM)
        try {
          const groups = await feishu().postableGroups(connectionId);
          const data = [
            {
              serverId: connectionId,
              serverName: '',
              channels: groups.map((group) => ({
                id: group.id,
                name: group.name,
              })),
            },
          ];
          return c.json({ data, meta: { total: data.length } });
        } catch (error) {
          if (!(error instanceof FeishuApiError)) throw error;
          if (
            error.code === 'CONNECTION_NOT_FOUND' ||
            error.code === 'NOTIFICATIONS_OFF'
          )
            throw new ApiError({
              status:
                error.code === 'CONNECTION_NOT_FOUND'
                  ? 'NOT_FOUND'
                  : 'FAILED_PRECONDITION',
              reason: error.code,
              domain: SUPPORT_DOMAIN,
              message: error.message,
            });
          throw new ApiError({
            status: 'UNAVAILABLE',
            reason: 'FEISHU_UNAVAILABLE',
            domain: SUPPORT_DOMAIN,
            message: `Feishu refused or could not be reached (${error.code}).`,
          });
        }
      if (connection.platform === SLACK_PLATFORM)
        try {
          const channels = await slack().postableChannels(connectionId);
          const data = [
            {
              serverId: connectionId,
              serverName: '',
              channels: channels.map((channel) => ({
                id: channel.id,
                name: channel.name,
              })),
            },
          ];
          return c.json({ data, meta: { total: data.length } });
        } catch (error) {
          if (!(error instanceof SlackApiError)) throw error;
          if (
            error.code === 'CONNECTION_NOT_FOUND' ||
            error.code === 'NOTIFICATIONS_OFF' ||
            error.code === 'BOT_TOKEN_MISSING'
          )
            throw new ApiError({
              status:
                error.code === 'CONNECTION_NOT_FOUND'
                  ? 'NOT_FOUND'
                  : 'FAILED_PRECONDITION',
              reason: error.code,
              domain: SUPPORT_DOMAIN,
              message: error.message,
            });
          throw new ApiError({
            status: 'UNAVAILABLE',
            reason: 'SLACK_UNAVAILABLE',
            domain: SUPPORT_DOMAIN,
            message: `Slack refused or could not be reached (${error.code}).`,
          });
        }
      if (connection.platform !== DISCORD_BOT_PLATFORM)
        throw new ApiError({
          status: 'FAILED_PRECONDITION',
          reason: 'CONNECTION_NOT_SUPPORTED',
          domain: SUPPORT_DOMAIN,
          message:
            'Only a Discord bot, a Feishu or a Slack connection has channels to choose.',
        });
      try {
        const data = await discord().postableChannels(connectionId);
        return c.json({ data: [...data], meta: { total: data.length } });
      } catch (error) {
        if (isDiscordError(error))
          throw new ApiError({
            status:
              error.code === 'CONNECTION_NOT_FOUND'
                ? 'NOT_FOUND'
                : 'FAILED_PRECONDITION',
            reason: error.code,
            domain: SUPPORT_DOMAIN,
            message: error.message,
          });
        if (error instanceof DiscordApiError)
          throw new ApiError({
            status: 'UNAVAILABLE',
            reason: 'DISCORD_UNAVAILABLE',
            domain: SUPPORT_DOMAIN,
            message: `Discord refused or could not be reached (${error.code}).`,
          });
        throw error;
      }
    },
  );

  routes.get(
    '/channelNotificationRules/:ruleId',
    authenticate,
    authorization,
    read,
    describeRoute({
      tags,
      summary: 'Read a channel notification rule',
      operationId: 'getChannelNotificationRule',
      description: `${requires('read')} The rule with its connection as it is now.`,
      responses: {
        '200': dataResponse(RuleView, 'The rule.'),
        ...apiErrorResponses,
        '404': apiErrorResponse(
          404,
          'The rule does not exist (`CHANNEL_NOTIFICATION_RULE_NOT_FOUND`).',
        ),
      },
    }),
    apiValidator('param', RuleParams),
    async (c) => {
      const { ruleId } = c.req.valid('param');
      const row = await readRule(ruleId);
      if (!row) throw ruleNotFound(ruleId);
      return c.json({ data: await viewOf(row) });
    },
  );

  routes.post(
    '/channelNotificationRules',
    authenticate,
    authorization,
    update,
    describeRoute({
      tags,
      summary: 'Add a channel notification rule',
      operationId: 'createChannelNotificationRule',
      description: `${requires('update')} Posts \`event\` through \`connectionId\`: a Discord bot connection with \`notifications\` switched on and the \`channelId\` it posts in, a Feishu connection with it on and the group (\`channelId\`, \`oc_…\`), a Slack connection with it on and the channel (\`channelId\`, \`C…\`), or a Discord webhook connection without one. A \`ticketUnassigned\` rule names the \`delayMinutes\` it waits (${UNASSIGNED_DELAY.min} to ${UNASSIGNED_DELAY.max}); the other events take none.`,
      responses: {
        '201': dataResponse(RuleView, 'The added rule.'),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'The connection does not exist (`CONNECTION_NOT_FOUND`) or is not a Discord, Feishu or Slack one (`CONNECTION_NOT_SUPPORTED`), a bot connection has notifications off (`NOTIFICATIONS_OFF`) or no `channelId` (`CHANNEL_REQUIRED`), a webhook connection was given one (`CHANNEL_NOT_ALLOWED`), or `delayMinutes` is missing for `ticketUnassigned` (`DELAY_REQUIRED`), out of range (`DELAY_OUT_OF_RANGE`) or given for another event (`DELAY_NOT_ALLOWED`).',
        ),
        '409': apiErrorResponse(
          409,
          'The event is already posted to this target (`CHANNEL_NOTIFICATION_RULE_EXISTS`).',
        ),
      },
    }),
    apiValidator('json', CreateRuleInput),
    async (c) => {
      const input = c.req.valid('json');
      const channelId = input.channelId ?? null;
      const delayMinutes = checkDelay(input.event, input.delayMinutes);
      const connection = await checkTarget(
        connections(),
        input.connectionId,
        channelId,
      );
      const target = {
        event: input.event,
        connectionId: input.connectionId,
        channelId,
      };
      const conflict = ruleExists(channelId ? 'channelId' : 'connectionId');
      const id = randomUUID();
      try {
        await database.transaction(async (transaction) => {
          if (await targetTaken(transaction, target)) throw conflict;
          const now = new Date();
          await transaction.query
            .insertInto(RULES_TABLE)
            .values({
              id,
              ...target,
              delayMinutes,
              enabled: input.enabled,
              createdAt: now,
              updatedAt: now,
            })
            .execute();
        });
      } catch (error) {
        if (isUniqueConstraintViolation(error)) throw conflict;
        throw error;
      }
      const row = await readRule(id);
      return c.json(
        {
          data: ruleView(row!, new Map([[connection.id, connection]])),
        },
        201,
      );
    },
  );

  routes.patch(
    '/channelNotificationRules/:ruleId',
    authenticate,
    authorization,
    update,
    describeRoute({
      tags,
      summary: 'Change a channel notification rule',
      operationId: 'updateChannelNotificationRule',
      description: `${requires('update')} Turns the rule on or off, changes its event, or moves it to another target: \`connectionId\` and \`channelId\` are checked together as on create, each keeping the rule's own when left out. A Discord bot connection with \`notifications\` switched on needs a channel, a Feishu connection a group, a Slack connection a channel; a Discord webhook connection takes none (\`channelId: null\`). The resulting event and \`delayMinutes\` are checked as on create: a \`ticketUnassigned\` rule keeps its own minutes when left out, and a rule that changes to another event drops them. What a rule has already posted is not posted again.`,
      responses: {
        '200': dataResponse(RuleView, 'The changed rule.'),
        ...apiErrorResponses,
        '400': apiErrorResponse(
          400,
          'The connection does not exist (`CONNECTION_NOT_FOUND`) or is not a Discord, Feishu or Slack one (`CONNECTION_NOT_SUPPORTED`), a bot connection has notifications off (`NOTIFICATIONS_OFF`) or no channel (`CHANNEL_REQUIRED`), a webhook connection was given one (`CHANNEL_NOT_ALLOWED`), or `delayMinutes` is missing for `ticketUnassigned` (`DELAY_REQUIRED`), out of range (`DELAY_OUT_OF_RANGE`) or given for another event (`DELAY_NOT_ALLOWED`).',
        ),
        '404': apiErrorResponse(
          404,
          'The rule does not exist (`CHANNEL_NOTIFICATION_RULE_NOT_FOUND`).',
        ),
        '409': apiErrorResponse(
          409,
          'Another rule already posts the event to that target (`CHANNEL_NOTIFICATION_RULE_EXISTS`).',
        ),
      },
    }),
    apiValidator('param', RuleParams),
    apiValidator('json', UpdateRuleInput),
    async (c) => {
      const { ruleId } = c.req.valid('param');
      const input = c.req.valid('json');
      const current = await readRule(ruleId);
      if (!current) throw ruleNotFound(ruleId);
      const values: Row = {};
      if (input.enabled !== undefined) values.enabled = input.enabled;
      // The event and its minutes as they will be: a rule that stays `ticketUnassigned` keeps its own minutes unless
      // new ones are sent; one that changes event starts without.
      const currentEvent = str(current.event) as ChannelNotificationEvent;
      const event = input.event ?? currentEvent;
      const eventChanged = event !== currentEvent;
      if (eventChanged || input.delayMinutes !== undefined) {
        const delayMinutes = checkDelay(
          event,
          input.delayMinutes !== undefined
            ? input.delayMinutes
            : eventChanged ||
                current.delayMinutes === null ||
                current.delayMinutes === undefined
              ? undefined
              : Number(current.delayMinutes),
        );
        values.event = event;
        values.delayMinutes = delayMinutes;
      }
      // The target as it will be: what was sent, the rule's own for what was not.
      const retarget =
        input.connectionId !== undefined || input.channelId !== undefined;
      const target = {
        event,
        connectionId: input.connectionId ?? str(current.connectionId),
        channelId:
          input.channelId === undefined
            ? current.channelId
              ? str(current.channelId)
              : null
            : input.channelId,
      };
      if (retarget) {
        await checkTarget(connections(), target.connectionId, target.channelId);
        values.connectionId = target.connectionId;
        values.channelId = target.channelId;
      }
      const conflict = ruleExists(
        target.channelId ? 'channelId' : 'connectionId',
      );
      try {
        await database.transaction(async (transaction) => {
          // The unique constraint does not compare a webhook rule's null channel, so the duplicate is looked for here.
          if (
            (retarget || eventChanged) &&
            (await targetTaken(transaction, target, ruleId))
          )
            throw conflict;
          await transaction.query
            .updateTable(RULES_TABLE)
            .set({ ...values, updatedAt: new Date() })
            .where('id', '=', ruleId)
            .execute();
        });
      } catch (error) {
        if (isUniqueConstraintViolation(error)) throw conflict;
        throw error;
      }
      const row = await readRule(ruleId);
      if (!row) throw ruleNotFound(ruleId);
      return c.json({ data: await viewOf(row) });
    },
  );

  routes.delete(
    '/channelNotificationRules/:ruleId',
    authenticate,
    authorization,
    update,
    describeRoute({
      tags,
      summary: 'Delete a channel notification rule',
      operationId: 'deleteChannelNotificationRule',
      description: `${requires('update')} The event is no longer posted to that target; what was posted stays in the channel, and the rule's record of it goes.`,
      responses: {
        '204': emptyResponse('The rule was deleted.'),
        ...apiErrorResponses,
        '404': apiErrorResponse(
          404,
          'The rule does not exist (`CHANNEL_NOTIFICATION_RULE_NOT_FOUND`).',
        ),
      },
    }),
    apiValidator('param', RuleParams),
    async (c) => {
      const { ruleId } = c.req.valid('param');
      if (!(await readRule(ruleId))) throw ruleNotFound(ruleId);
      await database.transaction((transaction) =>
        removeRules(transaction, { ruleId }),
      );
      return c.body(null, 204);
    },
  );

  routes.post(
    '/channelNotificationRules/:ruleId/test',
    authenticate,
    authorization,
    update,
    describeRoute({
      tags,
      summary: 'Send a test to a channel notification rule’s channel',
      operationId: 'testChannelNotificationRule',
      description: `${requires('update')} Sends one sample message for the rule's event to its target now, whether the rule is on or off, and answers how its delivery went after waiting a few seconds. The same \`Idempotency-Key\` sends nothing again.`,
      responses: {
        '200': dataResponse(TestResult, 'How the test went.'),
        ...apiErrorResponses,
        '404': apiErrorResponse(
          404,
          'The rule does not exist (`CHANNEL_NOTIFICATION_RULE_NOT_FOUND`).',
        ),
      },
    }),
    apiValidator('param', RuleParams),
    apiValidator('header', TestHeaders),
    async (c) => {
      const { ruleId } = c.req.valid('param');
      const row = await readRule(ruleId);
      if (!row) throw ruleNotFound(ruleId);
      const data = await notifications().test(
        {
          id: ruleId,
          event: str(row.event) as ChannelNotificationEvent,
          connectionId: str(row.connectionId),
          channelId: row.channelId ? str(row.channelId) : null,
          delayMinutes:
            row.delayMinutes === null || row.delayMinutes === undefined
              ? null
              : Number(row.delayMinutes),
        },
        {
          key: c.req.valid('header')['idempotency-key'] ?? randomUUID(),
          origin: c.req.header('origin') ?? new URL(c.req.url).origin,
        },
      );
      return c.json({ data });
    },
  );

  return routes;
}
