import { defineMigration } from '@nocobase/db';

// One piece of work an agent was given on a ticket: what started it and on whose authority, how it went, and what it
// produced. Written in the transaction of the change that caused it, so nothing is lost; a schedule then takes it up.
export default defineMigration({
  name: '202611070010_create_support_agent_runs',
  async up({ builder }) {
    await builder.createCollection('supportAgentRuns', (c) => {
      c.string('id', { length: 36, nullable: false });
      c.string('capability', { length: 32, nullable: false });
      c.string('ticketId', { length: 36, nullable: false });
      c.string('status', { length: 16, nullable: false });
      c.integer('settingVersion', { nullable: false });
      c.string('authorizedById', { length: 255, nullable: true });
      c.string('modelService', { length: 255, nullable: true });
      c.string('model', { length: 255, nullable: true });
      c.integer('attempts', { nullable: false, defaultValue: 0 });
      c.datetimeTz('nextAttemptAt', { nullable: false });
      c.datetimeTz('leaseUntil', { nullable: true });
      c.string('failureCode', { length: 32, nullable: true });
      c.json('result', { nullable: true });
      c.datetimeTz('createdAt', { nullable: false });
      c.datetimeTz('startedAt', { nullable: true });
      c.datetimeTz('finishedAt', { nullable: true });
      c.primary('id', { name: 'pk_support_agent_runs' });
      c.index('ticketId', { name: 'ix_support_agent_runs_ticket' });
      c.index(['status', 'nextAttemptAt'], {
        name: 'ix_support_agent_runs_due',
      });
      c.index('createdAt', { name: 'ix_support_agent_runs_created' });
    });
  },
  async down({ builder }) {
    await builder.dropCollection('supportAgentRuns');
  },
});
