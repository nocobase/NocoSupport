import { defineMigration } from '@nocobase/db';

// Tickets from several customers that an agent finds report the same thing, proposed to their owners as one task: an
// existing task to link to, or one the first owner to accept creates. A run that reads many tickets belongs to none,
// so a run's ticket may now be empty.
export default defineMigration({
  name: '202611070080_create_support_agent_groups',
  async up({ builder }) {
    await builder.alterField('supportAgentRuns', 'ticketId', {
      type: 'string',
      length: 36,
      nullable: true,
    });
    await builder.createCollection('supportAgentGroups', (c) => {
      c.string('id', { length: 36, nullable: false });
      c.string('runId', { length: 36, nullable: false });
      c.string('theme', { length: 200, nullable: false });
      c.text('reason', { nullable: false });
      c.string('taskId', { length: 36, nullable: true });
      c.datetimeTz('createdAt', { nullable: false });
      c.primary('id', { name: 'pk_support_agent_groups' });
      c.index('taskId', { name: 'ix_support_agent_groups_task' });
    });
  },
  async down({ builder, query }) {
    await builder.dropCollection('supportAgentGroups');
    // Runs that belong to no ticket cannot stay once a run must have one.
    await query
      .deleteFrom('supportAgentRuns')
      .where('ticketId', 'is', null)
      .execute();
    await builder.alterField('supportAgentRuns', 'ticketId', {
      type: 'string',
      length: 36,
      nullable: false,
    });
  },
});
