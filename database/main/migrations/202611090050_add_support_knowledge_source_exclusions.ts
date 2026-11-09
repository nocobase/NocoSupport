import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// The folders of a site an external document source leaves out, such as other languages' (`/zh-CN/`, `/ja-JP/`), one
// per line; null for none.

const migration: MigrationDefinition = defineMigration({
  name: '202611090050_add_support_knowledge_source_exclusions',
  async up({ builder }) {
    await builder.alterCollection('supportKnowledgeSources', (collection) => {
      collection.string('excludePaths', { length: 1024, nullable: true });
    });
  },
  async down({ builder }) {
    await builder.alterCollection('supportKnowledgeSources', (collection) => {
      collection.dropField('excludePaths');
    });
  },
});

export default migration;
