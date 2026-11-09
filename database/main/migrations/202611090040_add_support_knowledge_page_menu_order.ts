import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// Where a page of an external document source stands in its site's menus, so that its pages are listed in the site's
// order; null for a page no menu links to.

const migration: MigrationDefinition = defineMigration({
  name: '202611090040_add_support_knowledge_page_menu_order',
  async up({ builder }) {
    await builder.alterCollection('supportKnowledgePages', (collection) => {
      collection.integer('menuOrder', { nullable: true });
    });
  },
  async down({ builder }) {
    await builder.alterCollection('supportKnowledgePages', (collection) => {
      collection.dropField('menuOrder');
    });
  },
});

export default migration;
