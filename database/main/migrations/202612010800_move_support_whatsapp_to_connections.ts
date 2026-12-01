import { randomUUID } from 'node:crypto';

import { defineMigration } from '@nocobase/db';

// WhatsApp becomes `@nocobase/app-plugin-whatsapp`, over `@nocobase/app-plugin-connections`: the number of
// `supportWhatsappApps` becomes a row of `connections` (platform `whatsapp`, a new id), its templates move from
// `supportWhatsappTemplates` to the plugin's `whatsappTemplates` under that id, when they were last copied becomes a
// `templates` run of the connection, and the WhatsApp rows of the messaging tables move from the connection `default` to
// that id. Requires `202612010001_connections_create_tables`, `202612010100_messaging_create_tables`,
// `202612010001_whatsapp_create_tables` from those plugins and `202612010200_move_support_im_to_messaging`, which all sort
// before this one.
//
// What only support needs stays support's: `supportWhatsappConnections` holds which connection is support's WhatsApp,
// the service account its tickets are created by, the locale its conversations were kept with, and when Meta last
// called. Support keeps one such row from now on, whether connected or not, so the id its conversations are kept under
// never changes; this migration makes it.
//
// The three secrets cannot be resealed here: they are sealed for `support.whatsapp`, bound to the row id `default`, and a
// connection's secrets are sealed for `connections.whatsapp`, bound to the connection id, while a migration cannot reach
// the secrets service. So they are kept sealed as they were in `supportWhatsappConnections`' legacy columns, and the
// Support WhatsApp provider reseals them into the connection when the application starts (`reconcile` in
// `server/support/channel-connection.ts`), then clears them. Until then the connection holds no secrets: Meta's
// deliveries are refused (and redelivered by Meta) and nothing is sent.
//
// `down` puts the rows back. Secrets not yet resealed go back as they were; ones already resealed cannot be unsealed
// here, so the row goes back with empty secrets and WhatsApp has to be connected again.

