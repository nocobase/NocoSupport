import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// The Jira connection: a task follows a Jira issue as one follows a GitHub or Linear issue, through the same task
// columns (`202611080050_add_github_tasks`). One row: the credential (site, email and API token as one) and the
// webhook's secret sealed, the site in the clear too, the account it is, and the project new issues go to unless said.

const migration: MigrationDefinition = defineMigration({
  name: '202611100400_add_jira_tasks',
  async up({ builder }) {
    await builder.createCollection('supportJiraApps', (collection) => {
      collection.string('id', { length: 36, nullable: false }).primary();
      collection.text('token', { nullable: false });
      collection.text('webhookSecret', { nullable: false });
      collection.string('site', { length: 255, nullable: true });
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
    await builder.dropCollection('supportJiraApps');
  },
});

export default migration;
