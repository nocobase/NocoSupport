import { randomUUID } from 'node:crypto';

import { defineMigration } from '@nocobase/db';

// Linear becomes `@nocobase/app-plugin-linear`, over `@nocobase/app-plugin-connections` and `@nocobase/app-plugin-issue-tracking`: the API
// key of `supportLinearApps` becomes a row of `connections` (platform `linear`, a new id), and each task following a
// Linear issue becomes a row of `issueLinks` under that id, with the issue as the task last read it.
// Requires `202612010001_connections_create_tables` and `202612010900_issue_tracking_create_tables` from those plugins,
// which sort before this one. The tasks keep their own columns until `202612011400_drop_task_external_columns`.
//
// What only support needs stays support's: `supportLinearConnections` holds which connection is support's Linear, where
// new issues go unless said. Support keeps one such row from now on, whether connected or not, so the id its
// tasks' links are kept under never changes; this migration makes it. A demo dataset that made the old connection now
// names the new row of `connections` instead.
//
// The credentials cannot be resealed here: they are sealed for `support-linear-credentials`, bound to the row id `linear`, and a
// connection's secrets are sealed for `connections.linear`, bound to the connection id, while a migration cannot reach the
// secrets service. So they are kept sealed as they were in `supportLinearConnections`, and the support provider reseals them
// into the connection when the application starts (`reconcile` in `server/support/channel-connection.ts`), then clears
// them. Until then the connection holds no secret and reads nothing.
//
// `down` puts the rows back. Credentials not yet resealed go back as they were; ones already resealed cannot be unsealed
// here, so the connection is left out and Linear has to be connected again. The links go; the tasks still hold
// what they read.

const LEGACY_ID = 'linear';
const PLATFORM = 'linear';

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

/** `ENG-123`, as Linear writes it in the issue's address. */
const shown = (url: string, key: string) => ({
  label:
    /\/issue\/([A-Za-z][A-Za-z0-9_]{0,9}-\d{1,9})/u.exec(url)?.[1] ?? key,
  kind: 'issue',
});

export default defineMigration({
  name: '202612011100_move_support_linear_to_connections',
  async up({ builder, query }) {
    await builder.createCollection('supportLinearConnections', (c) => {
      // The `connections` row that is support's Linear; it may not exist while Linear is disconnected.
      c.string('id', { length: 64, nullable: false }).primary();
      // Where a new issue goes unless the person says otherwise.
      c.string('defaultRepo', { length: 255, nullable: true });
      // When Linear last reached the webhook with a signed delivery, for settings to say it works.
      c.datetimeTz('lastWebhookAt', { nullable: true });
      // The API key and the webhook's signing secret as `supportLinearApps` sealed them, until they are resealed at start.
      c.text('legacyToken', { nullable: true });
      c.text('legacyWebhookSecret', { nullable: true });
      c.datetimeTz('createdAt', { nullable: false });
      c.datetimeTz('updatedAt', { nullable: false });
    });

    const id = randomUUID();
    const now = new Date();
    const app = await query
      .selectFrom('supportLinearApps')
      .selectAll()
      .where('id', '=', LEGACY_ID)
      .executeTakeFirst();
    if (app) {
      await query
        .insertInto('connections')
        .values({
          id,
          platform: PLATFORM,
          name: 'Linear',
          enabled: Boolean(app.enabled),
          settings: JSON.stringify({}),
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
        .where('collection', '=', 'supportLinearApps')
        .where('recordId', '=', LEGACY_ID)
        .execute();
    }
    await query
      .insertInto('supportLinearConnections')
      .values({
        id,
        defaultRepo: app?.defaultRepo ?? null,
        lastWebhookAt: app?.lastWebhookAt ?? null,
        legacyToken: app ? str(app.token) || null : null,
        legacyWebhookSecret: app ? str(app.webhookSecret) || null : null,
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

    await builder.dropCollection('supportLinearApps');
  },

  async down({ builder, query }) {
    await builder.createCollection('supportLinearApps', (c) => {
      c.string('id', { length: 36, nullable: false }).primary();
      c.text('token', { nullable: false });
      c.text('webhookSecret', { nullable: false });
      c.string('login', { length: 255, nullable: true });
      c.string('defaultRepo', { length: 255, nullable: true });
      c.boolean('enabled', { nullable: false, defaultValue: true });
      c.datetimeTz('lastWebhookAt', { nullable: true });
      c.datetimeTz('lastSyncAt', { nullable: true });
      c.string('lastError', { length: 64, nullable: true });
      c.datetimeTz('createdAt', { nullable: false });
      c.datetimeTz('updatedAt', { nullable: false });
    });

    for (const support of await query
      .selectFrom('supportLinearConnections')
      .selectAll()
      .execute()) {
      const id = str(support.id);
      const connection = await query
        .selectFrom('connections')
        .selectAll()
        .where('id', '=', id)
        .where('platform', '=', PLATFORM)
        .executeTakeFirst();
      if (connection && support.legacyToken && support.legacyWebhookSecret) {
        const identity =
          json<Record<string, unknown>>(connection.identity) ?? {};
        await query
          .insertInto('supportLinearApps')
          .values({
            id: LEGACY_ID,
            token: str(support.legacyToken),
            webhookSecret: str(support.legacyWebhookSecret),
            defaultRepo: support.defaultRepo ?? null,
            lastWebhookAt: support.lastWebhookAt ?? null,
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
          .set({ collection: 'supportLinearApps', recordId: LEGACY_ID })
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

    await builder.dropCollection('supportLinearConnections');
  },
});
