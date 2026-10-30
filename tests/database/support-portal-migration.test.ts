import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

// The `user` table belongs to the authentication plugin; the migration's foreign key needs it.
const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-portal-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
  {
    packageName: '@nocobase/app-plugin-authentication',
    directory: path.resolve(
      import.meta.dirname,
      '../../node_modules/@nocobase/app-plugin-authentication/dist/database/migrations',
    ),
  },
];

describeMigration('202610300006_add_contact_portal_user', {
  sources,
  up: async ({ connection, expectCollection }) => {
    await expectCollection('contacts').toHaveField('userId', {
      nullable: true,
    });
    // A user belongs to one contact at most. `up` runs twice; the user table outlives the rollback.
    const now = new Date();
    const run = Math.random().toString(36).slice(2, 8);
    const u = `u-${run}`;
    const c = `c-${run}`;
    await connection.query
      .insertInto('user')
      .values({
        id: u,
        name: 'Li',
        email: `li-${run}@example.test`,
        emailVerified: false,
        kind: 'person',
        createdAt: now,
        updatedAt: now,
      })
      .execute();
    await connection.query
      .insertInto('companies')
      .values({
        id: c,
        name: 'Acme',
        ownerId: u,
        status: 'active',
        shareTickets: false,
        createdAt: now,
        updatedAt: now,
        version: 1,
      })
      .execute();
    const contact = (id: string, userId: string) => ({
      id: `${id}-${run}`,
      name: id,
      companyId: c,
      gender: 'unknown',
      employed: true,
      primary: false,
      ownerId: u,
      portalAccess: true,
      userId,
      createdAt: now,
      updatedAt: now,
      version: 1,
    });
    await connection.query
      .insertInto('contacts')
      .values(contact('a', u))
      .execute();
    await expect(
      connection.query.insertInto('contacts').values(contact('b', u)).execute(),
    ).rejects.toThrow();
  },
  down: async ({ expectCollection }) => {
    const contacts = await expectCollection('contacts').toExist();
    expect(Object.keys(contacts.fields)).not.toContain('userId');
  },
});
