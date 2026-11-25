import { defineMigration } from '@nocobase/db';

// Advice on filling a knowledge gap, asked for on the Knowledge gaps page: where the question belongs in the knowledge
// base and, as far as its ticket shows, what to write (`server/providers/support-agents/gap-advice.ts`), as JSON; the
// run that wrote it; and when. Null on a gap nobody has asked about.
export default defineMigration({
  name: '202611260100_add_support_knowledge_gap_advice',
  // Dropping a column rebuilds the table on SQLite; foreign key checks can only be set aside outside a transaction.
  transaction: false,
  async up({ builder }) {
    await builder.alterCollection('supportKnowledgeGaps', (c) => {
      c.text('advice', { nullable: true });
      c.string('adviceRunId', { length: 36, nullable: true });
      c.datetimeTz('advisedAt', { nullable: true });
    });
  },
  async down({ builder }) {
    await builder.alterCollection('supportKnowledgeGaps', (c) => {
      c.dropField('advisedAt');
      c.dropField('adviceRunId');
      c.dropField('advice');
    });
  },
});
