import { randomUUID } from 'node:crypto';

import { defineMigration } from '@nocobase/db';

// Teams becomes `@nocobase/app-plugin-teams`, over `@nocobase/app-plugin-connections`: the bot of `supportTeamsApps`
// becomes a row of `connections` (platform `teams`, a new id), where each channel is served from moves from
// `supportTeamsChannels` to the plugin's `teamsChannels` under that id, and the Teams rows of the messaging tables move
// from the connection `default` to it. Requires `202612010001_connections_create_tables`,
// `202612010100_messaging_create_tables` and `202612010001_teams_create_tables` from those plugins and
// `202612010200_move_support_im_to_messaging`, which all sort before this one.
//
// What only support needs stays support's: `supportTeamsConnections` holds which connection is support's Teams, the
// service account its tickets are created by, and when Microsoft last reached the messaging endpoint. Support keeps one
// such row from now on, whether connected or not, so the id its chats and threads are kept under never changes; this
// migration makes it.
//
// The client secret cannot be resealed here: it is sealed for `support.teams`, bound to the row id `default`, and a
// connection's secrets are sealed for `connections.teams`, bound to the connection id, while a migration cannot reach the
// secrets service. So it is kept sealed as it was in `supportTeamsConnections.legacyAppSecret`, and the Support Teams
// provider reseals it into the connection when the application starts (`reconcile` in
// `server/support/channel-connection.ts`), then clears it. Until then the connection holds no secret and sends nothing.
//
// `down` puts the rows back. A secret not yet resealed goes back as it was; one already resealed cannot be unsealed here,
// so the row goes back with an empty secret and Teams has to be connected again.

const LEGACY_ID = 'default';
const PLATFORM = 'teams';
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
  name: '202612010600_move_support_teams_to_connections',
  async up({ builder, query }) {
    await builder.createCollection('supportTeamsConnections', (c) => {
      // The `connections` row that is support's Teams; it may not exist while Teams is disconnected.
      c.string('id', { length: 64, nullable: false }).primary();
      // The account tickets from Teams are created by; empty while disconnected.
      c.string('serviceUserId', { length: 255, nullable: true });
      // The client secret as `supportTeamsApps` sealed it, until it is resealed into the connection at start.
      c.text('legacyAppSecret', { nullable: true });
      // When Microsoft last reached the messaging endpoint with a signed activity, for settings to say it works.
      c.datetimeTz('lastActivityAt', { nullable: true });
      c.datetimeTz('createdAt', { nullable: false });
      c.datetimeTz('updatedAt', { nullable: false });
    });

    const id = randomUUID();
    const now = new Date();
    const app = await query
      .selectFrom('supportTeamsApps')
      .selectAll()
      .where('id', '=', LEGACY_ID)
      .executeTakeFirst();
    if (app) {
      await query
        .insertInto('connections')
        .values({
          id,
          platform: PLATFORM,
          name: 'Microsoft Teams',
          enabled: Boolean(app.enabled),
          settings: JSON.stringify({
            appId: str(app.appId),
            tenantId: str(app.tenantId),
            multiTenant: Boolean(app.multiTenant),
          }),
          secrets: null,
          // What the credentials were checked to be when they were saved.
          identity: JSON.stringify({
            appId: str(app.appId),
            tenantId: str(app.tenantId),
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
      .insertInto('supportTeamsConnections')
      .values({
        id,
        serviceUserId: app ? str(app.serviceUserId) || null : null,
        legacyAppSecret: app ? str(app.appSecret) || null : null,
        lastActivityAt: app?.lastActivityAt ?? null,
        createdAt: app?.createdAt ?? now,
        updatedAt: now,
      })
      .execute();
    for (const channel of await query
      .selectFrom('supportTeamsChannels')
      .selectAll()
      .execute())
      await query
        .insertInto('teamsChannels')
        .values({
          id: randomUUID(),
          connectionId: id,
          chatId: str(channel.chatId),
          serviceUrl: str(channel.serviceUrl),
          teamId: channel.teamId ?? null,
          createdAt: channel.createdAt,
          updatedAt: channel.updatedAt,
        })
        .execute();
    for (const table of MESSAGING)
      await query
        .updateTable(table)
        .set({ connectionId: id })
        .where('platform', '=', PLATFORM)
        .where('connectionId', '=', LEGACY_ID)
        .execute();

    await builder.dropCollection('supportTeamsChannels');
    await builder.dropCollection('supportTeamsApps');
  },

  async down({ builder, query }) {
    await builder.createCollection('supportTeamsApps', (c) => {
      c.string('id', { length: 36, nullable: false }).primary();
      c.string('appId', { length: 64, nullable: false });
      c.text('appSecret', { nullable: false });
      c.string('tenantId', { length: 64, nullable: false });
      c.boolean('multiTenant', { nullable: false, defaultValue: false });
      c.boolean('enabled', { nullable: false, defaultValue: false });
      c.datetimeTz('lastActivityAt', { nullable: true });
      c.string('serviceUserId', { length: 255, nullable: false });
      c.datetimeTz('createdAt', { nullable: false });
      c.datetimeTz('updatedAt', { nullable: false });
    });
    await builder.createCollection('supportTeamsChannels', (c) => {
      c.string('chatId', { length: 255, nullable: false }).primary();
      c.string('serviceUrl', { length: 512, nullable: false });
      c.string('teamId', { length: 255, nullable: true });
      c.datetimeTz('createdAt', { nullable: false });
      c.datetimeTz('updatedAt', { nullable: false });
    });

    for (const support of await query
      .selectFrom('supportTeamsConnections')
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
        const settings =
          json<Record<string, unknown>>(connection.settings) ?? {};
        await query
          .insertInto('supportTeamsApps')
          .values({
            id: LEGACY_ID,
            appId: str(settings.appId),
            appSecret: str(support.legacyAppSecret),
            tenantId: str(settings.tenantId),
            multiTenant: settings.multiTenant === true,
            enabled: Boolean(connection.enabled),
            lastActivityAt: support.lastActivityAt ?? null,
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
      for (const channel of await query
        .selectFrom('teamsChannels')
        .selectAll()
        .where('connectionId', '=', id)
        .execute())
        await query
          .insertInto('supportTeamsChannels')
          .values({
            chatId: str(channel.chatId),
            serviceUrl: str(channel.serviceUrl),
            teamId: channel.teamId ?? null,
            createdAt: channel.createdAt,
            updatedAt: channel.updatedAt,
          })
          .execute();
      await query.deleteFrom('teamsChannels').where('connectionId', '=', id).execute();
      for (const table of MESSAGING)
        await query
          .updateTable(table)
          .set({ connectionId: LEGACY_ID })
          .where('platform', '=', PLATFORM)
          .where('connectionId', '=', id)
          .execute();
    }

    await builder.dropCollection('supportTeamsConnections');
  },
});
