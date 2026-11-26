import { defineMigration } from '@nocobase/db';

// The language a colleague asked a customer's words to be translated into, on the translation run they asked for; null
// for the team's working language, as every run before this was.
export default defineMigration({
  name: '202611260300_add_support_agent_run_target_language',
  // Dropping a column rebuilds the table on SQLite; foreign key checks can only be set aside outside a transaction.
  transaction: false,
  async up({ builder }) {
    await builder.alterCollection('supportAgentRuns', (c) => {
      c.string('targetLanguage', { length: 16, nullable: true });
    });
  },
  async down({ builder }) {
    await builder.alterCollection('supportAgentRuns', (c) => {
      c.dropField('targetLanguage');
    });
  },
});
