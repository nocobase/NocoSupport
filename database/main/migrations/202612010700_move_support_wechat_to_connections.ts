import { randomUUID } from 'node:crypto';

import { defineMigration } from '@nocobase/db';

// WeChat customer service becomes `@nocobase/app-plugin-wechat`, over `@nocobase/app-plugin-connections`: the WeCom app of
// `supportWechatApps` becomes a row of `connections` (platform `wechat`, a new id), the cursors of
// `supportWechatCursors` move to the plugin's `wechatCursors` under that id, and the WeChat rows of the messaging tables
// move from the connection `default` to it. Requires `202612010001_connections_create_tables`,
// `202612010100_messaging_create_tables` and `202612010001_wechat_create_tables` from those plugins, and
// `202612010200_move_support_im_to_messaging`, which all sort before this one.
//
// What only support needs stays support's: `supportWechatConnections` holds which connection is support's WeChat, the
// service account its tickets are created by, and the locale new chats are kept with. Support keeps one such row from now
// on, whether connected or not, so the id its chats are kept under never changes; this migration makes it.
//
// The secret, the callback token and the key cannot be resealed here: they are sealed for `support.wechat`, bound to the
// row id `default`, and a connection's secrets are sealed for `connections.wechat`, bound to the connection id, while a
// migration cannot reach the secrets service. So they are kept sealed as they were in `supportWechatConnections`, and the
// Support WeChat provider reseals them into the connection when the application starts (`reconcile` in
// `server/support/channel-connection.ts`), then clears them. Until then the connection holds no secrets and WeCom's
// callbacks are refused, which WeCom retries.
//
// `down` puts the rows back. Secrets not yet resealed go back as they were; ones already resealed cannot be unsealed here,
// so the row goes back with empty secrets and WeChat has to be connected again. When the callback last arrived is not
// kept by the connection, so it goes back empty.

const LEGACY_ID = 'default';
const PLATFORM = 'wechat';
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
  name: '202612010700_move_support_wechat_to_connections',
  async up({ builder, query }) {
    await builder.createCollection('supportWechatConnections', (c) => {
      // The `connections` row that is support's WeChat; it may not exist while WeChat is disconnected.
      c.string('id', { length: 64, nullable: false }).primary();
      // The account tickets from WeChat are created by; empty while disconnected.
      c.string('serviceUserId', { length: 255, nullable: true });
      // The locale new chats are kept with (`zh-CN` or `en-US`); empty for `zh-CN`.
      c.string('locale', { length: 16, nullable: true });
      // The secrets as `supportWechatApps` sealed them, until they are resealed into the connection at start.
      c.text('legacyAppSecret', { nullable: true });
      c.text('legacyCallbackToken', { nullable: true });
      c.text('legacyEncodingAesKey', { nullable: true });
      c.datetimeTz('createdAt', { nullable: false });
      c.datetimeTz('updatedAt', { nullable: false });
    });

    const id = randomUUID();
    const now = new Date();
    const app = await query
      .selectFrom('supportWechatApps')
      .selectAll()
      .where('id', '=', LEGACY_ID)
      .executeTakeFirst();
    if (app) {
      await query
        .insertInto('connections')
        .values({
          id,
          platform: PLATFORM,
          name: 'WeCom',
          enabled: Boolean(app.enabled),
          settings: JSON.stringify({ corpId: str(app.corpId) }),
          secrets: null,
          // What signing in proved when it was saved.
          identity: JSON.stringify({ corpId: str(app.corpId) }),
          state: app.enabled ? 'ok' : 'off',
          lastError: null,
          checkedAt: null,
          failures: 0,
          pausedUntil: null,
          // Messages from before the connection was made are not read, so it keeps the app's own time.
          createdAt: app.createdAt,
          updatedAt: app.updatedAt,
        })
        .execute();
    }
    await query
      .insertInto('supportWechatConnections')
      .values({
        id,
        serviceUserId: app ? str(app.serviceUserId) || null : null,
        locale: app ? str(app.locale) || null : null,
        legacyAppSecret: app ? str(app.appSecret) || null : null,
        legacyCallbackToken: app ? str(app.callbackToken) || null : null,
        legacyEncodingAesKey: app ? str(app.encodingAesKey) || null : null,
        createdAt: app?.createdAt ?? now,
        updatedAt: now,
      })
      .execute();
    for (const cursor of await query
      .selectFrom('supportWechatCursors')
      .selectAll()
      .execute())
      await query
        .insertInto('wechatCursors')
        .values({
          id: randomUUID(),
          connectionId: id,
          openKfId: str(cursor.openKfId),
          cursor: str(cursor.cursor),
          updatedAt: cursor.updatedAt,
        })
        .execute();
    for (const table of MESSAGING)
      await query
        .updateTable(table)
        .set({ connectionId: id })
        .where('platform', '=', PLATFORM)
        .where('connectionId', '=', LEGACY_ID)
        .execute();

    await builder.dropCollection('supportWechatCursors');
    await builder.dropCollection('supportWechatApps');
  },

  async down({ builder, query }) {
    await builder.createCollection('supportWechatApps', (c) => {
      c.string('id', { length: 36, nullable: false }).primary();
      c.string('corpId', { length: 64, nullable: false });
      c.text('appSecret', { nullable: false });
      c.text('callbackToken', { nullable: false });
      c.text('encodingAesKey', { nullable: false });
      c.boolean('enabled', { nullable: false, defaultValue: false });
      c.string('locale', { length: 16, nullable: false });
      c.datetimeTz('lastCallbackAt', { nullable: true });
      c.string('serviceUserId', { length: 255, nullable: false });
      c.datetimeTz('createdAt', { nullable: false });
      c.datetimeTz('updatedAt', { nullable: false });
    });
    await builder.createCollection('supportWechatCursors', (c) => {
      c.string('openKfId', { length: 64, nullable: false }).primary();
      c.string('cursor', { length: 255, nullable: false });
      c.datetimeTz('updatedAt', { nullable: false });
    });

    for (const support of await query
      .selectFrom('supportWechatConnections')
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
          .insertInto('supportWechatApps')
          .values({
            id: LEGACY_ID,
            corpId: str(settings.corpId),
            appSecret: str(support.legacyAppSecret),
            callbackToken: str(support.legacyCallbackToken),
            encodingAesKey: str(support.legacyEncodingAesKey),
            enabled: Boolean(connection.enabled),
            locale: str(support.locale) || 'zh-CN',
            lastCallbackAt: null,
            serviceUserId: str(support.serviceUserId),
            createdAt: connection.createdAt,
            updatedAt: connection.updatedAt,
          })
          .execute();
      }
      for (const cursor of await query
        .selectFrom('wechatCursors')
        .selectAll()
        .where('connectionId', '=', id)
        .execute())
        await query
          .insertInto('supportWechatCursors')
          .values({
            openKfId: str(cursor.openKfId),
            cursor: str(cursor.cursor),
            updatedAt: cursor.updatedAt,
          })
          .execute();
      await query.deleteFrom('wechatCursors').where('connectionId', '=', id).execute();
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
    }

    await builder.dropCollection('supportWechatConnections');
  },
});
