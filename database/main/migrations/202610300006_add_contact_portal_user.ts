import { defineMigration, type MigrationDefinition } from '@nocobase/db';

// The customer portal account of a contact: at most one per contact, and a user belongs to at most one contact.
// The account itself lives in the authentication plugin's `user` table; null means the contact never had one. No
// foreign key: the application's schema does not depend on a plugin's tables (accounts are never deleted, and the
// server is the only writer of this column). The unique constraint is added on its own: SQLite rebuilds the table
// when a column is added.
const migration: MigrationDefinition = defineMigration({
  name: '202610300006_add_contact_portal_user',
  async up({ builder }) {
    await builder.alterCollection('contacts', (collection) => {
      collection.string('userId', { length: 64, nullable: true });
    });
    await builder.alterCollection('contacts', (collection) => {
      collection.unique('userId', { name: 'uq_contacts_user' });
    });
  },
  async down({ builder }) {
    await builder.alterCollection('contacts', (collection) => {
      collection.dropConstraint('uq_contacts_user');
    });
    await builder.alterCollection('contacts', (collection) => {
      collection.dropField('userId');
    });
  },
});

export default migration;
