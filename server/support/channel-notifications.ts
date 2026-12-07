// Channel notifications: the support business posting an event to a team chat channel, such as a new ticket to the
// team's Discord channel. Where a notification goes belongs to the business, not to the connection: each rule in
// `channelNotificationRules` names an event and a target (a connection of the Connections plugin, and for a bot the
// channel it posts in), and is managed on System settings › Business › Channel notifications.
//
// A rule is sent as a notification of the notification plugin on the application's `discord` channel (whose type the
// Discord plugin registers), one send per rule with a stable idempotency key. Sending happens after the business
// transaction commits and never fails or delays it: what goes wrong is logged. See .agents/rules/channel-notifications.md.

import type { DatabaseConnection } from '@nocobase/db';

import { allTicketsPath } from './inbox-senders.js';

/** The table of rules. */
export const RULES_TABLE = 'channelNotificationRules';

/** What each rule has sent for a fact found by the sweep, so a fact is posted once per rule. */
export const SENDS_TABLE = 'channelNotificationSends';

/**
 * The events a rule can post. `ticketCreated` is sent when a ticket is created; the others are found by the sweep
 * (`channel-notification-sweep.ts`), which the support reminders' scheduled task runs. Add one here, then send it where
 * the business makes it happen.
 */
export const CHANNEL_NOTIFICATION_EVENTS = [
  'ticketCreated',
  'ticketSlaBreached',
  'ticketUnassigned',
] as const;
export type ChannelNotificationEvent =
  (typeof CHANNEL_NOTIFICATION_EVENTS)[number];

/** How long a `ticketUnassigned` rule waits after a ticket is created before it says nobody has taken it, in minutes. */
export const UNASSIGNED_DELAY = { min: 5, max: 1440, default: 60 } as const;

/** The notification channel the rules are sent on, configured in server/config/notification.ts. */
export const DISCORD_NOTIFICATION_CHANNEL = 'discord';
/** A Discord bot connection: it posts in the channel a rule names, once its `notifications` capability is on. */
export const DISCORD_BOT_PLATFORM = 'discord';
/** A Discord channel webhook connection: it posts in its own channel, so a rule names none. */
export const DISCORD_WEBHOOK_PLATFORM = 'discord-webhook';
/** The capability a bot connection must have switched on to post notifications. */
export const NOTIFICATIONS_CAPABILITY = 'notifications';
/** The connection platforms a rule can post through. */
export const CHANNEL_NOTIFICATION_PLATFORMS = [
  DISCORD_BOT_PLATFORM,
  DISCORD_WEBHOOK_PLATFORM,
] as const;
export type ChannelNotificationPlatform =
  (typeof CHANNEL_NOTIFICATION_PLATFORMS)[number];

/** A Discord channel id (a snowflake). */
export const CHANNEL_ID = /^\d{17,20}$/u;

const TITLE_MAX = 256;
/** How much of a new ticket's description a post shows; the rest is on the ticket's page. */
const DESCRIPTION_MAX = 100;
/** A cap on a fact's content, which is a few short lines. */
const CONTENT_MAX = 500;

/** What the `discord` notification channel takes (the Discord plugin's `DiscordNotificationMessage`). */
export interface DiscordNotificationMessage {
  readonly connectionId: string;
  /** Required for a bot connection, refused for a webhook connection. */
  readonly channelId?: string;
  readonly title: string;
  readonly content?: string;
  readonly url?: string;
  /** A short line above the title naming the event. */
  readonly label?: string;
  /** The embed's side color, an RGB integer. */
  readonly color?: number;
}

/** One send of the notification plugin, as the rules make it. */
export interface ChannelNotificationSend {
  readonly idempotencyKey: string;
  readonly source: { readonly type: string; readonly referenceId?: string };
  readonly messages: { readonly discord: DiscordNotificationMessage };
}

/** What a send answered: its id and status, and each delivery's status and error. */
export interface ChannelNotificationSent {
  readonly notificationId: string;
  readonly status: string;
  readonly deliveries: readonly {
    readonly status: string;
    readonly error?: { readonly code?: string; readonly message: string };
  }[];
}

/** What the sender needs from the application, filled by the channel notifications provider. */
export interface ChannelNotificationRuntime {
  /** The root connection, to read rules and the ticket after the commit. */
  connection(): DatabaseConnection;
  send(input: ChannelNotificationSend): Promise<ChannelNotificationSent>;
  /** The absolute address of an application page path, with the deployment base path; null without a public origin. */
  link(path: string): string | null;
  /** Text in the team's language, read again for each send or sweep. */
  language(): Promise<ChannelNotificationText>;
  warn(message: string, details: Record<string, unknown>): void;
}

