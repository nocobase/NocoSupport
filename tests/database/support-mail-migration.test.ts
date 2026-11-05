import path from 'node:path';
import { describeMigration } from '@nocobase/app-testing/server';
import { expect } from 'vitest';

describeMigration('202611050004_create_support_mail', {
  sources: [
    {
      packageName: 'support-mail-test',
      directory: path.resolve(
        import.meta.dirname,
        '../../database/main/migrations',
      ),
    },
  ],
  up: async ({ expectCollection }) => {
    for (const name of [
      'supportMailboxes',
      'supportMailMessages',
      'supportMailThreads',
      'supportMailFollowers',
      'supportMailDeliveries',
    ])
      await expectCollection(name).toExist();
    const tickets = await expectCollection('tickets').toExist();
    expect(Object.keys(tickets.fields)).toContain('mergedIntoId');
  },
  down: async ({ expectCollection }) => {
    for (const name of [
      'supportMailboxes',
      'supportMailMessages',
      'supportMailThreads',
      'supportMailFollowers',
      'supportMailDeliveries',
    ])
      await expectCollection(name).not.toExist();
    const tickets = await expectCollection('tickets').toExist();
    expect(Object.keys(tickets.fields)).not.toContain('mergedIntoId');
  },
});
