import { randomUUID } from 'node:crypto';

import { defineMigration } from '@nocobase/db';

// Slack becomes `@nocobase/app-plugin-slack`, over `@nocobase/app-plugin-connections`: the app of `supportSlackApps`
// becomes a row of `connections` (platform `slack`, a new id), and the Slack rows of the messaging tables move from the
// connection `default` to that id. Requires `202612010001_connections_create_tables` and
// `202612010100_messaging_create_tables` from those plugins and `202612010200_move_support_im_to_messaging`, which all
// sort before this one.
//
// What only support needs stays support's: `supportSlackConnections` holds which connection is support's Slack and the
// service account its tickets are created by. Support keeps one such row from now on, whether connected or not, so the
// id its chats and threads are kept under never changes; this migration makes it.
//
// The tokens cannot be resealed here: they are sealed for `support.slack`, bound to the row id `default`, and a
// connection's secrets are sealed for `connections.slack`, bound to the connection id, while a migration cannot reach
// the secrets service. So they are kept sealed as they were in `supportSlackConnections.legacyBotToken` and
// `legacyAppToken`, and the Support Slack provider reseals them into the connection when the application starts
// (`SupportChannelConnection.reconcile` in `server/support/channel-connection.ts`), then clears them. Until then the
// connection holds no tokens and opens nothing.
//
// `down` puts the row back. Tokens not yet resealed go back as they were; ones already resealed cannot be unsealed here,
// so the row goes back with empty tokens and Slack has to be connected again.

const LEGACY_ID = 'default';
const PLATFORM = 'slack';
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
  name: '202612010500_move_support_slack_to_connections',
  async up({ builder, query }) {
    await builder.createCollection('supportSlackConnections', (c) => {
      // The `connections` row that is support's Slack; it may not exist while Slack is disconnected.
      c.string('id', { length: 64, nullable: false }).primary();
      // The account tickets from Slack are created by; empty while disconnected.
      c.string('serviceUserId', { length: 255, nullable: true });
      // The tokens as `supportSlackApps` sealed them, until they are resealed into the connection at start.
      c.text('legacyBotToken', { nullable: true });
      c.text('legacyAppToken', { nullable: true });
      c.datetimeTz('createdAt', { nullable: false });
      c.datetimeTz('updatedAt', { nullable: false });
    });

    const id = randomUUID();
    const now = new Date();
    const app = await query
      .selectFrom('supportSlackApps')
      .selectAll()
      .where('id', '=', LEGACY_ID)
      .executeTakeFirst();
    if (app) {
      const name = str(app.botName) || 'Slack';
      await query
        .insertInto('connections')
        .values({
          id,
          platform: PLATFORM,
          name,
          enabled: Boolean(app.enabled),
          settings: JSON.stringify({}),
          secrets: null,
          // What the tokens were checked to be when they were saved.
          identity: JSON.stringify({
            userId: str(app.botUserId),
            name,
            teamId: str(app.teamId),
            teamName: str(app.teamName),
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
      .insertInto('supportSlackConnections')
      .values({
        id,
        serviceUserId: app ? str(app.serviceUserId) || null : null,
        legacyBotToken: app ? str(app.botToken) || null : null,
        legacyAppToken: app ? str(app.appToken) || null : null,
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
      .where('collection', '=', 'supportSlackApps')
      .execute();

    await builder.dropCollection('supportSlackApps');
  },

  async down({ builder, query }) {
    await builder.createCollection('supportSlackApps', (c) => {
      c.string('id', { length: 36, nullable: false }).primary();
      c.text('botToken', { nullable: false });
      c.text('appToken', { nullable: false });
      c.boolean('enabled', { nullable: false, defaultValue: false });
      c.string('botUserId', { length: 255, nullable: true });
      c.string('botName', { length: 255, nullable: true });
      c.string('teamId', { length: 255, nullable: true });
      c.string('teamName', { length: 255, nullable: true });
      c.string('serviceUserId', { length: 255, nullable: false });
      c.datetimeTz('createdAt', { nullable: false });
      c.datetimeTz('updatedAt', { nullable: false });
    });

    for (const support of await query
      .selectFrom('supportSlackConnections')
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
        await query
          .insertInto('supportSlackApps')
          .values({
            id: LEGACY_ID,
            botToken: str(support.legacyBotToken),
            appToken: str(support.legacyAppToken),
            enabled: Boolean(connection.enabled),
            botUserId: str(identity.userId) || null,
            botName: str(identity.name) || str(connection.name) || null,
            teamId: str(identity.teamId) || null,
            teamName: str(identity.teamName) || null,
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
        .set({ collection: 'supportSlackApps', recordId: LEGACY_ID })
        .where('collection', '=', 'connections')
        .where('recordId', '=', id)
        .execute();
    }

    await builder.dropCollection('supportSlackConnections');
  },
});
