import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// The Linear connection: a task follows a Linear issue as one follows a GitHub issue, through the same task columns
// (`202611080050_add_github_tasks`). One row, as GitHub's: its API key and the webhook's signing secret sealed, the
// account it is, and the team new issues go to unless said.

const migration: MigrationDefinition = defineMigration({
  name: '202611100300_add_linear_tasks',
  async up({ builder }) {
    await builder.createCollection('supportLinearApps', (collection) => {
      collection.string('id', { length: 36, nullable: false }).primary();
      collection.text('token', { nullable: false });
      // Linear makes the signing secret when the webhook is added there; one is kept until it is pasted here.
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
    await builder.dropCollection('supportLinearApps');
  },
});

export default migration;
