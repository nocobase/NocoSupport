// The channel notification rules as server/routes/support/channel-notifications.ts answers them.

export type ChannelNotificationPlatform =
  'discord' | 'discord-webhook' | 'feishu' | 'slack';

/** Whether a connection posts where the rule chooses: a Discord or Slack bot's channel, or a Feishu bot's group. */
export const choosesChannel = (
  platform: ChannelNotificationPlatform | undefined,
): platform is 'discord' | 'feishu' | 'slack' =>
  platform === 'discord' || platform === 'feishu' || platform === 'slack';

/** A channel or group as a rule names it: a Discord or Slack channel as `#name`, a Feishu group (`oc_…`) by its name. */
export const channelText = (channelId: string, name: string): string =>
  channelId.startsWith('oc_') ? name : `#${name}`;
/** The events a rule posts, in the order the dialog offers them. */
export const CHANNEL_NOTIFICATION_EVENTS = [
  'ticketCreated',
  'ticketSlaBreached',
  'ticketUnassigned',
] as const;
export type ChannelNotificationEvent =
  (typeof CHANNEL_NOTIFICATION_EVENTS)[number];

/** The minutes a `ticketUnassigned` rule may wait after a ticket is created, as the server checks them. */
export const UNASSIGNED_DELAY = { min: 5, max: 1440, default: 60 } as const;

export interface ChannelNotificationConnection {
  readonly id: string;
  readonly platform: ChannelNotificationPlatform;
  readonly name: string;
  /** Who it posts as, as its last test found it; null before a test. */
  readonly account: string | null;
  /** A webhook connection's channel by name, as its last test found it; null otherwise or when unknown. */
  readonly channelName: string | null;
  readonly enabled: boolean;
  /** Whether it can post now: enabled and, for a bot, with notifications switched on. */
  readonly usable: boolean;
}

export interface ChannelNotificationRule {
  readonly id: string;
  readonly event: ChannelNotificationEvent;
  readonly connectionId: string;
  /** The Discord or Slack channel or Feishu group a bot posts in; null for a Discord webhook, which posts in its own. */
  readonly channelId: string | null;
  /** For `ticketUnassigned`: how many minutes after a ticket is created it is posted without an owner; else null. */
  readonly delayMinutes: number | null;
  readonly enabled: boolean;
  /** Null once the connection is gone. */
  readonly connection: ChannelNotificationConnection | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface PostableServer {
  readonly serverId: string;
  readonly serverName: string;
  readonly channels: readonly { readonly id: string; readonly name: string }[];
}

export interface ChannelNotificationTest {
  readonly notificationId: string | null;
  readonly status: 'accepted' | 'failed' | 'pending' | 'unknown';
  readonly error: {
    readonly code: string | null;
    readonly message: string;
  } | null;
}

export const RULES_PATH = 'channelNotificationRules';
export const CONNECTIONS_PATH = 'channelNotificationConnections';

/**
 * Where a bot connection's postable channels (a Discord bot's, by server; a Slack bot's, as one entry without a server
 * name) or groups (a Feishu bot's, as one entry without a server name) are read. The application's own route, under the channel notifications' settings item, which
 * asks the platform's plugin; the one place this address is written.
 */
export const channelsPath = (connectionId: string): string =>
  `${CONNECTIONS_PATH}/${encodeURIComponent(connectionId)}/channels`;

/** What a list and a dialog call a connection: who it posts as, or its name before a test. */
export const connectionLabel = (
  connection: Pick<ChannelNotificationConnection, 'account' | 'name'>,
): string => connection.account ?? connection.name;
