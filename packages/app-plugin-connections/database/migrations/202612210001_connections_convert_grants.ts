import { defineAuthorizationMigrationV1 } from '@nocobase/app-plugin-authorization/server';
import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// The Connections permission becomes a plain resource: `settings:connections` is `resource:connections` in roles, API
// keys and data rules, with the same actions. Spelled out: this must not follow what the plugin declares later.
const name = '202612210001_connections_convert_grants';
const journal = 'connectionsAuthorizationJournal';

const conversion = defineAuthorizationMigrationV1({
  name,
  journal,
  mappings: ['read', 'manage'].map((action) => ({
    from: { type: 'settings', id: 'connections', action },
    to: [{ type: 'resource', id: 'connections', action }],
  })),
});

const migration: MigrationDefinition = defineMigration({
  name,

  async up(context) {
    const { builder } = context;
    if (!(await builder.hasCollection(journal)))
      await builder.createCollection(journal, (c) => {
        c.string('key', { length: 128 }).primary().notNull();
        c.json('value').notNull();
        c.datetime('updatedAt').notNull();
      });
    await conversion.up(context);
  },

  async down(context) {
    await conversion.down?.(context);
    await context.builder.dropCollection(journal);
  },
});

export default migration;
