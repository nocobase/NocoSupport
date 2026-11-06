import { defineMigration } from '@nocobase/db';

// What people send through the public web form. Nobody who writes there has proved who they are, so each stays here until
// someone at support turns it into a ticket or sets it aside.
export default defineMigration({
  name: '202611060015_create_support_form_requests',
  async up({ builder }) {
    await builder.createCollection('supportFormRequests', (c) => {
      c.string('id', { length: 36, nullable: false }).primary();
      c.string('name', { length: 120, nullable: false });
      c.string('email', { length: 320, nullable: false });
      c.string('company', { length: 255, nullable: true });
      c.string('title', { length: 255, nullable: false });
      c.text('description', { nullable: false });
      c.string('clientAddress', { length: 64, nullable: true });
      c.string('state', { length: 16, nullable: false });
      c.string('ticketId', { length: 36, nullable: true });
      c.string('decidedById', { length: 255, nullable: true });
      c.datetimeTz('decidedAt', { nullable: true });
      c.datetimeTz('createdAt', { nullable: false });
      c.index(['state', 'createdAt']);
      c.index(['email', 'createdAt']);
      c.index(['clientAddress', 'createdAt']);
    });
  },
  async down({ builder }) {
    await builder.dropCollection('supportFormRequests');
  },
});
