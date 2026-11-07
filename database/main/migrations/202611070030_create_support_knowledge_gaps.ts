import { defineMigration } from '@nocobase/db';

// A question an agent could not answer from the knowledge base, on the ticket that asked it, for a person to fill.
export default defineMigration({
  name: '202611070030_create_support_knowledge_gaps',
  async up({ builder }) {
    await builder.createCollection('supportKnowledgeGaps', (c) => {
      c.string('id', { length: 36, nullable: false });
      c.string('ticketId', { length: 36, nullable: false });
      c.string('runId', { length: 36, nullable: false });
      c.text('question', { nullable: false });
      c.string('status', { length: 16, nullable: false });
      c.string('resolvedById', { length: 255, nullable: true });
      c.datetimeTz('resolvedAt', { nullable: true });
      c.datetimeTz('createdAt', { nullable: false });
      c.primary('id', { name: 'pk_support_knowledge_gaps' });
      c.index('ticketId', { name: 'ix_support_knowledge_gaps_ticket' });
      c.index(['status', 'createdAt'], {
        name: 'ix_support_knowledge_gaps_status',
      });
    });
  },
  async down({ builder }) {
    await builder.dropCollection('supportKnowledgeGaps');
  },
});
