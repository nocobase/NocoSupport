import { defineMigration } from '@nocobase/db';

// Pages of other websites kept as help articles: a source is a page or a sitemap to read, on a schedule, and each page
// it found is one article in a folder of its own in the help space, with the address it came from.
export default defineMigration({
  name: '202611090010_create_support_knowledge_sources',
  async up({ builder }) {
    await builder.createCollection('supportKnowledgeSources', (c) => {
      c.string('id', { length: 36, nullable: false });
      c.string('title', { length: 255, nullable: false });
      c.string('url', { length: 2048, nullable: false });
      c.string('kind', { length: 16, nullable: false });
      c.string('pathPrefix', { length: 512, nullable: true });
      c.string('frequency', { length: 16, nullable: false });
      c.boolean('enabled', { nullable: false, defaultValue: true });
      c.string('folderId', { length: 64, nullable: true });
      c.string('authorId', { length: 255, nullable: false });
      c.string('status', { length: 16, nullable: false });
      c.datetimeTz('syncStartedAt', { nullable: true });
      c.datetimeTz('lastSyncAt', { nullable: true });
      c.string('lastOutcome', { length: 16, nullable: true });
      c.string('lastError', { length: 64, nullable: true });
      c.integer('pageCount', { nullable: false, defaultValue: 0 });
      c.integer('failedCount', { nullable: false, defaultValue: 0 });
      c.datetimeTz('createdAt', { nullable: false });
      c.datetimeTz('updatedAt', { nullable: false });
      c.primary('id', { name: 'pk_support_knowledge_sources' });
    });
    await builder.createCollection('supportKnowledgePages', (c) => {
      c.string('id', { length: 36, nullable: false });
      c.string('sourceId', { length: 36, nullable: false });
      c.string('url', { length: 2048, nullable: false });
      c.string('docId', { length: 64, nullable: true });
      c.string('title', { length: 512, nullable: false });
      c.string('contentHash', { length: 64, nullable: true });
      c.string('error', { length: 64, nullable: true });
      c.datetimeTz('lastSeenAt', { nullable: false });
      c.datetimeTz('fetchedAt', { nullable: true });
      c.datetimeTz('createdAt', { nullable: false });
      c.primary('id', { name: 'pk_support_knowledge_pages' });
      c.index('sourceId', { name: 'ix_support_knowledge_pages_source' });
      c.index('docId', { name: 'ix_support_knowledge_pages_doc' });
    });
  },
  async down({ builder }) {
    await builder.dropCollection('supportKnowledgePages');
    await builder.dropCollection('supportKnowledgeSources');
  },
});
