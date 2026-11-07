import { defineMigration } from '@nocobase/db';

// What an agent proposes and a person decides, one row per value, so a rejected value is never proposed again and
// acceptance can be counted per action. A timeline entry names the run behind a value a person accepted. A run also
// records what it read up to and which version of its skill it followed.
export default defineMigration({
  name: '202611070020_create_support_agent_suggestions',
  async up({ builder }) {
    await builder.createCollection('supportAgentSuggestions', (c) => {
      c.string('id', { length: 36, nullable: false });
      c.string('runId', { length: 36, nullable: false });
      c.string('ticketId', { length: 36, nullable: false });
      c.string('action', { length: 32, nullable: false });
      c.string('value', { length: 64, nullable: false });
      c.text('reason', { nullable: false });
      c.string('status', { length: 16, nullable: false });
      c.string('decidedById', { length: 255, nullable: true });
      c.datetimeTz('decidedAt', { nullable: true });
      c.datetimeTz('createdAt', { nullable: false });
      c.primary('id', { name: 'pk_support_agent_suggestions' });
      c.index(['ticketId', 'status'], {
        name: 'ix_support_agent_suggestions_ticket',
      });
      c.index(['action', 'status'], {
        name: 'ix_support_agent_suggestions_action',
      });
    });
    await builder.alterCollection('ticketEntries', (c) => {
      c.string('agentRunId', { length: 36, nullable: true });
    });
    await builder.alterCollection('supportAgentRuns', (c) => {
      c.string('sourceEntryId', { length: 36, nullable: true });
      c.string('skillVersion', { length: 16, nullable: true });
    });
  },
  async down({ builder }) {
    await builder.alterCollection('supportAgentRuns', (c) => {
      c.dropField('skillVersion');
      c.dropField('sourceEntryId');
    });
    await builder.alterCollection('ticketEntries', (c) => {
      c.dropField('agentRunId');
    });
    await builder.dropCollection('supportAgentSuggestions');
  },
});