const LEGACY_ID = 'default';
const PLATFORM = 'whatsapp';
const TEMPLATES_RUN = 'templates';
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
  name: '202612010800_move_support_whatsapp_to_connections',
  async up({ builder, query }) {
    await builder.createCollection('supportWhatsappConnections', (c) => {
      // The `connections` row that is support's WhatsApp; it may not exist while WhatsApp is disconnected.
      c.string('id', { length: 64, nullable: false }).primary();
      // The account tickets from WhatsApp are created by; empty while disconnected.
      c.string('serviceUserId', { length: 255, nullable: true });
      // The locale a new conversation is kept with.
      c.string('locale', { length: 16, nullable: true });
      // When Meta last called, as kept before the connections inbox did.
      c.datetimeTz('lastWebhookAt', { nullable: true });
      // The secrets as `supportWhatsappApps` sealed them, until they are resealed into the connection at start.
      c.text('legacyAccessToken', { nullable: true });
      c.text('legacyAppSecret', { nullable: true });
      c.text('legacyVerifyToken', { nullable: true });
      c.datetimeTz('createdAt', { nullable: false });
      c.datetimeTz('updatedAt', { nullable: false });
    });

    const id = randomUUID();
    const now = new Date();
    const app = await query
      .selectFrom('supportWhatsappApps')
      .selectAll()
      .where('id', '=', LEGACY_ID)
      .executeTakeFirst();
    if (app) {
      const name = str(app.displayName) || 'WhatsApp';
      await query
        .insertInto('connections')
        .values({
          id,
          platform: PLATFORM,
          name,
          enabled: Boolean(app.enabled),
          settings: JSON.stringify({
            phoneNumberId: str(app.phoneNumberId),
            wabaId: str(app.wabaId) || null,
          }),
          secrets: null,
          // What the number was read as when it was saved.
          identity: JSON.stringify({
            name: str(app.displayName) || null,
            displayPhone: str(app.displayPhone) || null,
            qualityRating: null,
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
      // When the templates were last copied, and how the last copy went, as the connection's runs.
      if (app.templatesSyncedAt)
        await query
          .insertInto('connectionRuns')
          .values({
            id: randomUUID(),
            connectionId: id,
            kind: TEMPLATES_RUN,
            state: 'succeeded',
            startedAt: app.templatesSyncedAt,
            finishedAt: app.templatesSyncedAt,
            error: null,
            counts: null,
          })
          .execute();
      if (app.templatesSyncError)
        await query
          .insertInto('connectionRuns')
          .values({
            id: randomUUID(),
            connectionId: id,
            kind: TEMPLATES_RUN,
            state: 'failed',
            startedAt: app.updatedAt ?? now,
            finishedAt: app.updatedAt ?? now,
            error: str(app.templatesSyncError),
            counts: null,
          })
          .execute();
      for (const template of await query
        .selectFrom('supportWhatsappTemplates')
        .selectAll()
        .execute())
        await query
          .insertInto('whatsappTemplates')
          .values({
            id: randomUUID(),
            connectionId: id,
            templateId: str(template.id),
            name: str(template.name),
            language: str(template.language),
            category: str(template.category),
            status: str(template.status),
            parameterFormat: str(template.parameterFormat) || 'POSITIONAL',
            components: JSON.stringify(json<unknown>(template.components) ?? []),
            syncedAt: template.syncedAt,
          })
          .execute();
    }
    await query
      .insertInto('supportWhatsappConnections')
      .values({
        id,
        serviceUserId: app ? str(app.serviceUserId) || null : null,
        locale: app ? str(app.locale) || null : null,
        lastWebhookAt: app?.lastWebhookAt ?? null,
        legacyAccessToken: app ? str(app.accessToken) || null : null,
        legacyAppSecret: app ? str(app.appSecret) || null : null,
        legacyVerifyToken: app ? str(app.verifyToken) || null : null,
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

    await builder.dropCollection('supportWhatsappTemplates');
    await builder.dropCollection('supportWhatsappApps');
  },

  async down({ builder, query }) {
    await builder.createCollection('supportWhatsappApps', (c) => {
      c.string('id', { length: 36, nullable: false }).primary();
      c.string('phoneNumberId', { length: 255, nullable: false });
      c.text('accessToken', { nullable: false });
      c.text('appSecret', { nullable: false });
      c.text('verifyToken', { nullable: false });
      c.boolean('enabled', { nullable: false, defaultValue: false });
      c.string('displayPhone', { length: 64, nullable: true });
      c.string('displayName', { length: 255, nullable: true });
      c.string('locale', { length: 16, nullable: false });
      c.datetimeTz('lastWebhookAt', { nullable: true });
      c.string('serviceUserId', { length: 255, nullable: false });
      c.datetimeTz('createdAt', { nullable: false });
      c.datetimeTz('updatedAt', { nullable: false });
      c.string('wabaId', { length: 255, nullable: true });
      c.datetimeTz('templatesSyncedAt', { nullable: true });
      c.string('templatesSyncError', { length: 64, nullable: true });
    });
    await builder.createCollection('supportWhatsappTemplates', (c) => {
      c.string('id', { length: 255, nullable: false }).primary();
      c.string('name', { length: 512, nullable: false });
      c.string('language', { length: 32, nullable: false });
      c.string('category', { length: 32, nullable: false });
      c.string('status', { length: 32, nullable: false });
      c.string('parameterFormat', { length: 16, nullable: false });
      c.json('components', { nullable: false });
      c.datetimeTz('syncedAt', { nullable: false });
      c.index('status');
    });

    for (const support of await query
      .selectFrom('supportWhatsappConnections')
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
        const runs = await query
          .selectFrom('connectionRuns')
          .selectAll()
          .where('connectionId', '=', id)
          .where('kind', '=', TEMPLATES_RUN)
          .where('state', 'in', ['succeeded', 'failed'])
          .orderBy('startedAt', 'desc')
          .execute();
        const succeeded = runs.find((run) => run.state === 'succeeded');
        await query
          .insertInto('supportWhatsappApps')
          .values({
            id: LEGACY_ID,
            phoneNumberId: str(settings.phoneNumberId),
            accessToken: str(support.legacyAccessToken),
            appSecret: str(support.legacyAppSecret),
            verifyToken: str(support.legacyVerifyToken),
            enabled: Boolean(connection.enabled),
            displayPhone: str(identity.displayPhone) || null,
            displayName: str(identity.name) || null,
            locale: str(support.locale) || 'en-US',
            lastWebhookAt: support.lastWebhookAt ?? null,
            serviceUserId: str(support.serviceUserId),
            createdAt: connection.createdAt,
            updatedAt: connection.updatedAt,
            wabaId: str(settings.wabaId) || null,
            templatesSyncedAt: succeeded?.finishedAt ?? null,
            templatesSyncError:
              runs[0]?.state === 'failed'
                ? str(runs[0].error).slice(0, 64) || null
                : null,
          })
          .execute();
        for (const template of await query
          .selectFrom('whatsappTemplates')
          .selectAll()
          .where('connectionId', '=', id)
          .execute())
          await query
            .insertInto('supportWhatsappTemplates')
            .values({
              id: str(template.templateId),
              name: str(template.name),
              language: str(template.language),
              category: str(template.category),
              status: str(template.status),
              parameterFormat: str(template.parameterFormat),
              components: JSON.stringify(
                json<unknown>(template.components) ?? [],
              ),
              syncedAt: template.syncedAt,
            })
            .execute();
      }
      if (connection) {
        await query
          .deleteFrom('whatsappTemplates')
          .where('connectionId', '=', id)
          .execute();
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

    await builder.dropCollection('supportWhatsappConnections');
  },
});
