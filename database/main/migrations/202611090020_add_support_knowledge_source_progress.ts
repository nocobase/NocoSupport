import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// How far a running sync of an external document source has got: how many pages it found to read, and how many it has
// read. Both are null when no sync has listed its pages yet.

const migration: MigrationDefinition = defineMigration({
  name: '202611090020_add_support_knowledge_source_progress',
  async up({ builder }) {
    await builder.alterCollection('supportKnowledgeSources', (collection) => {
      collection.integer('syncTotal', { nullable: true });
      collection.integer('syncDone', { nullable: true });
    });
  },
  async down({ builder }) {
    await builder.alterCollection('supportKnowledgeSources', (collection) => {
      collection.dropField('syncDone');
      collection.dropField('syncTotal');
    });
  },
});

export default migration;
