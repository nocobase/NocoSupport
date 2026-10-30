import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// Companies with their contacts and the services they bought, and the service catalog those services come from.
// Every record carries an incrementing `version` used for optimistic locking on update.
const migration: MigrationDefinition = defineMigration({
  name: '202610290001_create_support_customers',
  async up({ builder }) {
    await builder.createCollection('companies', (collection) => {
      collection.string('id', { length: 36, nullable: false });
      collection.string('name', { length: 255, nullable: false });
      collection.string('type', { length: 32, nullable: true });
      collection.string('industry', { length: 32, nullable: true });
      collection.string('country', { length: 2, nullable: true });
      collection.string('state', { length: 100, nullable: true });
      collection.string('city', { length: 100, nullable: true });
      collection.string('address', { length: 255, nullable: true });
      collection.string('website', { length: 2048, nullable: true });
      collection.string('employees', { length: 16, nullable: true });
      collection.text('description', { nullable: true });
      collection.string('ownerId', { length: 64, nullable: false });
      collection.string('status', {
        length: 16,
        nullable: false,
        defaultValue: 'active',
      });
      collection.boolean('shareTickets', {
        nullable: false,
        defaultValue: false,
      });
      collection.string('createdById', { length: 64, nullable: true });
      collection.datetime('createdAt', { nullable: false });
      collection.datetime('updatedAt', { nullable: false });
      collection.integer('version', { nullable: false, defaultValue: 1 });
      collection.optimisticLock('version');
      collection.primary('id', { name: 'pk_companies' });
      collection.index('name', { name: 'ix_companies_name' });
      collection.index('ownerId', { name: 'ix_companies_owner' });
      collection.index('status', { name: 'ix_companies_status' });
      collection.index('updatedAt', { name: 'ix_companies_updated' });
    });

    // The service catalog: what the company provides, each with the SLA its tickets follow.
    await builder.createCollection('services', (collection) => {
      collection.string('id', { length: 36, nullable: false });
      collection.string('name', { length: 64, nullable: false });
      collection.string('description', { length: 255, nullable: true });
      collection.integer('sort', { nullable: false, defaultValue: 0 });
      collection.boolean('enabled', { nullable: false, defaultValue: true });
      collection.boolean('isDefault', { nullable: false, defaultValue: false });
      collection.string('hoursMode', {
        length: 16,
        nullable: false,
        defaultValue: 'always',
      });
      // Weekday numbers, 1 (Monday) to 7 (Sunday); null when hoursMode is `always`.
      collection.json('workDays', { nullable: true });
      collection.string('dayStart', { length: 5, nullable: true });
      collection.string('dayEnd', { length: 5, nullable: true });
      collection.string('timezone', { length: 64, nullable: true });
      collection.integer('warnPercent', { nullable: false, defaultValue: 20 });
      // { urgent|high|normal|low: { firstResponse, nextResponse, resolution } } in minutes, null when not tracked.
      collection.json('targets', { nullable: false });
      collection.datetime('createdAt', { nullable: false });
      collection.datetime('updatedAt', { nullable: false });
      collection.integer('version', { nullable: false, defaultValue: 1 });
      collection.optimisticLock('version');
      collection.primary('id', { name: 'pk_services' });
      collection.unique('name', { name: 'uq_services_name' });
    });

    // The services a company bought, each for a term. A company may hold several, the same service more than once.
    await builder.createCollection('companyServices', (collection) => {
      collection.string('id', { length: 36, nullable: false });
      collection.string('companyId', { length: 36, nullable: false });
      collection.string('serviceId', { length: 36, nullable: false });
      collection.date('startDate', { nullable: false });
      collection.date('endDate', { nullable: false });
      collection.string('createdById', { length: 64, nullable: true });
      collection.datetime('createdAt', { nullable: false });
      collection.datetime('updatedAt', { nullable: false });
      collection.integer('version', { nullable: false, defaultValue: 1 });
      collection.optimisticLock('version');
      collection.primary('id', { name: 'pk_company_services' });
      collection.foreignKey('companyId', {
        references: { collection: 'companies', fields: ['id'] },
        name: 'fk_company_services_company',
      });
      collection.foreignKey('serviceId', {
        references: { collection: 'services', fields: ['id'] },
        name: 'fk_company_services_service',
      });
      collection.index('companyId', { name: 'ix_company_services_company' });
      collection.index('serviceId', { name: 'ix_company_services_service' });
      collection.index('endDate', { name: 'ix_company_services_end' });
    });

    await builder.createCollection('contacts', (collection) => {
      collection.string('id', { length: 36, nullable: false });
      collection.string('name', { length: 255, nullable: false });
      collection.string('companyId', { length: 36, nullable: false });
      collection.string('phone', { length: 64, nullable: true });
      // Stored trimmed and lower-cased, so the per-company uniqueness ignores case.
      collection.string('email', { length: 320, nullable: true });
      collection.string('jobTitle', { length: 255, nullable: true });
      collection.string('gender', {
        length: 16,
        nullable: false,
        defaultValue: 'unknown',
      });
      collection.boolean('employed', { nullable: false, defaultValue: true });
      collection.boolean('primary', { nullable: false, defaultValue: false });
      collection.string('ownerId', { length: 64, nullable: false });
      collection.boolean('portalAccess', {
        nullable: false,
        defaultValue: false,
      });
      collection.string('createdById', { length: 64, nullable: true });
      collection.datetime('createdAt', { nullable: false });
      collection.datetime('updatedAt', { nullable: false });
      collection.integer('version', { nullable: false, defaultValue: 1 });
      collection.optimisticLock('version');
      collection.primary('id', { name: 'pk_contacts' });
      collection.foreignKey('companyId', {
        references: { collection: 'companies', fields: ['id'] },
        name: 'fk_contacts_company',
      });
      collection.unique(['companyId', 'email'], {
        name: 'uq_contacts_company_email',
      });
      collection.index('companyId', { name: 'ix_contacts_company' });
      collection.index('updatedAt', { name: 'ix_contacts_updated' });
    });
  },
  async down({ builder }) {
    await builder.dropCollection('contacts');
    await builder.dropCollection('companyServices');
    await builder.dropCollection('services');
    await builder.dropCollection('companies');
  },
});

export default migration;