/**
 * Text from the application's server locales in the team's language (Support's working language, the one agents write
 * the team's text in), and that language's locale for dates: a notice is read by the team, not by a customer.
 */
export interface ChannelNotificationText {
  readonly locale: string;
  t(key: string, params?: Record<string, unknown>): string;
}

/** Each event's side color: blue for a new ticket, red for an SLA breach, orange for a ticket nobody took. */
export const EVENT_COLORS: Readonly<Record<ChannelNotificationEvent, number>> =
  {
    ticketCreated: 0x3e63dd,
    ticketSlaBreached: 0xe5484d,
    ticketUnassigned: 0xf76b15,
  };

/**
 * What marks a notice as one event's: the line above the title, the event's name and whom the ticket is for
 * (`New ticket · Acme · Ada`), and the event's color.
 */
export interface EventMark {
  readonly label: string;
  readonly color: number;
}

export const eventMark = (
  event: ChannelNotificationEvent,
  text: ChannelNotificationText,
  who: string | null = null,
): EventMark => ({
  label: [text.t(`channelNotifications.events.${event}`), who]
    .filter(Boolean)
    .join(' · '),
  color: EVENT_COLORS[event],
});

export const channelNotificationRuntime: {
  current: ChannelNotificationRuntime | null;
} = { current: null };

export interface RuleTarget {
  readonly id: string;
  readonly connectionId: string;
  readonly channelId: string | null;
}

/** The target part of a message: the connection, and the channel when the rule names one. */
export function targetOf(
  rule: Pick<RuleTarget, 'connectionId' | 'channelId'>,
): Pick<DiscordNotificationMessage, 'connectionId' | 'channelId'> {
  return rule.channelId
    ? { connectionId: rule.connectionId, channelId: rule.channelId }
    : { connectionId: rule.connectionId };
}

/** `value` cut to `max` characters with an ellipsis, never splitting a character. */
export function cut(value: string, max: number): string {
  const characters = [...value];
  if (characters.length <= max) return value;
  return `${characters
    .slice(0, max - 1)
    .join('')
    .trimEnd()}…`;
}

export interface NewTicketFacts {
  readonly id: string;
  readonly number: number;
  readonly title: string;
  readonly description: string | null;
}

/** Whom a ticket is for, on one line: the company and the contact, `Acme · Ada`; null when neither is known. */
export function whoLine(
  company: string | null | undefined,
  contact: string | null | undefined,
): string | null {
  const parts = [company?.trim(), contact?.trim()].filter(
    (part): part is string => Boolean(part),
  );
  return parts.length ? parts.join(' · ') : null;
}

/**
 * A new ticket as a channel shows it: `#number title` linking to the ticket's page, and the start of the description;
 * the company and contact are in `mark`'s line above the title.
 */
export function ticketCreatedMessage(
  ticket: NewTicketFacts,
  rule: Pick<RuleTarget, 'connectionId' | 'channelId'>,
  url: string | null,
  mark: EventMark,
): DiscordNotificationMessage {
  const description = (ticket.description ?? '').trim();
  const content = description ? cut(description, DESCRIPTION_MAX) : null;
  return {
    ...targetOf(rule),
    title: cut(`#${ticket.number} ${ticket.title.trim()}`, TITLE_MAX),
    ...(content ? { content } : {}),
    ...(url ? { url } : {}),
    ...mark,
  };
}

/**
 * A fact about a ticket as a channel shows it, the shape of a new ticket's post: `#number title` linking to the ticket's
 * page, and `lines` (what happened, the owner) as the content, the empty ones left out; the company and contact are
 * in `mark`'s line above the title.
 */
export function ticketFactMessage(
  ticket: { readonly number: number; readonly title: string },
  lines: readonly (string | null | undefined)[],
  rule: Pick<RuleTarget, 'connectionId' | 'channelId'>,
  url: string | null,
  mark: EventMark,
): DiscordNotificationMessage {
  const content = lines
    .map((line) => line?.trim())
    .filter((line): line is string => Boolean(line))
    .join('\n');
  return {
    ...targetOf(rule),
    title: cut(`#${ticket.number} ${ticket.title.trim()}`, TITLE_MAX),
    ...(content ? { content: cut(content, CONTENT_MAX) } : {}),
    ...(url ? { url } : {}),
    ...mark,
  };
}

/**
 * The idempotency key of a fact the sweep found, posted by one rule: `factKey` names the fact (a ticket, and for an SLA
 * breach its timer and due time), as `channelNotificationSends` records it.
 */
