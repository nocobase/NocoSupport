import { defineMigration } from '@nocobase/db';

// A week of tickets summed up for the team: how many came in against the week before, the themes they ran to, and the
// companies whose tickets jumped. One row per week an agent summed up.
export default defineMigration({
  name: '202611070100_create_support_insights',
  async up({ builder }) {
    await builder.createCollection('supportInsights', (c) => {
      c.string('id', { length: 36, nullable: false });
      c.string('runId', { length: 36, nullable: false });
      c.datetimeTz('periodStart', { nullable: false });
      c.datetimeTz('periodEnd', { nullable: false });
      c.integer('tickets', { nullable: false });
      c.integer('previousTickets', { nullable: false });
      c.text('themes', { nullable: false });
      c.text('spikes', { nullable: false });
      c.datetimeTz('createdAt', { nullable: false });
      c.primary('id', { name: 'pk_support_insights' });
      c.index('periodEnd', { name: 'ix_support_insights_period' });
    });
  },
  async down({ builder }) {
    await builder.dropCollection('supportInsights');
  },
});
