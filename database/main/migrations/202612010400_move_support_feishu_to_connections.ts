import { randomUUID } from 'node:crypto';

import { defineMigration } from '@nocobase/db';

// Feishu becomes `@nocobase/app-plugin-feishu`, over `@nocobase/app-plugin-connections`: the app of `supportFeishuApps`
// becomes a row of `connections` (platform `feishu`, a new id), and the Feishu rows of the messaging tables move from the
// connection `default` to that id. Requires `202612010001_connections_create_tables` and
// `202612010100_messaging_create_tables` from those plugins and `202612010200_move_support_im_to_messaging`, which all
// sort before this one.
//
// What only support needs stays support's: `supportFeishuConnections` holds which connection is support's Feishu and the
// service account its tickets are created by, which a disconnected app kept for the next connection. Support keeps one
// such row from now on, whether connected or not, so the id its chats and threads are kept under never changes; this
// migration makes it. A disconnected app (no App ID or secret) becomes no connection, its service account kept.
//
// The app secret cannot be resealed here: it is sealed for `support.feishu`, bound to the row id `default`, and a
// connection's secrets are sealed for `connections.feishu`, bound to the connection id, while a migration cannot reach
// the secrets service. So it is kept sealed as it was in `supportFeishuConnections.legacyAppSecret`, and the Support
// Feishu provider reseals it into the connection when the application starts (`SupportChannelConnection.reconcile`),
// then clears it. Until then the connection holds no secret and opens nothing.
//
// `down` puts the row back. A secret not yet resealed goes back as it was; one already resealed cannot be unsealed
// here, so the row goes back disconnected (no App ID or secret) and Feishu has to be connected again.

const LEGACY_ID = 'default';
const PLATFORM = 'feishu';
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
  name: '202612010400_move_support_feishu_to_connections',
  async up({ builder, query }) {
    await builder.createCollection('supportFeishuConnections', (c) => {
      // The `connections` row that is support's Feishu; it may not exist while Feishu is disconnected.
      c.string('id', { length: 64, nullable: false }).primary();
      // The account tickets from Feishu are created by, kept across disconnecting; empty until first connected.
      c.string('serviceUserId', { length: 255, nullable: true });
      // The app secret as `supportFeishuApps` sealed it, until it is resealed into the connection at start.
      c.text('legacyAppSecret', { nullable: true });
      c.datetimeTz('createdAt', { nullable: false });
      c.datetimeTz('updatedAt', { nullable: false });
    });

    const id = randomUUID();
    const now = new Date();
    const app = await query
      .selectFrom('supportFeishuApps')
      .selectAll()
      .where('id', '=', LEGACY_ID)
      .executeTakeFirst();
    const connected = Boolean(app && str(app.appId) && str(app.appSecret));
    if (app && connected) {
      const name = str(app.botName) || 'Feishu';
      await query
        .insertInto('connections')
        .values({
          id,
          platform: PLATFORM,
          name,
          enabled: Boolean(app.enabled),
          settings: JSON.stringify({
            appId: str(app.appId),
            domain: str(app.domain) === 'lark' ? 'lark' : 'feishu',
          }),
          secrets: null,
          // What the credentials were checked to be when they were saved.
          identity: JSON.stringify({ userId: str(app.botOpenId), name }),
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
      .insertInto('supportFeishuConnections')
      .values({
        id,
        serviceUserId: app ? str(app.serviceUserId) || null : null,
        legacyAppSecret: connected ? str(app!.appSecret) : null,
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
    // The demo's connection, if it made one, is tracked as the connection now; a disconnected one is no connection.
    if (connected)
      await query
        .updateTable('supportDemoRecords')
        .set({ collection: 'connections', recordId: id })
        .where('collection', '=', 'supportFeishuApps')
        .execute();
    else
      await query
        .deleteFrom('supportDemoRecords')
        .where('collection', '=', 'supportFeishuApps')
        .execute();

    await builder.dropCollection('supportFeishuApps');
  },

  async down({ builder, query }) {
    await builder.createCollection('supportFeishuApps', (c) => {
      c.string('id', { length: 36, nullable: false }).primary();
      c.string('appId', { length: 255, nullable: false });
      c.text('appSecret', { nullable: false });
      c.string('domain', { length: 16, nullable: false });
      c.boolean('enabled', { nullable: false, defaultValue: false });
      c.string('botOpenId', { length: 255, nullable: true });
      c.string('botName', { length: 255, nullable: true });
      c.string('serviceUserId', { length: 255, nullable: false });
      c.datetimeTz('createdAt', { nullable: false });
      c.datetimeTz('updatedAt', { nullable: false });
    });

    for (const support of await query
      .selectFrom('supportFeishuConnections')
      .selectAll()
      .execute()) {
      const id = str(support.id);
      const connection = await query
        .selectFrom('connections')
        .selectAll()
        .where('id', '=', id)
        .where('platform', '=', PLATFORM)
        .executeTakeFirst();
      const secret = str(support.legacyAppSecret);
      if (support.serviceUserId) {
        const identity =
          json<Record<string, unknown>>(connection?.identity) ?? {};
        const settings =
          json<Record<string, unknown>>(connection?.settings) ?? {};
        // Without a secret it can open, the app goes back disconnected, as Disconnect left one.
        const kept = Boolean(connection && secret);
        await query
          .insertInto('supportFeishuApps')
          .values({
            id: LEGACY_ID,
            appId: kept ? str(settings.appId) : '',
            appSecret: kept ? secret : '',
            domain: settings.domain === 'lark' ? 'lark' : 'feishu',
            enabled: kept ? Boolean(connection!.enabled) : false,
            botOpenId: kept ? str(identity.userId) || null : null,
            botName: kept
              ? str(identity.name) || str(connection!.name) || null
              : null,
            serviceUserId: str(support.serviceUserId),
            createdAt: connection?.createdAt ?? support.createdAt,
            updatedAt: connection?.updatedAt ?? support.updatedAt,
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
        .set({ collection: 'supportFeishuApps', recordId: LEGACY_ID })
        .where('collection', '=', 'connections')
        .where('recordId', '=', id)
        .execute();
    }

    await builder.dropCollection('supportFeishuConnections');
  },
});
