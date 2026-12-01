import { randomUUID } from 'node:crypto';

import { defineMigration } from '@nocobase/db';

// Discord becomes `@nocobase/app-plugin-discord`, over `@nocobase/app-plugin-connections`: the bot of `supportDiscordApps`
// becomes a row of `connections` (platform `discord`, a new id), and the Discord rows of the messaging tables move from
// the connection `default` to that id. Requires `202612010001_connections_create_tables` and
// `202612010100_messaging_create_tables` from those plugins and `202612010200_move_support_im_to_messaging`, which all
// sort before this one.
//
// What only support needs stays support's: `supportDiscordConnections` holds which connection is support's Discord and
// the service account its tickets are created by. Support keeps one such row from now on, whether connected or not, so
// the id its chats and threads are kept under never changes; this migration makes it.
//
// The bot token cannot be resealed here: it is sealed for `support.discord`, bound to the row id `default`, and a
// connection's secrets are sealed for `connections.discord`, bound to the connection id, while a migration cannot reach
// the secrets service. So it is kept sealed as it was in `supportDiscordConnections.legacyBotToken`, and the Support
// Discord provider reseals it into the connection when the application starts (`reconcile` in
// `server/providers/support-discord.ts`), then clears it. Until then the connection holds no token and opens nothing.
//
// `down` puts the row back. A token not yet resealed goes back as it was; one already resealed cannot be unsealed here,
// so the row goes back with an empty token and Discord has to be connected again.

const LEGACY_ID = 'default';
const PLATFORM = 'discord';
const MESSAGING = [
  'messagingChats',
  'messagingThreads',
  'messagingInbound',
  'messagingOutbound',
  'messagingSenders',
] as const;

const str = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : typeof value === 'number' || typeof value === 'boolean'
      ? String(value)
      : '';

const json = <T>(value: unknown): T | null => {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string') return value as T;
  try {
    return JSON.parse(value) as T;
  } catch {
    return null;
  }
};

export default defineMigration({
  name: '202612010300_move_support_discord_to_connections',
  async up({ builder, query }) {
    await builder.createCollection('supportDiscordConnections', (c) => {
      // The `connections` row that is support's Discord; it may not exist while Discord is disconnected.
      c.string('id', { length: 64, nullable: false }).primary();
      // The account tickets from Discord are created by; empty while disconnected.
      c.string('serviceUserId', { length: 255, nullable: true });
      // The bot token as `supportDiscordApps` sealed it, until it is resealed into the connection at start.
      c.text('legacyBotToken', { nullable: true });
      c.datetimeTz('createdAt', { nullable: false });
      c.datetimeTz('updatedAt', { nullable: false });
    });

    const id = randomUUID();
    const now = new Date();
    const app = await query
      .selectFrom('supportDiscordApps')
      .selectAll()
      .where('id', '=', LEGACY_ID)
      .executeTakeFirst();
    if (app) {
      const name = str(app.botName) || 'Discord';
      await query
        .insertInto('connections')
        .values({
          id,
          platform: PLATFORM,
          name,
          enabled: Boolean(app.enabled),
          settings: JSON.stringify({
            staffRoleIds: json<string[]>(app.staffRoleIds) ?? [],
          }),
          secrets: null,
          // What the token was checked to be when it was saved.
          identity: JSON.stringify({
            userId: str(app.botUserId),
            name,
            applicationId: str(app.applicationId),
            readsMessages: true,
          }),
          state: app.enabled ? 'ok' : 'off',
          lastError: null,
          checkedAt: null,
          failures: 0,
          pausedUntil: null,
          createdAt: app.createdAt,
          updatedAt: app.updatedAt,
        })
        .execute();
    }
    await query
      .insertInto('supportDiscordConnections')
      .values({
        id,
        serviceUserId: app ? str(app.serviceUserId) || null : null,
        legacyBotToken: app ? str(app.botToken) || null : null,
        createdAt: app?.createdAt ?? now,
        updatedAt: now,
      })
      .execute();
    for (const table of MESSAGING)
      await query
        .updateTable(table)
        .set({ connectionId: id })
        .where('platform', '=', PLATFORM)
        .where('connectionId', '=', LEGACY_ID)
        .execute();
    // The demo's connection, if it made one, is tracked as the connection now.
    await query
      .updateTable('supportDemoRecords')
      .set({ collection: 'connections', recordId: id })
      .where('collection', '=', 'supportDiscordApps')
      .execute();

    await builder.dropCollection('supportDiscordApps');
  },

  async down({ builder, query }) {
    await builder.createCollection('supportDiscordApps', (c) => {
      c.string('id', { length: 36, nullable: false }).primary();
      c.text('botToken', { nullable: false });
      c.boolean('enabled', { nullable: false, defaultValue: false });
      c.string('applicationId', { length: 32, nullable: false });
      c.string('botUserId', { length: 32, nullable: false });
      c.string('botName', { length: 255, nullable: true });
      c.json('staffRoleIds', { nullable: true });
      c.string('serviceUserId', { length: 255, nullable: false });
      c.datetimeTz('createdAt', { nullable: false });
      c.datetimeTz('updatedAt', { nullable: false });
    });

    for (const support of await query
      .selectFrom('supportDiscordConnections')
      .selectAll()
      .execute()) {
      const id = str(support.id);
      const connection = await query
        .selectFrom('connections')
        .selectAll()
        .where('id', '=', id)
        .where('platform', '=', PLATFORM)
        .executeTakeFirst();
      if (connection && support.serviceUserId) {
        const identity =
          json<Record<string, unknown>>(connection.identity) ?? {};
        const settings =
          json<Record<string, unknown>>(connection.settings) ?? {};
        await query
          .insertInto('supportDiscordApps')
          .values({
            id: LEGACY_ID,
            botToken: str(support.legacyBotToken),
            enabled: Boolean(connection.enabled),
            applicationId: str(identity.applicationId),
            botUserId: str(identity.userId),
            botName: str(identity.name) || str(connection.name) || null,
            staffRoleIds: JSON.stringify(
              Array.isArray(settings.staffRoleIds) ? settings.staffRoleIds : [],
            ),
            serviceUserId: str(support.serviceUserId),
            createdAt: connection.createdAt,
            updatedAt: connection.updatedAt,
          })
          .execute();
      }
      if (connection) {
        await query
          .deleteFrom('connectionWebhookEvents')
          .where('connectionId', '=', id)
          .execute();
        await query
          .deleteFrom('connectionRuns')
          .where('connectionId', '=', id)
          .execute();
        await query.deleteFrom('connections').where('id', '=', id).execute();
      }
      for (const table of MESSAGING)
        await query
          .updateTable(table)
          .set({ connectionId: LEGACY_ID })
          .where('platform', '=', PLATFORM)
          .where('connectionId', '=', id)
          .execute();
      await query
        .updateTable('supportDemoRecords')
        .set({ collection: 'supportDiscordApps', recordId: LEGACY_ID })
        .where('collection', '=', 'connections')
        .where('recordId', '=', id)
        .execute();
    }

    await builder.dropCollection('supportDiscordConnections');
  },
});
