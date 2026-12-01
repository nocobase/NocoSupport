import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// The links between business records and the issues they follow, each with the issue as last read. Every link says which
// platform and connection the issue is read through.

const migration: MigrationDefinition = defineMigration({
  name: '202612010900_issue_tracking_create_tables',
  async up({ builder }) {
    await builder.createCollection('issueLinks', (c) => {
      c.string('id', { length: 36, nullable: false }).primary();
      c.string('platform', { length: 32, nullable: false });
      c.string('connectionId', { length: 64, nullable: false });
      // What identifies the issue on its platform for good, in lower case where its names are not case sensitive.
      c.string('key', { length: 255, nullable: false });
      // How people read it, such as `Owner/Repo#12` or `ENG-123`.
      c.string('label', { length: 255, nullable: false });
      c.string('url', { length: 1024, nullable: false });
      c.string('subjectType', { length: 32, nullable: false });
      c.string('subjectId', { length: 64, nullable: false });
      // The issue as last read.
      c.string('title', { length: 255, nullable: false });
      c.text('body', { nullable: true });
      c.boolean('closed', { nullable: false, defaultValue: false });
      c.string('kind', { length: 16, nullable: false, defaultValue: 'issue' });
      c.string('assignee', { length: 255, nullable: true });
      c.datetimeTz('externalUpdatedAt', { nullable: true });
      c.string('syncStatus', {
        length: 16,
        nullable: false,
        defaultValue: 'synced',
      });
      c.string('syncError', { length: 64, nullable: true });
      c.datetimeTz('syncedAt', { nullable: true });
      c.datetimeTz('createdAt', { nullable: false });
      c.datetimeTz('updatedAt', { nullable: false });
      c.unique(['platform', 'connectionId', 'key', 'subjectType']);
      c.index(['subjectType', 'subjectId']);
      c.index(['connectionId', 'syncedAt']);
    });
  },
  async down({ builder }) {
    await builder.dropCollection('issueLinks');
  },
});

export default migration;
