import { defineMigration } from '@nocobase/db';

export default defineMigration({
  name: '202611200300_add_support_grouping_confidence',
  async up({ builder }) {
    await builder.alterCollection('supportAgentGroups', (c) => {
      c.string('confidence', { length: 16, nullable: true });
    });
  },
  async down({ builder }) {
    await builder.alterCollection('supportAgentGroups', (c) => {
      c.dropField('confidence');
    });
  },
});