export const channelNotificationKey = (
  event: ChannelNotificationEvent,
  ruleId: string,
  factKey: string,
): string => `support.${event}:${ruleId}:${factKey}`;

/** The idempotency key of a new ticket's post by one rule: the same ticket is posted once per rule. */
export const ticketCreatedKey = (ticketId: string, ruleId: string): string =>
  `support.ticketCreated:${ticketId}:${ruleId}`;

const text = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : typeof value === 'number' || typeof value === 'boolean'
      ? String(value)
      : '';

const failure = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/**
 * Posts a new ticket to every enabled `ticketCreated` rule's channel once `connection`'s transaction commits. Neither
 * waits for the posts nor lets them fail the ticket: the commit callback starts them and returns.
 */
export function announceTicketCreated(
  connection: DatabaseConnection,
  ticketId: string,
): void {
  const runtime = channelNotificationRuntime.current;
  if (!runtime) return;
  connection.afterCommit(() => {
    postTicketCreated(runtime, ticketId).catch((error: unknown) =>
      runtime.warn('Posting a new ticket to the chat channels failed.', {
        ticketId,
        error: failure(error),
      }),
    );
  });
}

/** Sends one notification per enabled `ticketCreated` rule; a rule whose send fails is logged and the rest go on. */
export async function postTicketCreated(
  runtime: ChannelNotificationRuntime,
  ticketId: string,
): Promise<void> {
  const root = runtime.connection();
  const rules = await root.query
    .selectFrom(RULES_TABLE)
    .select(['id', 'connectionId', 'channelId'])
    .where('event', '=', 'ticketCreated')
    .where('enabled', '=', true)
    .orderBy('createdAt', 'asc')
    .execute();
  if (!rules.length) return;
  const ticket = await root.query
    .selectFrom('tickets')
    .select(['id', 'number', 'title', 'description', 'companyId', 'contactId'])
    .where('id', '=', ticketId)
    .executeTakeFirst();
  if (!ticket) return;
  const company = ticket.companyId
    ? await root.query
        .selectFrom('companies')
        .select(['name'])
        .where('id', '=', text(ticket.companyId))
        .executeTakeFirst()
    : undefined;
  const contact = ticket.contactId
    ? await root.query
        .selectFrom('contacts')
        .select(['name'])
        .where('id', '=', text(ticket.contactId))
        .executeTakeFirst()
    : undefined;
  const facts: NewTicketFacts = {
    id: ticketId,
    number: Number(ticket.number),
    title: text(ticket.title),
    description:
      ticket.description === null || ticket.description === undefined
        ? null
        : text(ticket.description),
  };
  const url = runtime.link(allTicketsPath(ticketId));
  const mark = eventMark(
    'ticketCreated',
    await runtime.language(),
    whoLine(
      company ? text(company.name) : null,
      contact ? text(contact.name) : null,
    ),
  );
  for (const row of rules) {
    const rule: RuleTarget = {
      id: text(row.id),
      connectionId: text(row.connectionId),
      channelId: row.channelId ? text(row.channelId) : null,
    };
    try {
      await runtime.send({
        idempotencyKey: ticketCreatedKey(ticketId, rule.id),
        source: { type: 'ticket', referenceId: ticketId },
        messages: {
          [DISCORD_NOTIFICATION_CHANNEL]: ticketCreatedMessage(
            facts,
            rule,
            url,
            mark,
          ),
        },
      });
    } catch (error) {
      runtime.warn('Posting a new ticket to a chat channel failed.', {
        ticketId,
        ruleId: rule.id,
        connectionId: rule.connectionId,
        error: failure(error),
      });
    }
  }
}

/**
 * Removes the rules of one rule id or one connection, and what each of them sent, in `connection`'s transaction: a rule
 * deleted on the settings page, or the rules of a connection that was deleted.
 */
export async function removeRules(
  connection: DatabaseConnection,
  where: { readonly ruleId: string } | { readonly connectionId: string },
): Promise<void> {
  const ids =
    'ruleId' in where
      ? [where.ruleId]
      : (
          await connection.query
            .selectFrom(RULES_TABLE)
            .select('id')
            .where('connectionId', '=', where.connectionId)
            .execute()
        ).map((row) => String(row.id));
  if (!ids.length) return;
  await connection.query
    .deleteFrom(SENDS_TABLE)
    .where('ruleId', 'in', ids)
    .execute();
  await connection.query
    .deleteFrom(RULES_TABLE)
    .where('id', 'in', ids)
    .execute();
}
