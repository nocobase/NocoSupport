import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// A task can be someone else's: an issue on GitHub, which then says what the task is called and whether it is done.
// The task keeps which it is and how the last read went; the connection to GitHub is one row of its own.

const migration: MigrationDefinition = defineMigration({
  name: '202611080050_add_github_tasks',
  async up({ builder }) {
    await builder.alterCollection('tasks', (collection) => {
      collection.string('source', {
        length: 16,
        nullable: false,
        defaultValue: 'internal',
      });
      collection.string('externalPlatform', { length: 16, nullable: true });
      collection.string('externalKey', { length: 255, nullable: true });
      collection.string('externalUrl', { length: 1024, nullable: true });
      collection.string('syncStatus', { length: 16, nullable: true });
      collection.string('syncError', { length: 64, nullable: true });
      collection.datetimeTz('syncedAt', { nullable: true });
      collection.datetimeTz('externalUpdatedAt', { nullable: true });
      collection.unique(['externalPlatform', 'externalKey'], {
        name: 'uq_tasks_external',
      });
      collection.index('syncedAt', { name: 'idx_tasks_synced_at' });
    });
    await builder.createCollection('supportGithubApps', (collection) => {
      collection.string('id', { length: 36, nullable: false }).primary();
      collection.text('token', { nullable: false });
      collection.text('webhookSecret', { nullable: false });
      collection.string('login', { length: 255, nullable: true });
      collection.string('defaultRepo', { length: 255, nullable: true });
      collection.boolean('enabled', { nullable: false, defaultValue: true });
      collection.datetimeTz('lastWebhookAt', { nullable: true });
      collection.datetimeTz('lastSyncAt', { nullable: true });
      collection.string('lastError', { length: 64, nullable: true });
      collection.datetimeTz('createdAt', { nullable: false });
      collection.datetimeTz('updatedAt', { nullable: false });
    });
  },
  async down({ builder }) {
    await builder.dropCollection('supportGithubApps');
    await builder.alterCollection('tasks', (collection) => {
      collection.dropIndex('idx_tasks_synced_at');
      // unique() made a constraint, which PostgreSQL will not drop as an index; where the constraint is an
      // index (SQLite, MySQL) this drops the index.
      collection.dropConstraint('uq_tasks_external');
    });
    await builder.alterCollection('tasks', (collection) => {
      collection.dropField('externalUpdatedAt');
      collection.dropField('syncedAt');
      collection.dropField('syncError');
      collection.dropField('syncStatus');
      collection.dropField('externalUrl');
      collection.dropField('externalKey');
      collection.dropField('externalPlatform');
      collection.dropField('source');
    });
  },
});

export default migration;
