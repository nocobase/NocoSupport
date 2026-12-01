import { randomUUID } from 'node:crypto';

import { defineMigration } from '@nocobase/db';

// NocoBase Studio becomes `@nocobase/app-plugin-nocobase-studio`, over `@nocobase/app-plugin-connections` and
// `@nocobase/app-plugin-issue-tracking`: the credential of `supportStudioApps` becomes a row of `connections` (platform
// `studio`, a new id; its server and default owner in the settings), and each task following a Studio issue becomes a
// row of `issueLinks` under that id, with the issue as the task last read it.
// Requires `202612010001_connections_create_tables` and `202612010900_issue_tracking_create_tables` from those plugins,
// which sort before this one. The tasks keep their own columns until `202612011400_drop_task_external_columns`.
//
// What only support needs stays support's: `supportStudioConnections` holds which connection is support's NocoBase Studio, where
// new issues go unless said. Support keeps one such row from now on, whether connected or not, so the id its
// tasks' links are kept under never changes; this migration makes it. A demo dataset that made the old connection now
// names the new row of `connections` instead.
//
// The credentials cannot be resealed here: they are sealed for `support-studio-credentials`, bound to the row id `studio`, and a
// connection's secrets are sealed for `connections.studio`, bound to the connection id, while a migration cannot reach the
// secrets service. So they are kept sealed as they were in `supportStudioConnections`, and the support provider reseals them
// into the connection when the application starts (`reconcile` in `server/support/channel-connection.ts`), then clears
// them. Until then the connection holds no secret and reads nothing.
//
// `down` puts the rows back. Credentials not yet resealed go back as they were; ones already resealed cannot be unsealed
// here, so the connection is left out and NocoBase Studio has to be connected again. The links go; the tasks still hold
// what they read.

const LEGACY_ID = 'studio';
const PLATFORM = 'studio';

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

/** `PM-12`, as Studio writes it in the issue's address. */
const shown = (url: string, key: string) => ({
  label:
    /\/issues\/([A-Za-z][A-Za-z0-9]{0,9}-\d{1,9})/u.exec(url)?.[1] ?? key,
  kind: 'issue',
});

