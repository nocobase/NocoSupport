import { defineMigration } from '@nocobase/db';

export default defineMigration({
  name: '202611160100_add_ticket_ai_state',
  async up({ builder }) {
    await builder.alterCollection('tickets', (c) => {
      c.string('problemType', { length: 16, nullable: true });
    });
    await builder.alterCollection('supportAgentRuns', (c) => {
      c.string('trigger', { length: 24, nullable: true });
      c.json('trace', { nullable: true });
    });
    await builder.alterCollection('ticketEntries', (c) => {
      c.string('agentExecutionId', { length: 64, nullable: true });
    });
  },
  async down({ builder }) {
    await builder.alterCollection('ticketEntries', (c) => c.dropField('agentExecutionId'));
    await builder.alterCollection('supportAgentRuns', (c) => {
      c.dropField('trace');
      c.dropField('trigger');
    });
    await builder.alterCollection('tickets', (c) => c.dropField('problemType'));
  },
});
