import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// Every account ever issued to a contact for the customer portal. Accounts are never deleted, and a contact may be
// (its account is then disabled), so the contact's `userId` cannot say for good which accounts are customers'; this
// does, and user management lists those accounts apart from staff. One row per account, kept when its contact goes.
// No foreign key: the account lives in the authentication plugin's `user` table, which the schema does not depend on.
// Existing accounts are those the contacts link now.
const migration: MigrationDefinition = defineMigration({
  name: '202611030003_create_support_customer_accounts',
  async up({ builder, query }) {
    await builder.createCollection('supportCustomerAccounts', (collection) => {
      collection.string('userId', { length: 64, nullable: false });
      collection.datetime('createdAt', { nullable: false });
      collection.primary('userId', { name: 'pk_support_customer_accounts' });
    });
    const linked = await query
      .selectFrom('contacts')
      .select('userId')
      .where('userId', 'is not', null)
      .execute();
    const now = new Date();
    for (const userId of new Set(linked.map((row) => String(row.userId))))
      await query
        .insertInto('supportCustomerAccounts')
        .values({ userId, createdAt: now })
        .execute();
  },
  async down({ builder }) {
    await builder.dropCollection('supportCustomerAccounts');
  },
});

export default migration;