export default defineMigration({
  name: '202612011300_move_support_studio_to_connections',
  async up({ builder, query }) {
    await builder.createCollection('supportStudioConnections', (c) => {
      // The `connections` row that is support's NocoBase Studio; it may not exist while NocoBase Studio is disconnected.
      c.string('id', { length: 64, nullable: false }).primary();
      // Where a new issue goes unless the person says otherwise.
      c.string('defaultRepo', { length: 255, nullable: true });
      // The server and the API key as `supportStudioApps` sealed them as one, until they are resealed at start.
      c.text('legacyToken', { nullable: true });
      c.datetimeTz('createdAt', { nullable: false });
      c.datetimeTz('updatedAt', { nullable: false });
    });

    const id = randomUUID();
    const now = new Date();
    const app = await query
      .selectFrom('supportStudioApps')
      .selectAll()
      .where('id', '=', LEGACY_ID)
      .executeTakeFirst();
    if (app) {
      await query
        .insertInto('connections')
        .values({
          id,
          platform: PLATFORM,
          name: 'NocoBase Studio',
          enabled: Boolean(app.enabled),
          settings: JSON.stringify({ server: str(app.server), defaultOwner: str(app.defaultOwner) || null }),
          secrets: null,
          // Who the credentials were when they were saved.
          identity: app.login ? JSON.stringify({ login: str(app.login) }) : null,
          state: app.enabled ? 'ok' : 'off',
          lastError: null,
          checkedAt: app.lastSyncAt ?? null,
          failures: 0,
          pausedUntil: null,
          createdAt: app.createdAt,
          updatedAt: app.updatedAt,
        })
        .execute();
      await query
        .updateTable('supportDemoRecords')
        .set({ collection: 'connections', recordId: id })
        .where('collection', '=', 'supportStudioApps')
        .where('recordId', '=', LEGACY_ID)
        .execute();
    }
    await query
      .insertInto('supportStudioConnections')
      .values({
        id,
        defaultRepo: app?.defaultRepo ?? null,
        legacyToken: app ? str(app.token) || null : null,
        createdAt: app?.createdAt ?? now,
        updatedAt: now,
      })
      .execute();

    // Each task following an issue here, as one link of the issue-tracking plugin, with the issue as last read.
    for (const task of await query
      .selectFrom('tasks')
      .selectAll()
      .where('externalPlatform', '=', PLATFORM)
      .execute()) {
      const key = str(task.externalKey);
      if (!key) continue;
      const url = str(task.externalUrl);
      const { label, kind } = shown(url, key);
      await query
        .insertInto('issueLinks')
        .values({
          id: randomUUID(),
          platform: PLATFORM,
          connectionId: id,
          key,
          label: label.slice(0, 255),
          url,
          subjectType: 'task',
          subjectId: str(task.id),
          title: str(task.title),
          body: task.description ?? null,
          closed: task.status === 'done',
          kind,
          assignee: task.externalAssignee ?? null,
          externalUpdatedAt: task.externalUpdatedAt ?? null,
          syncStatus: task.syncStatus === 'failed' ? 'failed' : 'synced',
          syncError: task.syncError ?? null,
          syncedAt: task.syncedAt ?? null,
          createdAt: task.createdAt,
          updatedAt: task.updatedAt,
        })
        .execute();
    }

    await builder.dropCollection('supportStudioApps');
  },

  async down({ builder, query }) {
    await builder.createCollection('supportStudioApps', (c) => {
      c.string('id', { length: 36, nullable: false }).primary();
      c.text('token', { nullable: false });
      c.text('webhookSecret', { nullable: true });
      c.string('server', { length: 255, nullable: true });
      c.string('login', { length: 255, nullable: true });
      c.string('defaultRepo', { length: 255, nullable: true });
      c.boolean('enabled', { nullable: false, defaultValue: true });
      c.datetimeTz('lastWebhookAt', { nullable: true });
      c.datetimeTz('lastSyncAt', { nullable: true });
      c.string('lastError', { length: 64, nullable: true });
      c.datetimeTz('createdAt', { nullable: false });
      c.datetimeTz('updatedAt', { nullable: false });
      c.string('defaultOwner', { length: 64, nullable: true });
    });

    for (const support of await query
      .selectFrom('supportStudioConnections')
      .selectAll()
      .execute()) {
      const id = str(support.id);
      const connection = await query
        .selectFrom('connections')
        .selectAll()
        .where('id', '=', id)
        .where('platform', '=', PLATFORM)
        .executeTakeFirst();
      if (connection && support.legacyToken) {
        const settings =
          json<Record<string, unknown>>(connection.settings) ?? {};
        const identity =
          json<Record<string, unknown>>(connection.identity) ?? {};
        await query
          .insertInto('supportStudioApps')
          .values({
            id: LEGACY_ID,
            token: str(support.legacyToken),
            webhookSecret: null,
            server: str(settings.server) || null,
            defaultOwner: str(settings.defaultOwner) || null,
            defaultRepo: support.defaultRepo ?? null,
            login: str(identity.login) || null,
            enabled: Boolean(connection.enabled),
            lastSyncAt: connection.checkedAt ?? null,
            lastError: null,
            createdAt: connection.createdAt,
            updatedAt: connection.updatedAt,
          })
          .execute();
        await query
          .updateTable('supportDemoRecords')
          .set({ collection: 'supportStudioApps', recordId: LEGACY_ID })
          .where('collection', '=', 'connections')
          .where('recordId', '=', id)
          .execute();
      }
      await query
        .deleteFrom('issueLinks')
        .where('platform', '=', PLATFORM)
        .where('connectionId', '=', id)
        .execute();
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
    }

    await builder.dropCollection('supportStudioConnections');
  },
});
