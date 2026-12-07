import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// The comments on each linked issue, as last read: one row per comment and link, so a link's comments go with it.

const migration: MigrationDefinition = defineMigration({
  name: '202612070100_issue_tracking_create_comments',
  async up({ builder }) {
    await builder.createCollection('issueComments', (c) => {
      c.string('id', { length: 36, nullable: false }).primary();
      c.string('linkId', { length: 36, nullable: false });
      // The comment's id on its platform.
      c.string('externalId', { length: 64, nullable: false });
      // Who wrote it there, as the platform names them.
      c.string('author', { length: 255, nullable: true });
      c.text('body', { nullable: false });
      c.string('url', { length: 1024, nullable: true });
      c.datetimeTz('externalCreatedAt', { nullable: false });
      c.datetimeTz('externalUpdatedAt', { nullable: false });
      c.datetimeTz('createdAt', { nullable: false });
      c.datetimeTz('updatedAt', { nullable: false });
      c.unique(['linkId', 'externalId']);
      c.index(['linkId', 'externalCreatedAt']);
    });
  },
  async down({ builder }) {
    await builder.dropCollection('issueComments');
  },
});

export default migration;
