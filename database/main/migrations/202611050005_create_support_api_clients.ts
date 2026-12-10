import { defineMigration } from '@nocobase/db';

// The API channel: one row per external system that may call the API on behalf of a company. The key itself lives in
// the API keys plugin, owned by a service account of its own. A ticket may carry the caller's own reference to it,
// unique within the company.
export default defineMigration({
  name: '202611050005_create_support_api_clients',
  async up({ builder }) {
    await builder.createCollection('supportApiClients', (c) => {
      c.string('id', { length: 36, nullable: false }).primary();
      c.string('name', { length: 255, nullable: false });
      c.string('companyId', { length: 36, nullable: false });
      c.string('serviceUserId', { length: 255, nullable: false }).unique();
      c.string('keyId', { length: 255, nullable: true });
      c.datetimeTz('revokedAt', { nullable: true });
      c.string('createdById', { length: 255, nullable: false });
      c.datetimeTz('createdAt', { nullable: false });
      c.datetimeTz('updatedAt', { nullable: false });
      c.index('companyId');
    });
    await builder.alterCollection('tickets', (c) => {
      c.string('externalId', { length: 255, nullable: true });
      c.unique(['companyId', 'externalId'], {
        name: 'uq_tickets_company_external_id',
      });
    });
  },
  async down({ builder }) {
    await builder.alterCollection('tickets', (c) => {
      // unique() made a constraint, which PostgreSQL will not drop as an index; where the constraint is an
      // index (SQLite, MySQL) this drops the index.
      c.dropConstraint('uq_tickets_company_external_id');
    });
    await builder.alterCollection('tickets', (c) => {
      c.dropField('externalId');
    });
    await builder.dropCollection('supportApiClients');
  },
});
