import path from 'node:path';
import { describeMigration } from '@nocobase/app-testing/server';
import { expect } from 'vitest';
import { matchingContact } from '../../server/providers/support-whatsapp/content.js';

const stamp = {
  ownerId: 'owner',
  createdAt: new Date(),
  updatedAt: new Date(),
};
const phone = '+1 (415) 555-01 34';
describeMigration('202612180001_index_contact_phone_digits', {
  sources: [
    {
      packageName: 'contact-index-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
    // Earlier application migrations transfer records into these plugins.
    ...[
      'app-plugin-messaging',
      'app-plugin-connections',
      'app-plugin-teams',
      'app-plugin-issue-tracking',
    ].map((name) => ({
      packageName: `@nocobase/${name}`,
      directory: path.resolve(
        import.meta.dirname,
        `../../packages/${name}/database/migrations`,
      ),
    })),
  ],
  before: async ({ connection }) => {
    await connection.query
      .insertInto('companies')
      .values({ id: 'company', name: 'Test', ...stamp })
      .execute();
    const contact = { name: 'Test', companyId: 'company', ...stamp };
    await connection.query
      .insertInto('contacts')
      .values([
        ...Array.from({ length: 55 }, (_, i) => ({
          ...contact,
          id: 'a' + i,
          phone: '9999990134',
          employed: true,
        })),
        { ...contact, id: 'former', phone, employed: false },
        { ...contact, id: 'match', phone, employed: true },
      ])
      .execute();
  },
  up: async ({ connection, expectCollection }) => {
    expect(
      (await expectCollection('contacts').toExist()).indexes,
    ).toContainEqual({
      fields: ['phoneDigits', 'employed', 'id'],
      unique: false,
    });
    expect(await matchingContact(connection, '14155550134')).toMatchObject({
      id: 'match',
      phone,
    });
    expect(await matchingContact(connection, '14155550135')).toBeNull();
    const row = await connection.query
      .selectFrom('contacts')
      .select(['phoneDigits', 'version'])
      .where('id', '=', 'match')
      .executeTakeFirst();
    expect(row).toEqual({ phoneDigits: '14155550134', version: 1 });
  },
  down: async ({ connection }) => {
    const row = await connection.query
      .selectFrom('contacts')
      .selectAll()
      .where('id', '=', 'match')
      .executeTakeFirst();
    expect(row).toMatchObject({ phone, version: 1 });
    expect(row).not.toHaveProperty('phoneDigits');
  },
});
