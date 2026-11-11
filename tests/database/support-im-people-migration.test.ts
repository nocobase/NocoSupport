import path from 'node:path';

import { describeMigration } from '@nocobase/app-testing/server';
import type { MigrationSource } from '@nocobase/db';
import { expect } from 'vitest';

const sources: readonly MigrationSource[] = [
  {
    packageName: 'support-im-people-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

const person = (id: string, contactId: string) => ({
  id,
  provider: 'feishu',
  senderId: 'ou_1',
  contactId,
  name: 'Ada',
  createdAt: new Date(),
});

describeMigration('202611111100_create_support_im_people', {
  sources,
  up: async ({ connection }) => {
    await connection.query
      .insertInto('supportImPeople')
      .values(person('p-1', 'contact-1'))
      .execute();
    // One contact for one person on a channel.
    await expect(
      connection.query
        .insertInto('supportImPeople')
        .values(person('p-2', 'contact-2'))
        .execute(),
    ).rejects.toThrow();
    expect(
      await connection.query
        .selectFrom('supportImPeople')
        .select(['senderId', 'contactId', 'name'])
        .execute(),
    ).toEqual([{ senderId: 'ou_1', contactId: 'contact-1', name: 'Ada' }]);
  },
  down: async ({ connection }) => {
    await expect(
      connection.query.selectFrom('supportImPeople').select('id').execute(),
    ).rejects.toThrow();
  },
});
