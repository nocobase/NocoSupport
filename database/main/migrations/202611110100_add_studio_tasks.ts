import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// The NocoBase Studio connection: a task follows a Studio issue as one follows a GitHub, Linear or Jira issue, through
// the same task columns (`202611080050_add_github_tasks`). One row: the credential (the server's address and an API
// key as one) sealed, the address in the clear too, the account the key is, and the project new issues go to unless
// said. Studio sends no webhooks; the webhook columns are there because every connection row has them (the shared
// service writes a secret with the demo's connection).

const migration: MigrationDefinition = defineMigration({
  name: '202611110100_add_studio_tasks',
  async up({ builder }) {
    await builder.createCollection('supportStudioApps', (collection) => {
      collection.string('id', { length: 36, nullable: false }).primary();
      collection.text('token', { nullable: false });
      collection.text('webhookSecret', { nullable: true });
      collection.string('server', { length: 255, nullable: true });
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
    await builder.dropCollection('supportStudioApps');
  },
});

export default migration;
